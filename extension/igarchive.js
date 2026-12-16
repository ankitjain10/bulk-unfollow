// Bulk Unfollow - build the following list from an Instagram data download ("Export your information",
// JSON format), entirely in the browser. Uses zipIndex/zipText from archive.js.
// Files used (paths as found in a real export, Dec 2026):
//   connections/followers_and_following/following.json        {relationships_following:[{title:username, string_list_data:[{href,timestamp}]}]}
//   connections/followers_and_following/followers_1.json      [{string_list_data:[{href,value:username,timestamp}]}]   (followers_2.json… for big accounts)
//   connections/followers_and_following/close_friends.json    [{timestamp, label_values:[{label:'Username',value}, {label:'Name',value}]}]
//   connections/followers_and_following/blocked_profiles.json, restricted_profiles.json  (same shape as close_friends)
//   your_instagram_activity/likes/liked_posts.json           [{timestamp, label_values:[…, {title:'Owner', dict:[{dict:[{label:'Username'},{label:'Name'}]}]}]}]
//   your_instagram_activity/comments/post_comments_*.json    [{string_map_data:{'Media Owner':{value}, Time:{timestamp}}}]
'use strict';

// Meta exports UTF-8 text as if each byte were a Latin-1 character ("MoosewalaÃ°…"). Repair it.
function fixMeta(s) {
  if (!s || !/[\u0080-ÿ]/.test(s)) return s || '';
  try { const b = Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff); return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return s; }
}
const userFromHref = (h) => { const m = /instagram\.com\/(?:_u\/)?([A-Za-z0-9._]+)/.exec(h || ''); return m ? m[1] : ''; };

async function igZipSource(file) {
  const idx = await zipIndex(file);
  const byPath = new Map();
  for (const [name, e] of idx) byPath.set(name.replace(/^[^/]*\/(?=(connections|your_instagram_activity|ads_information|personal_information)\/)/, ''), e);
  const names = [...byPath.keys()];
  if (!names.some((n) => n.endsWith('followers_and_following/following.json')))
    throw new Error('No following.json inside this zip. Export "Followers and following" from Instagram in JSON format.');
  return { names, read: (n) => { const k = names.find((x) => x === n || x.endsWith('/' + n)); return k ? zipText(file, byPath.get(k)) : null; } };
}
async function igFolderSource(dir) {
  const files = new Map();
  async function walk(d, prefix) {
    for await (const [name, h] of d.entries()) {
      if (h.kind === 'directory') await walk(h, prefix + name + '/');
      else if (name.endsWith('.json')) files.set(prefix + name, h);
    }
  }
  await walk(dir, '');
  const names = [...files.keys()];
  if (!names.some((n) => n.endsWith('followers_and_following/following.json')))
    throw new Error('No following.json in this folder. Pick the unzipped Instagram download.');
  return { names, read: async (n) => { const k = names.find((x) => x === n || x.endsWith('/' + n)); return k ? (await files.get(k).getFile()).text() : null; } };
}

const IG_COLS = ['account_id', 'username', 'display_name', 'action', 'status', 'recommendation_reason', 'classification',
  'follows_you', 'close_friend', 'muted', 'blocked', 'liked_posts', 'comments', 'total_interactions', 'last_interaction',
  'followed_since', 'following_order', 'profile_url',
  'bio', 'followers_count', 'following_count', 'verified', 'protected', 'location', 'website', 'joined', 'account_state', 'enriched_at', 'avatar_url'];

const readJSON = async (src, n) => { const t = await src.read(n); return t ? JSON.parse(t) : null; };
const labelled = (entry) => { const o = {}; for (const lv of entry.label_values || []) if (lv.label) o[lv.label] = fixMeta(lv.value || ''); return o; };
const dateOf = (ts) => (ts ? new Date(ts * 1000).toISOString().slice(0, 10) : '');

