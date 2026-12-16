// Bulk Unfollow - build the following CSV from an X archive, entirely in the browser.
// Port of build_x_following_csv.py. Input: the archive .zip, or the unzipped folder (or its data/ folder).
// Nothing is uploaded; files are read locally with the File System Access API / File objects.
'use strict';

// ---------- minimal ZIP reader (stored + deflate, zip64 aware) using Chrome's DecompressionStream ----------
async function zipIndex(file) {
  const tailLen = Math.min(file.size, 65557 + 22);
  const tailStart = file.size - tailLen;
  const tail = new DataView(await file.slice(tailStart).arrayBuffer());
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This file is not a .zip archive');
  let count = tail.getUint16(eocd + 10, true), cdSize = tail.getUint32(eocd + 12, true), cdOff = tail.getUint32(eocd + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) {            // zip64
    const loc = eocd - 20;
    if (loc < 0 || tail.getUint32(loc, true) !== 0x07064b50) throw new Error('Unsupported zip64 archive');
    const z64 = Number(tail.getBigUint64(loc + 8, true));
    const z = new DataView(await file.slice(z64, z64 + 56).arrayBuffer());
    count = Number(z.getBigUint64(32, true)); cdSize = Number(z.getBigUint64(40, true)); cdOff = Number(z.getBigUint64(48, true));
  }
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const dec = new TextDecoder();
  const out = new Map();
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const method = cd.getUint16(p + 10, true);
    let csize = cd.getUint32(p + 20, true), usize = cd.getUint32(p + 24, true);
    const nlen = cd.getUint16(p + 28, true), xlen = cd.getUint16(p + 30, true), clen = cd.getUint16(p + 32, true);
    let lho = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nlen));
    for (let x = p + 46 + nlen, end = x + xlen; x + 4 <= end;) {                    // zip64 extra field
      const id = cd.getUint16(x, true), sz = cd.getUint16(x + 2, true);
      if (id === 1) {
        let q = x + 4;
        if (usize === 0xffffffff) { usize = Number(cd.getBigUint64(q, true)); q += 8; }
        if (csize === 0xffffffff) { csize = Number(cd.getBigUint64(q, true)); q += 8; }
        if (lho === 0xffffffff) lho = Number(cd.getBigUint64(q, true));
      }
      x += 4 + sz;
    }
    out.set(name, { method, csize, lho });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
async function zipText(file, e) {
  const h = new DataView(await file.slice(e.lho, e.lho + 30).arrayBuffer());
  const start = e.lho + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  const blob = file.slice(start, start + e.csize);
  if (e.method === 0) return blob.text();
  if (e.method === 8) return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  throw new Error('Unsupported compression method ' + e.method);
}

// A "source" lists the archive's data/*.js file names and reads one as text.
async function zipSource(file) {
  const idx = await zipIndex(file);
  const byBase = new Map();
  for (const [name, e] of idx) { const m = name.match(/(?:^|\/)data\/([^/]+\.js)$/); if (m) byBase.set(m[1], e); }
  if (!byBase.has('following.js')) throw new Error('No data/following.js inside this zip. Is it an X archive?');
  return { names: [...byBase.keys()], read: (n) => (byBase.has(n) ? zipText(file, byBase.get(n)) : null) };
}
async function folderSource(dir) {
  let data = dir;
  try { data = await dir.getDirectoryHandle('data'); } catch { /* the user picked data/ itself */ }
  const files = new Map();
  for await (const [name, h] of data.entries()) if (h.kind === 'file' && name.endsWith('.js')) files.set(name, h);
  if (!files.has('following.js')) throw new Error('No following.js in this folder. Pick the unzipped archive folder or its data folder.');
  return { names: [...files.keys()], read: async (n) => (files.has(n) ? (await files.get(n).getFile()).text() : null) };
}

// ---------- archive -> rows (same columns and rules as build_x_following_csv.py) ----------
const CSV_COLS = ['account_id', 'username', 'display_name', 'action', 'status', 'recommendation_reason', 'classification',
  'follows_you', 'muted', 'blocked', 'replies', 'mentions', 'retweets', 'dm_messages', 'total_interactions',
  'last_interaction', 'following_order', 'profile_url',
  'bio', 'followers_count', 'following_count', 'verified', 'protected', 'location', 'website', 'joined', 'account_state', 'enriched_at', 'avatar_url'];

const ytd = (text) => (text ? JSON.parse(text.slice(text.indexOf('['))) : []);
const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
function tweetDate(s) {                                   // "Sun Dec 13 13:15:21 +0000 2026"
  const m = /^\w+ (\w+) (\d+) (\d+):(\d+):(\d+) ([+-])(\d\d)(\d\d) (\d+)$/.exec(s || '');
  if (!m) return null;
  const off = (m[6] === '-' ? -1 : 1) * (+m[7] * 60 + +m[8]);
  return new Date(Date.UTC(+m[9], MON[m[1]], +m[2], +m[3], +m[4], +m[5]) - off * 60000);
}