async function buildInstagramRows(src, progress = () => {}) {
  progress('Reading who you follow…');
  const fj = await readJSON(src, 'connections/followers_and_following/following.json');
  const following = (fj && (fj.relationships_following || fj)) || [];
  const follows = following.map((e) => {
    const s = (e.string_list_data || [])[0] || {};
    return { u: fixMeta(e.title || s.value || userFromHref(s.href)), ts: s.timestamp || 0 };
  }).filter((x) => x.u);

  progress('Reading who follows you…');
  const followers = new Set();
  for (const n of src.names.filter((x) => /followers_and_following\/followers_\d+\.json$/.test(x))) {
    for (const e of (await readJSON(src, n)) || []) {
      const s = (e.string_list_data || [])[0] || {};
      const u = s.value || e.title || userFromHref(s.href); if (u) followers.add(u.toLowerCase());
    }
  }
  const setFrom = async (file) => {
    const out = new Map();
    for (const e of (await readJSON(src, 'connections/followers_and_following/' + file)) || []) { const l = labelled(e); if (l.Username) out.set(l.Username.toLowerCase(), l.Name || ''); }
    return out;
  };
  const close = await setFrom('close_friends.json'), blocked = await setFrom('blocked_profiles.json'), restricted = await setFrom('restricted_profiles.json');

  progress('Counting your likes and comments…');
  const likes = new Map(), comments = new Map(), names = new Map(), last = new Map();
  const touch = (u, ts) => { if (ts && (!last.has(u) || ts > last.get(u))) last.set(u, ts); };
  for (const n of src.names.filter((x) => /likes\/liked_posts(_\d+)?\.json$/.test(x))) {
    for (const e of (await readJSON(src, n)) || []) {
      const owner = (e.label_values || []).find((lv) => lv.title === 'Owner');
      const inner = owner && owner.dict && owner.dict[0] && owner.dict[0].dict;
      if (!inner) continue;
      const o = {}; for (const lv of inner) if (lv.label) o[lv.label] = fixMeta(lv.value || '');
      if (!o.Username) continue;
      const u = o.Username.toLowerCase();
      likes.set(u, (likes.get(u) || 0) + 1); if (o.Name && !names.has(u)) names.set(u, o.Name); touch(u, e.timestamp);
    }
  }
  for (const n of src.names.filter((x) => /comments\/(post|reels)_comments(_\d+)?\.json$/.test(x))) {
    const data = await readJSON(src, n);
    const list = Array.isArray(data) ? data : Object.values(data || {}).find(Array.isArray) || [];
    for (const e of list) {
      const m = e.string_map_data || {}; const owner = fixMeta((m['Media Owner'] || {}).value || '');
      if (!owner) continue;
      const u = owner.toLowerCase();
      comments.set(u, (comments.get(u) || 0) + 1); touch(u, (m.Time || {}).timestamp);
    }
  }

  progress('Building rows…');
  return follows.map(({ u, ts }, i) => {
    const k = u.toLowerCase(), lk = likes.get(k) || 0, cm = comments.get(k) || 0, inter = lk + cm;
    const row = Object.fromEntries(IG_COLS.map((c) => [c, '']));
    const why = close.has(k) ? 'Close friend' : blocked.has(k) ? 'You blocked this account' : restricted.has(k) ? 'You restricted this account'
      : followers.has(k) ? (inter ? `Follows you back; ${inter} likes and comments` : 'Follows you back')
      : inter ? `${inter} likes and comments from you` : 'No likes or comments found in your download';
    Object.assign(row, {
      account_id: u, username: u, display_name: names.get(k) || close.get(k) || '', action: '', status: 'following', recommendation_reason: why,
      follows_you: followers.has(k) ? 'yes' : 'no', close_friend: close.has(k) ? 'yes' : 'no',
      muted: restricted.has(k) ? 'yes' : 'no', blocked: blocked.has(k) ? 'yes' : 'no',
      liked_posts: String(lk), comments: String(cm), total_interactions: String(inter), last_interaction: dateOf(last.get(k)),
      followed_since: dateOf(ts), following_order: String(i + 1), profile_url: `https://www.instagram.com/${u}/`,
    });
    return row;
  });
}

if (typeof module !== 'undefined') module.exports = { fixMeta, igZipSource, igFolderSource, buildInstagramRows, IG_COLS };