async function buildRows(src, progress = () => {}) {
  progress('Reading account and follow lists…');
  const acct = ytd(await src.read('account.js'));
  const myId = acct[0] ? acct[0].account.accountId : '';
  const following = ytd(await src.read('following.js')).map((x) => x.following.accountId);
  const followers = new Set(ytd(await src.read('follower.js')).map((x) => x.follower.accountId));
  const muted = new Set(ytd(await src.read('mute.js')).map((x) => x.muting.accountId));
  const blocked = new Set(ytd(await src.read('block.js')).map((x) => x.blocking.accountId));

  const handle = new Map(), name = new Map(), stats = new Map(), last = new Map();
  const st = (uid) => { if (!stats.has(uid)) stats.set(uid, { replies: 0, mentions: 0, retweets: 0, dms: 0 }); return stats.get(uid); };
  const touch = (uid, when) => { if (when && (!last.has(uid) || when > last.get(uid))) last.set(uid, when); };
  const setOnce = (m, k, v) => { if (!m.has(k)) m.set(k, v); };

  const tweetFiles = src.names.filter((n) => /^tweets(-part\d+)?\.js$/.test(n)).sort();
  for (const f of tweetFiles) {
    progress(`Reading your posts (${f})…`);
    for (const item of ytd(await src.read(f))) {
      const tw = item.tweet;
      const when = tweetDate(tw.created_at);
      const rt = /^RT @(\w+):/.exec(tw.full_text || '');
      const rid = tw.in_reply_to_user_id_str;
      if (rid && tw.in_reply_to_screen_name) setOnce(handle, rid, tw.in_reply_to_screen_name);
      const mentions = (tw.entities && tw.entities.user_mentions) || [];
      for (const m of mentions) {
        const uid = m.id_str;
        if (uid === '-1' || uid === '0' || uid === myId) continue;
        setOnce(handle, uid, m.screen_name); setOnce(name, uid, m.name || '');
        if (rt && m.screen_name.toLowerCase() === rt[1].toLowerCase()) st(uid).retweets++;
        else if (uid === rid) st(uid).replies++;
        else st(uid).mentions++;
        touch(uid, when);
      }
      if (rid && rid !== myId && !mentions.length) { st(rid).replies++; touch(rid, when); }
    }
  }
  for (const f of ['direct-messages.js', 'direct-messages-group.js']) {
    progress(`Counting messages (${f})…`);
    for (const conv of ytd(await src.read(f))) {
      for (const msg of conv.dmConversation.messages) {
        const mc = msg.messageCreate;
        if (!mc) continue;
        const when = new Date(mc.createdAt);
        for (const uid of new Set([mc.senderId, mc.recipientId])) {
          if (!uid || uid === myId) continue;
          st(uid).dms++; touch(uid, when);
        }
      }
    }
  }

  progress('Building rows…');
  return following.map((uid, i) => {
    const s = stats.get(uid) || { replies: 0, mentions: 0, retweets: 0, dms: 0 };
    const inter = s.replies + s.mentions + s.retweets + s.dms;
    // No decision yet: the side panel's picker decides. The reason records what the archive says.
    const action = '';
    const why = muted.has(uid) ? 'You muted this account' : blocked.has(uid) ? 'You blocked this account'
      : followers.has(uid) ? (inter ? `Follows you back; ${inter} interactions` : 'Follows you back')
      : inter ? `${inter} interactions in your posts and DMs` : 'No interaction found in your archive';
    const h = handle.get(uid) || '';
    const row = Object.fromEntries(CSV_COLS.map((c) => [c, '']));
    Object.assign(row, {
      account_id: uid, username: h, display_name: name.get(uid) || '', action, status: 'following', recommendation_reason: why,
      classification: '',
      follows_you: followers.has(uid) ? 'yes' : 'no', muted: muted.has(uid) ? 'yes' : 'no', blocked: blocked.has(uid) ? 'yes' : 'no',
      replies: String(s.replies), mentions: String(s.mentions), retweets: String(s.retweets), dm_messages: String(s.dms),
      total_interactions: String(inter), last_interaction: last.has(uid) ? last.get(uid).toISOString().slice(0, 10) : '',
      following_order: String(i + 1), profile_url: h ? `https://x.com/${h}` : `https://x.com/i/user/${uid}`,
    });
    return row;
  });
}

function rowsToCSV(rows, cols = CSV_COLS) {
  const esc = (v) => { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n') + '\n';
}

if (typeof module !== 'undefined') module.exports = { zipIndex, zipText, zipSource, buildRows, rowsToCSV, CSV_COLS, tweetDate };
