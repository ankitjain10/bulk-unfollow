// Bulk Unfollow v3 - side panel (approved design, WCAG 2.2). Screens: Get started (import), Pick, Review,
// Queue (running / paused / report). The CSV on the user's computer is the source of truth; the queue
// lives in background.js. Uses archive.js (buildRows, zipSource, folderSource, rowsToCSV, CSV_COLS) and
// rules.js (TAXONOMY, categorize, keptReason).
'use strict';

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (v) => (v || '').trim().toLowerCase();
const send = (msg) => chrome.runtime.sendMessage(msg);
const fmtN = (n) => { n = +n || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n); };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const PLATFORMS = {
  x: { name: 'X', file: 'x_following.csv', ready: true, unit: 'archive', idbKey: 'csv', reportTag: 'x',
    cols: () => CSV_COLS, archiveCols: ['follows_you', 'muted', 'blocked', 'replies', 'mentions', 'retweets', 'dm_messages', 'total_interactions', 'last_interaction', 'following_order'],
    href: (r) => (r.username ? `https://x.com/${encodeURIComponent(r.username)}` : `https://x.com/i/user/${encodeURIComponent(r.account_id)}`),
    avatarRe: /^https:\/\/pbs\.twimg\.com\//,
    steps: 'No archive yet? On x.com open <b>Settings → Your account → Download an archive</b>. X emails you, usually within a day.',
    zip: (f) => zipSource(f), folder: (d) => folderSource(d), build: (src, p) => buildRows(src, p),
    talk: 'you have talked to', muted: 'you muted or blocked' },
  ig: { name: 'Instagram', file: 'instagram_following.csv', ready: true, unit: 'data download', idbKey: 'csv-ig', reportTag: 'instagram',
    cols: () => IG_COLS, archiveCols: ['follows_you', 'close_friend', 'muted', 'blocked', 'liked_posts', 'comments', 'total_interactions', 'last_interaction', 'followed_since', 'following_order'],
    href: (r) => `https://www.instagram.com/${encodeURIComponent(r.username || r.account_id)}/`,
    avatarRe: /^https:\/\/([a-z0-9-]+\.)*(cdninstagram\.com|fbcdn\.net)\//,
    steps: 'No download yet? In Instagram open <b>Settings → Accounts Center → Your information and permissions → Export your information</b>, choose <b>Followers and following</b>, format <b>JSON</b>. Instagram notifies you when it is ready.',
    zip: (f) => igZipSource(f), folder: (d) => igFolderSource(d), build: (src, p) => buildInstagramRows(src, p),
    talk: 'you liked or commented on', muted: 'you restricted or blocked' },
};
const PL = () => PLATFORMS[ui.platform] || PLATFORMS.x;
const SORTS = [['followers', 'Most followers'], ['fewest', 'Fewest followers'], ['az', 'Name A to Z'], ['za', 'Name Z to A']];
const SVG = {
  unf: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7"/><path d="M16 11h6"/></svg>',
  keep: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7"/><path d="m16 11 2 2 4-4"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  save: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M7 5v14l12-7z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>',
  vf: '<svg class="vf" viewBox="0 0 24 24" role="img" aria-label="Verified"><path fill="currentColor" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.910-.2-3.92.81s-1.26 2.52-.8 3.91C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34zm-11.71 4.2L6.8 12.46l1.41-1.42 2.26 2.26 4.8-5.23 1.47 1.36-6.2 6.77z"/></svg>',
};

// ---------- CSV ----------
function parseCSV(text) {
  const bom = text.charCodeAt(0) === 0xfeff;
  if (bom) text = text.slice(1);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const cols = rows.shift() || [];
  return { cols, rows: rows.filter((r) => r.length > 1 || r[0] !== ''), bom, eol };
}
function toCSV(t) {
  const e = (v) => { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return (t.bom ? '﻿' : '') + [t.cols, ...t.rows].map((r) => r.map(e).join(',')).join(t.eol) + t.eol;
}
const rowsOf = (t) => t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i] || ''])));

// ---------- file handles (IndexedDB of the extension) ----------
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('xbu-fs', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbGet = async (k) => { const db = await idb(); return new Promise((res) => { const q = db.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); };
const idbPut = async (k, v) => { const db = await idb(); return new Promise((res) => { const tx = db.transaction('h', 'readwrite'); tx.objectStore('h').put(v, k); tx.oncomplete = res; }); };
const perm = async (h) => (await h.queryPermission({ mode: 'readwrite' })) === 'granted';

async function readTable(h) {
  const t = parseCSV(await (await h.getFile()).text());
  if (t.cols.indexOf('account_id') < 0) throw new Error('This file is not a Bulk Unfollow list (no account_id column).');
  return t;
}
async function writeTable(h, t) { const w = await h.createWritable(); await w.write(toCSV(t)); await w.close(); }
async function updateCSV(changes) {                    // {account_id: {col: value}}, read-modify-write
  const t = await readTable(handle);
  for (const c of Object.values(changes)) for (const k of Object.keys(c)) if (t.cols.indexOf(k) < 0) { t.cols.push(k); t.rows.forEach((r) => r.push('')); }
  const id = t.cols.indexOf('account_id');
  for (const r of t.rows) { const c = changes[r[id]]; if (c) for (const [k, v] of Object.entries(c)) r[t.cols.indexOf(k)] = String(v ?? ''); }
  await writeTable(handle, t);
  setTable(t);
}

// ---------- state ----------
let handle = null, table = null, rows = [], byId = {}, CAT = {}, KEPT = {};
let Q = { items: [], running: false, idle: true, total: 0, n: 0, msg: '', pausedBy: '', reportRunId: 0 }, DONE = [];
let ui = { theme: 'auto', size: '16', platform: 'x', view: 'pick', sort: 'followers', dry: false, p: {}, savedReports: [] };
let refOff = new Set();   // Re-follow screen: accounts the user unticked
let importing = null, search = '', openMenu = null, editing = null, naming = null, confirmDel = null, confirmDiscard = false, history = [], needPerm = false;
const PS = () => (ui.p[ui.platform] ||= { picks: [], lists: [], kept: [], reviewCat: '' });
const saveUi = () => chrome.storage.local.set({ xbuUi: ui });

function setTable(t) {
  table = t; rows = rowsOf(t); byId = {}; CAT = {}; KEPT = {};
  for (const r of rows) { byId[r.account_id] = r; CAT[r.account_id] = categorize(r); KEPT[r.account_id] = keptReason(r); }
}
const queued = () => new Set(Q.items.map((x) => x.id));
const gone = (r) => ['unfollowed', 'not following'].includes(norm(r.status));
const eligible = (r, qs) => !gone(r) && !['follow', 'withheld'].includes(norm(r.action)) && !qs.has(r.account_id) && !KEPT[r.account_id];
// Accounts that can be followed again: marked unfollowed / no longer followed, and the profile still exists.
const lostRows = () => rows.filter((r) => gone(r) && !['suspended', 'not_found', 'withheld'].includes(norm(r.account_state)) && norm(r.action) !== 'withheld');
const checkRows = (qs) => rows.filter((r) => !gone(r) && norm(r.action) !== 'withheld' && !['suspended', 'not_found', 'withheld'].includes(norm(r.account_state)) && !qs.has(r.account_id));
const followJob = (id, u, cat) => ({ id, u, cat: cat || 'follow again', mode: 'follow', platform: ui.platform });
const jobLabel = (x) => (x.mode === 'enrich' ? 'look up' : x.mode === 'follow' ? 'follow again' : x.cat);
function counts() {
  const qs = queued(), c = {};
  for (const r of rows) if (eligible(r, qs)) { const k = CAT[r.account_id].cat; c[k] = (c[k] || 0) + 1; }
  return c;
}
function expand(items) {
  const out = new Set();
  for (const it of items) {
    if (it.startsWith('G:')) { const g = TAXONOMY.find(([n]) => n === it.slice(2)); if (g) g[2].forEach((c) => out.add(c)); }
    else out.add(it);
  }
  return out;
}
function describe(items) {
  const g = items.filter((x) => x.startsWith('G:')).length, c = items.length - g;
  return [g && plural(g, 'group', 'groups'), c && plural(c, 'category', 'categories')].filter(Boolean).join(' and ') || 'nothing';
}

// ---------- theme and size ----------
function applyPrefs() {
  const r = document.documentElement;
  if (ui.theme === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = ui.theme;
  r.dataset.size = ui.size;
}

// ---------- toast ----------
let toastT = 0;
function toast(msg, undoFn) {
  $('toastmsg').textContent = msg;
  const b = $('toastbtn'); b.hidden = !undoFn; b.onclick = () => { $('toast').hidden = true; undoFn && undoFn(); };
  $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => ($('toast').hidden = true), undoFn ? 6000 : 3500);
}

// ---------- worker results -> CSV ----------
let flushing = false;
async function flush() {
  if (flushing || !handle || !(await perm(handle))) return;
  flushing = true;
  try {
    const { xbuResults = {} } = await chrome.storage.local.get('xbuResults');
    const ids = Object.keys(xbuResults).filter((id) => (xbuResults[id].platform || 'x') === ui.platform);   // other platform: wait until its list is open
    if (ids.length) {
      await updateCSV(Object.fromEntries(ids.map((id) => [id, xbuResults[id].change])));
      await send({ type: 'ack', entries: ids.map((id) => [id, xbuResults[id].seq]) });
    }
  } catch (e) { console.error(e); } finally { flushing = false; }
}

// ---------- load ----------
async function load() {
  const s = await chrome.storage.local.get(['xbuUi', 'xbuQ', 'xbuDone']);
  ui = { ...ui, ...(s.xbuUi || {}) }; ui.p ||= {};
  // settings saved by older versions: v2 used sort names like 'followers_desc' and 'name_asc'
  ui.sort = { followers_desc: 'followers', followers_asc: 'fewest', name_asc: 'az', name_desc: 'za' }[ui.sort] || ui.sort;
  if (!SORTS.some((x) => x[0] === ui.sort)) ui.sort = 'followers';
  if (!['pick', 'review', 'queue', 'refollow', 'kept'].includes(ui.view)) ui.view = 'pick';
  if (!PLATFORMS[ui.platform]) ui.platform = 'x';
  Q = { ...Q, ...(s.xbuQ || {}) }; DONE = s.xbuDone || [];
  applyPrefs();
  handle = await idbGet(PL().idbKey);
  table = null; needPerm = false;
  if (handle) {
    if (await perm(handle)) {
      try { setTable(await readTable(handle)); await flush(); } catch (e) { handle = null; toast(e.message); }
    } else needPerm = true;
  }
  render();
  autoSaveReport();
}

let rerenderT = 0;
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (area !== 'local') return;
  if (ch.xbuQ) Q = { ...Q, ...(ch.xbuQ.newValue || {}) };
  if (ch.xbuDone) DONE = ch.xbuDone.newValue || [];
  if (ch.xbuResults && Object.keys(ch.xbuResults.newValue || {}).length) await flush();
  if (ch.xbuQ || ch.xbuDone || ch.xbuResults) { clearTimeout(rerenderT); rerenderT = setTimeout(() => { render(); autoSaveReport(); }, 150); }
});

// ---------- render ----------
let lastScroll = {};
function render() {
  const body = document.querySelector('[data-body]');
  if (body) lastScroll[body.dataset.body] = body.scrollTop;
  const active = document.activeElement && document.activeElement.id;
  const caret = active === 'q' ? document.activeElement.selectionStart : null;
  renderHead();
  if (ui.legalAck !== LEGAL_VERSION) { $('tabs').hidden = true; $('app').innerHTML = legalView(); wire(); return; }
  const connected = !!table && !importing;
  $('tabs').hidden = !connected;
  if (connected) renderTabs();
  const app = $('app');
  if (!connected) app.innerHTML = startView();
  else if (ui.view === 'review') app.innerHTML = reviewView();
  else if (ui.view === 'queue') app.innerHTML = queueView();
  else if (ui.view === 'refollow') app.innerHTML = refollowView();
  else if (ui.view === 'kept') app.innerHTML = keptView();
  else app.innerHTML = pickView();
  wire();
  const nb = document.querySelector('[data-body]');
  if (nb && lastScroll[nb.dataset.body]) nb.scrollTop = lastScroll[nb.dataset.body];
  if (active) { const e = $(active); if (e) { e.focus(); if (caret != null && e.setSelectionRange) e.setSelectionRange(caret, caret); } }
}

function renderHead() {
  const P = PLATFORMS[ui.platform];
  const themeIcon = ui.theme === 'light' ? SVG.sun : ui.theme === 'dark' ? SVG.moon : SVG.auto;
  const themeName = { auto: 'Auto (follows Chrome)', light: 'Light', dark: 'Dark' }[ui.theme];
  const sizeName = { 16: 'standard', 18: 'large', 20: 'extra large' }[ui.size];
  $('head').innerHTML = `<img src="icons/icon-48.png" alt="">
    <div class="dd plat"><button id="b-plat" aria-haspopup="menu" aria-expanded="${openMenu === 'plat'}" data-open="plat" aria-label="Platform: ${P.name}. Change">
      <span><small>Bulk Unfollow</small>${P.name}</span>${SVG.chev}</button>
      <div class="menu" role="menu" aria-label="Platform" ${openMenu === 'plat' ? '' : 'hidden'}>${Object.entries(PLATFORMS).map(([k, d]) =>
        `<button class="opt" role="menuitemradio" aria-checked="${k === ui.platform}" data-plat="${k}" ${d.ready ? '' : 'disabled'}><span class="dot"></span><span><b>${d.name}</b><small style="display:block;color:var(--muted)">${d.ready ? d.file : 'Coming soon'}</small></span></button>`).join('')}</div></div>
    <button class="iconbtn" id="b-size" aria-label="Text size: ${sizeName}. Change">Aa</button>
    <button class="iconbtn" id="b-theme" aria-label="Theme: ${themeName}. Change" title="Theme: ${themeName}">${themeIcon}</button>`;
}
function renderTabs() {
  const sel = (v) => ui.view === v;
  const reviewN = reviewTotal();
  $('tabs').innerHTML = `<button role="tab" aria-selected="${sel('pick')}" data-view="pick">Pick</button>
    <button role="tab" aria-selected="${sel('review')}" data-view="review">Review${reviewN ? ` <b>${reviewN}</b>` : ''}</button>
    <button role="tab" aria-selected="${sel('queue')}" data-view="queue">Queue${Q.items.length ? ` <b>${Q.items.length}</b>` : ''}</button>`;
}

// ---------- Before you start (shown once, must be accepted) ----------
const LEGAL_VERSION = '1';
const TERMS_URL = 'https://github.com/ankitjaincse10/bulk-unfollow/blob/main/DISCLAIMER.md';
function legalView() {
  return `<div class="pb" data-body="legal">
    <p><b>Before you start</b></p>
    <div class="status warn"><span class="grow"><b>Using this tool can put your account at risk.</b> X and Instagram restrict automated activity, including bulk unfollowing. They may limit, lock or suspend accounts that use tools like this.</span></div>
    <ul class="terms">
      <li>Bulk Unfollow is an independent, open-source tool. It is <b>not made by, affiliated with or endorsed by X Corp. or Meta</b>.</li>
      <li>It presses Unfollow for you in your own browser. <b>You are responsible</b> for whether that follows each platform's rules, and for any action they take.</li>
      <li>Start with a practice run, go slowly, and stop if you see a warning or "Try again later".</li>
      <li>Your data stays on this computer. There is no server, and nothing is sent to the authors or to any AI service.</li>
      <li>Provided "as is", without warranty, under the MIT License.</li>
    </ul>
    <p><a class="link" href="${TERMS_URL}" target="_blank" rel="noopener">Read the full terms and risks</a></p></div>
    <div class="tray"><label class="check"><input type="checkbox" id="legal-ok"> I understand and accept these risks</label>
      <button class="btn primary block" id="b-legal" disabled>Continue</button></div>`;
}

// ---------- Get started / import ----------
function startView() {
  const P = PL();
  if (importing && importing.phase === 'reading') return `<div class="pb" data-body="start"><div class="status" role="status"><span class="grow"><b>Reading your ${esc(PL().name)} ${esc(PL().unit)}…</b><br>${esc(importing.msg)}</span></div></div>`;
  if (importing && importing.phase === 'ready') {
    const c = importing.counts;
    return `<div class="pb" data-body="start">
      <p><b>Found ${c.total} accounts you follow</b></p>
      <div class="stats"><div class="stat"><b>${c.mutual}</b><span>follow you back</span></div><div class="stat"><b>${c.talk}</b><span>${PL().talk}</span></div>
        <div class="stat"><b>${c.muted}</b><span>${PL().muted}</span></div><div class="stat"><b>${c.named}</b><span>with a name already</span></div></div>
      <p class="note">From <b>${esc(importing.name)}</b>. Read on this computer; nothing was uploaded.</p></div>
      <div class="tray">${table
        ? `<button class="btn primary block" id="b-merge">Update my current list</button><p class="note">Keeps your choices and adds anyone new. Accounts you no longer follow are marked "not following".</p>
           <button class="btn secondary block" id="b-savenew">Save as a new list instead</button>`
        : `<button class="btn primary block" id="b-savenew">Save the list (${esc(P.file)})</button>`}
        <button class="btn neutral block" id="b-cancelimport">Cancel</button></div>`;
  }
  const re = needPerm && handle ? `<button class="btn primary block" id="b-reconnect">Reconnect ${esc(handle.name)}</button><p class="note">Chrome asks once per session before the extension may edit your list.</p>` : '';
  return `<div class="pb" data-body="start">
    <p><b>Let's find who you follow</b></p>
    <p class="note">Bulk Unfollow reads your ${P.name} ${P.unit} on this computer. Nothing is uploaded.</p>
    ${re}
    <div class="drop"><b>Your ${P.name} ${P.unit}</b>
      <button class="btn ${re ? 'secondary' : 'primary'} block" id="b-zip">Choose ${P.unit === 'archive' ? 'archive' : 'download'} .zip</button>
      <button class="btn secondary block" id="b-folder">Choose unzipped folder</button></div>
    <button class="btn neutral block" id="b-opencsv">Open a list I saved before</button>
    <p class="note">${P.steps}</p>
    <p class="note">Independent tool, not affiliated with X or Meta. Automated unfollowing can put your account at risk. <a class="link" href="${TERMS_URL}" target="_blank" rel="noopener">Terms and risks</a></p></div>`;
}
async function startImport(kind) {
  try {
    let src, name;
    if (kind === 'zip') {
      const [fh] = await window.showOpenFilePicker({ types: [{ description: `${PL().name} ${PL().unit}`, accept: { 'application/zip': ['.zip'] } }] });
      const file = await fh.getFile(); name = file.name;
      importing = { phase: 'reading', msg: 'Opening the zip…' }; render();
      src = await PL().zip(file);
    } else {
      const dir = await window.showDirectoryPicker(); name = dir.name;
      importing = { phase: 'reading', msg: 'Opening the folder…' }; render();
      src = await PL().folder(dir);
    }
    const newRows = await PL().build(src, (m) => { importing.msg = m; render(); });
    importing = { phase: 'ready', rows: newRows, name, counts: {
      total: newRows.length, mutual: newRows.filter((r) => r.follows_you === 'yes').length,
      talk: newRows.filter((r) => +r.total_interactions > 0).length, muted: newRows.filter((r) => r.muted === 'yes' || r.blocked === 'yes').length,
      named: newRows.filter((r) => r.display_name).length } };
    render();
  } catch (e) { importing = null; render(); if (e.name !== 'AbortError') toast(`Could not read the ${PL().unit}: ` + e.message); }
}
async function saveNew() {
  try {
    const h = await window.showSaveFilePicker({ suggestedName: PLATFORMS[ui.platform].file, types: [{ description: 'CSV', accept: { 'text/csv': ['.csv'] } }] });
    const w = await h.createWritable(); await w.write(rowsToCSV(importing.rows, PL().cols())); await w.close();
    await idbPut(PL().idbKey, h); handle = h; importing = null; needPerm = false;
    setTable(await readTable(h)); ui.view = 'pick'; saveUi(); render();
    toast(`Saved ${rows.length} accounts to ${h.name}`);
  } catch (e) { if (e.name !== 'AbortError') toast('Could not save: ' + e.message); }
}
// Merge a fresh archive into the connected list: keep every decision and enrichment, refresh archive columns.
async function mergeInto() {
  try {
    const t = await readTable(handle);
    const cols = [...t.cols]; for (const c of PL().cols()) if (!cols.includes(c)) cols.push(c);
    const old = Object.fromEntries(rowsOf(t).map((r) => [r.account_id, r]));
    const seen = new Set(), out = [];
    let added = 0, stopped = 0;
    for (const n of importing.rows) {
      seen.add(n.account_id);
      const o = old[n.account_id];
      if (!o) { out.push(n); added++; continue; }
      const m = { ...o }; for (const c of PL().archiveCols) m[c] = n[c];
      if (!m.username && n.username) { m.username = n.username; m.display_name = m.display_name || n.display_name; m.profile_url = n.profile_url; }
      if (norm(m.status) === 'not following') m.status = 'following';
      out.push(m);
    }
    for (const o of Object.values(old)) if (!seen.has(o.account_id)) { const m = { ...o }; if (!gone(m)) { m.status = 'not following'; stopped++; } out.push(m); }
    const nt = { cols, rows: out.map((r) => cols.map((c) => r[c] ?? '')), bom: t.bom, eol: t.eol };
    await writeTable(handle, nt); setTable(nt); importing = null; ui.view = 'pick'; saveUi(); render();
    toast(`List updated: ${added} new, ${stopped} you no longer follow`);
  } catch (e) { toast('Could not update the list: ' + e.message); }
}
async function openCsv() {
  try {
    const [h] = await window.showOpenFilePicker({ types: [{ description: 'CSV', accept: { 'text/csv': ['.csv'] } }] });
    await h.requestPermission({ mode: 'readwrite' });
    setTable(await readTable(h)); await idbPut(PL().idbKey, h); handle = h; needPerm = false; await flush(); render();
  } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
}

// ---------- Pick ----------
function pickView() {
  const ps = PS(), c = counts(), on = expand(ps.picks), qs = queued();
  const alwaysKept = rows.filter((r) => !gone(r) && KEPT[r.account_id] && norm(r.action) !== 'follow').length;
  const keptByYou = rows.filter((r) => !gone(r) && norm(r.action) === 'follow').length;
  const notEnriched = rows.filter((r) => !r.enriched_at && !gone(r) && norm(r.action) !== 'withheld' && !qs.has(r.account_id)).length;
  const total = [...on].reduce((t, k) => t + (c[k] || 0), 0);
  const edit = ps.lists.find((l) => l.id === editing);
  let h = `<div class="pb" data-body="pick">`;
  if (edit) h += `<div class="editing" role="status"><span>Editing <b>${esc(edit.name)}</b>: change your picks, then save.</span><button class="btn neutral" id="b-editcancel">Cancel</button><button class="btn primary" id="b-editsave">Save changes</button></div>`;
  h += `<div class="status" role="status"><span class="grow"><b>${alwaysKept}</b> accounts are always kept: ${ui.platform === 'ig' ? 'close friends, accounts whose posts you often like or comment on,' : 'people you interact with'} and small personal accounts.${keptByYou ? ` <b>${keptByYou}</b> more you chose to keep.` : ''}</span><button class="btn secondary" data-view="kept">See them</button></div>`;
  if (notEnriched) h += `<div class="status warn"><span class="grow"><b>${notEnriched}</b> accounts have no name or bio yet, so most are in Unsorted.</span><button class="btn secondary" id="b-enrich">Look them up</button></div>`;
  const lostN = lostRows().filter((r) => !qs.has(r.account_id)).length;
  h += `<div class="status"><span class="grow">${lostN ? `<b>${lostN}</b> ${lostN === 1 ? 'account' : 'accounts'} you no longer follow.` : 'Unfollowed someone by mistake?'}</span><button class="btn secondary" data-view="refollow">Re-follow</button></div>`;
  h += listsBox();
  for (const [g, desc, cats] of TAXONOMY) {
    const gsum = cats.reduce((t, k) => t + (c[k] || 0), 0);
    const all = ps.picks.includes('G:' + g), gid = 'g-' + g.replace(/\W/g, '');
    h += `<section class="grp" aria-labelledby="${gid}"><div class="grp-h"><b id="${gid}">${esc(g)} <small>${esc(desc)} · ${gsum}</small></b>
      <label class="allsw"><input type="checkbox" role="switch" data-group="${esc(g)}" ${all ? 'checked' : ''} aria-label="Select all of ${esc(g)}"> All</label></div>
      <div class="chips">${cats.map((k) => { const n = c[k] || 0, pressed = all || ps.picks.includes(k);
        return `<button class="chip ${n ? '' : 'zero'}" aria-pressed="${pressed}" data-cat="${esc(k)}" ${all ? 'disabled title="Included by All"' : ''}>${esc(k)} <span class="ct">${n}</span></button>`; }).join('')}</div></section>`;
  }
  h += `</div><div class="tray"><p aria-live="polite"><b>${total}</b> accounts from <b>${on.size}</b> categories</p>
    <div class="row2"><button class="btn neutral" id="b-undo" ${history.length ? '' : 'disabled'}>${SVG.undo} Undo</button>
      <button class="btn secondary" id="b-savelist" ${ps.picks.length ? '' : 'disabled'}>${SVG.save} Save list</button></div>
    <button class="btn primary block" id="b-toreview" ${total ? '' : 'disabled'}>Review ${total} accounts</button></div>`;
  return h;
}
function listsBox() {
  const ps = PS();
  if (!ps.lists.length && naming !== 'new') return '';
  const c = counts(), same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  let h = `<details class="lists" ${naming || editing || confirmDel ? 'open' : ''}><summary>Saved lists (${ps.lists.length})</summary>`;
  if (naming === 'new') h += `<div class="lcard naming">${nameBox('new', '')}</div>`;
  for (const l of ps.lists) {
    const n = [...expand(l.items)].reduce((t, k) => t + (c[k] || 0), 0);
    if (naming === l.id) { h += `<div class="lcard naming">${nameBox(l.id, l.name)}</div>`; continue; }
    const inUse = same(l.items, ps.picks);
    h += `<div class="lcard ${inUse ? 'on' : ''}"><div class="ltext"><b>${esc(l.name)}</b><span class="note">${describe(l.items)} · ${n} accounts${inUse ? ' · in use' : ''}</span></div><div class="lacts">`;
    h += confirmDel === l.id
      ? `<span class="lask">Delete?</span><button class="ib" data-lkeep="${l.id}" aria-label="Keep ${esc(l.name)}" title="Keep">${SVG.close}</button><button class="ib danger" data-ldel2="${l.id}" aria-label="Delete ${esc(l.name)} now" title="Delete">${SVG.trash}</button>`
      : `<button class="ib primary" data-lapply="${l.id}" aria-label="Apply ${esc(l.name)}" title="Apply">${SVG.check}</button>
         <button class="ib" data-ledit="${l.id}" aria-label="Edit the picks in ${esc(l.name)}" title="Edit picks">${SVG.sliders}</button>
         <button class="ib" data-lren="${l.id}" aria-label="Rename ${esc(l.name)}" title="Rename">${SVG.pencil}</button>
         <button class="ib" data-ldel="${l.id}" aria-label="Delete ${esc(l.name)}" title="Delete">${SVG.trash}</button>`;
    h += `</div></div>`;
  }
  return h + `</details>`;
}
const nameBox = (id, v) => `<div class="namebox"><input id="nm" maxlength="40" value="${esc(v)}" aria-label="List name" placeholder="Name this list, e.g. Less news"><button class="ib" id="b-namecancel" aria-label="Cancel" title="Cancel">${SVG.close}</button><button class="ib primary" data-nameok="${id}" aria-label="Save list" title="Save">${SVG.check}</button></div>`;
function setPicks(next) { const ps = PS(); history.push([...ps.picks]); if (history.length > 50) history.shift(); ps.picks = next; saveUi(); render(); }

// ---------- Review ----------
function reviewCats() { const c = counts(), on = expand(PS().picks); return TAXONOMY.flatMap(([, , cats]) => cats).filter((k) => on.has(k) && c[k]); }
function reviewTotal() { const c = counts(); return reviewCats().reduce((t, k) => t + c[k], 0); }
function reviewRows(cats) {
  const qs = queued(), q = norm(search).replace(/^@/, '');
  const ps = PS(); if (!cats.includes(ps.reviewCat)) ps.reviewCat = cats[0] || '';
  let list = rows.filter((r) => eligible(r, qs) && (q ? cats.includes(CAT[r.account_id].cat) : CAT[r.account_id].cat === ps.reviewCat));
  if (q) list = list.filter((r) => norm(r.username).includes(q) || norm(r.display_name).includes(q));
  const f = (r) => +r.followers_count || 0, nm = (r) => r.display_name || r.username || '';
  const by = { followers: (a, b) => f(b) - f(a), fewest: (a, b) => f(a) - f(b), az: (a, b) => nm(a).localeCompare(nm(b), undefined, { sensitivity: 'base' }), za: (a, b) => nm(b).localeCompare(nm(a), undefined, { sensitivity: 'base' }) }[ui.sort];
  return list.sort(by || ((a, b) => f(b) - f(a)));
}
function reviewView() {
  const cats = reviewCats();
  if (!cats.length) return `<div class="pb" data-body="review"><div class="empty"><p><b>Nothing to review yet</b></p><p>Pick some categories first. Accounts already in the queue are not shown here.</p><button class="btn primary" data-view="pick">Pick categories</button></div></div>`;
  const ps = PS(), c = counts(), list = reviewRows(cats), keptSet = new Set(ps.kept);
  const sortName = (SORTS.find((s) => s[0] === ui.sort) || SORTS[0])[1];
  const q = search.trim();
  let h = `<div class="pb flush" data-body="review"><div class="rh" data-rh>
    <label class="search">${SVG.search}<input id="q" type="search" value="${esc(search)}" placeholder="Search @handle or name" aria-label="Search accounts in your picked categories"></label>
    <div class="row2">
      <div class="dd"><button id="b-cat" aria-haspopup="menu" aria-expanded="${openMenu === 'cat'}" data-open="cat" ${q ? 'disabled' : ''}><span><small>Category</small>${esc(ps.reviewCat)} · ${c[ps.reviewCat] || 0}</span>${SVG.chev}</button>
        <div class="menu" role="menu" aria-label="Category" ${openMenu === 'cat' ? '' : 'hidden'}>${cats.map((k) => `<button class="opt" role="menuitemradio" aria-checked="${k === ps.reviewCat}" data-rcat="${esc(k)}"><span class="dot"></span>${esc(k)} · ${c[k]}</button>`).join('')}</div></div>
      <div class="dd"><button id="b-sort" aria-haspopup="menu" aria-expanded="${openMenu === 'sort'}" data-open="sort"><span><small>Sort</small>${sortName}</span>${SVG.chev}</button>
        <div class="menu right" role="menu" aria-label="Sort" ${openMenu === 'sort' ? '' : 'hidden'}>${SORTS.map(([k, t]) => `<button class="opt" role="menuitemradio" aria-checked="${k === ui.sort}" data-sort="${k}"><span class="dot"></span>${t}</button>`).join('')}</div></div>
    </div></div>
    <div class="legend"><span style="color:var(--danger)">${SVG.unf}</span><span>will unfollow</span><span style="color:var(--ok)">${SVG.keep}</span><span>keep</span>${q ? `<span>· ${plural(list.length, 'match', 'matches')} in your picked categories</span>` : ''}</div>`;
  if (!list.length) h += `<div class="empty"><p>No account matches "${esc(q)}".</p></div>`;
  for (const r of list) {
    const k = keptSet.has(r.account_id), name = r.display_name || (r.username ? '@' + r.username : 'Account ' + r.account_id);
    const av = PL().avatarRe.test(r.avatar_url || '') ? `<img class="av" src="${esc(r.avatar_url)}" alt="">` : `<span class="av" aria-hidden="true">${esc((name.replace(/^@/, '')[0] || '?').toUpperCase())}</span>`;
    const href = PL().href(r);
    const sub = [r.display_name && r.username && '@' + r.username, r.followers_count && fmtN(r.followers_count) + ' followers', r.followed_since && 'followed since ' + r.followed_since.slice(0, 4), q && CAT[r.account_id].cat].filter(Boolean).join(' · ');
    h += `<div class="acct ${k ? 'kept' : ''}">${av}<span class="who"><b><a href="${href}" target="_blank" rel="noopener">${esc(name)}</a> ${r.verified === 'yes' ? SVG.vf : ''}</b><span>${esc(sub)}</span></span>
      <button class="tog ${k ? 'keep' : 'unf'}" data-keep="${esc(r.account_id)}" aria-pressed="${k}" aria-label="Keep ${esc(r.username ? '@' + r.username : name)}" title="${k ? 'Kept. Tap to unfollow instead' : 'Will unfollow. Tap to keep'}">${k ? SVG.keep : SVG.unf}</button></div>`;
  }
  const keepN = list.filter((r) => keptSet.has(r.account_id)).length, addN = list.length - keepN;
  h += `</div><div class="tray"><label class="check"><input type="checkbox" id="dry" ${ui.dry ? 'checked' : ''}> Practice run: open profiles, don't unfollow</label>
    <button class="btn danger block" id="b-queue" ${list.length ? '' : 'disabled'}>${ui.dry ? 'Practice' : 'Unfollow'} ${addN}${keepN ? `, keep ${keepN}` : ''}</button></div>`;
  return h;
}
async function queueShown() {
  const cats = reviewCats(), list = reviewRows(cats), ps = PS(), keptSet = new Set(ps.kept);
  const keep = list.filter((r) => keptSet.has(r.account_id)), add = list.filter((r) => !keptSet.has(r.account_id));
  try {
    const ch = {};
    for (const r of keep) ch[r.account_id] = { action: 'follow', classification: CAT[r.account_id].cat };
    for (const r of add) ch[r.account_id] = { classification: CAT[r.account_id].cat, ...(ui.dry ? {} : { status: 'queued' }) };
    if (Object.keys(ch).length) await updateCSV(ch);
  } catch (e) { toast('Could not save to your list: ' + e.message); return; }
  ps.kept = ps.kept.filter((id) => !keep.some((r) => r.account_id === id)); saveUi();
  let res = null;
  if (add.length) res = await send({ type: 'enqueue', items: add.map((r) => ({ id: r.account_id, u: r.username, cat: CAT[r.account_id].cat, mode: 'unfollow', dry: ui.dry, platform: ui.platform })) });
  search = '';
  toast(res && res.paused ? `${plural(add.length, 'account', 'accounts')} added. The queue is paused; press Resume on the Queue tab to start.`
    : add.length ? `${plural(add.length, 'account', 'accounts')} added to the queue${keep.length ? `, ${keep.length} kept` : ''}` : `${plural(keep.length, 'account', 'accounts')} kept`);
  render();
}

// ---------- Queue, paused, report ----------
function queueView() {
  if (Q.reportRunId) return reportView();
  const qs = queued(), csvQueued = rows.filter((r) => norm(r.status) === 'queued' && !qs.has(r.account_id));
  if (!Q.items.length) {
    return `<div class="pb" data-body="queue"><div class="empty"><p><b>The queue is empty</b></p>
      ${csvQueued.length ? `<p>${plural(csvQueued.length, 'account is', 'accounts are')} marked "queued" in your list from an earlier session.</p><button class="btn primary" id="b-restore">Put them back in the queue</button>` : `<p>Pick categories and review them to add accounts here.</p><button class="btn primary" data-view="pick">Pick categories</button>`}
    </div></div>`;
  }
  const paused = !Q.running, dry = Q.items.every((x) => x.dry);
  const pct = Q.total ? Math.round(100 * Q.n / Q.total) : 0;
  let h = `<div class="pb" data-body="queue">`;
  if (paused) {
    h += `<div class="status warn" role="status"><span class="grow"><b>Paused.</b> ${esc(Q.msg && Q.msg !== 'Paused' ? Q.msg : 'Your queue is saved.')}</span></div>
      <div class="stats"><div class="stat"><b>${Q.n}</b><span>done so far</span></div><div class="stat"><b>${Q.items.length}</b><span>still waiting</span></div></div>
      <p class="note">Nothing restarts on its own. Come back whenever you like${Q.pausedBy === 'limits' ? ', ideally after 15 minutes or tomorrow,' : ''} and press Resume. The queue is kept even if you close Chrome.</p>`;
  } else {
    h += `<div class="status" role="status" aria-live="polite"><span class="grow"><b>${dry ? 'Practice run' : { follow: 'Following again', enrich: 'Looking up' }[Q.items[0].mode] || 'Unfollowing'}:</b> ${Q.n} of ${Q.total} done</span><button class="btn neutral" id="b-showtab">Show tab</button></div>
      <div class="meter" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
  }
  h += `<div>`;
  Q.items.slice(0, 200).forEach((x, i) => {
    const r = byId[x.id] || { username: x.u, account_id: x.id };
    const name = r.display_name || (r.username ? '@' + r.username : 'Account ' + x.id);
    const now = i === 0 && Q.running && !Q.idle;
    h += `<div class="q"><span class="who"><b>${esc(name)}</b><span>${esc(jobLabel(x))}${x.dry ? ' · practice' : ''}${(x.platform || 'x') !== ui.platform ? ' · ' + PLATFORMS[x.platform || 'x'].name : ''}</span></span>
      ${now ? '<span class="res-wait">Working…</span>' : `<span class="res-wait">Waiting</span><button class="iconbtn" data-qrm="${esc(x.id)}" aria-label="Remove ${esc(name)} from the queue">✕</button>`}</div>`;
  });
  if (Q.items.length > 200) h += `<p class="note" style="padding:10px 0">… and ${Q.items.length - 200} more</p>`;
  h += `</div></div><div class="tray">`;
  if (paused) {
    h += `<button class="btn primary block" id="b-resume">${SVG.play} Resume</button>`;
    h += confirmDiscard
      ? `<div class="row2"><button class="btn danger" id="b-discard2">Discard ${Q.items.length}</button><button class="btn neutral" id="b-discardno">Keep them</button></div>`
      : `<button class="btn neutral block" id="b-discard">Discard queue</button>`;
  } else {
    h += `<p class="note">If pages stop loading, the queue pauses and saves itself.</p>
      <div class="row2"><button class="btn neutral" id="b-pause">${SVG.pause} Pause</button><button class="btn secondary" id="b-savestop">${SVG.save} Save &amp; stop</button></div>`;
  }
  return h + `</div>`;
}
// ---------- Always kept ("See them") ----------
// Why an account is protected, ignoring a "protect = no" override, so switched-off accounts stay listed.
const baseReason = (r) => (norm(r.action) === 'follow' ? 'Kept by you' : keptReason({ ...r, protect: '' }));
function keptView() {
  const groups = [['Close friend', 'On your Close Friends list'], ['You interact with this account', ui.platform === 'ig' ? 'You liked or commented on their posts 3 or more times' : 'You replied to, mentioned, reposted or messaged them 3 or more times'],
    ['Small personal account', 'Not verified, 300 followers or fewer'], ['Kept by you', 'You marked them keep in Review']];
  const list = rows.filter((r) => !gone(r) && baseReason(r));
  const off = list.filter((r) => norm(r.protect) === 'no' && norm(r.action) !== 'follow').length;
  let h = `<div class="pb" data-body="kept"><p><b>Always kept</b></p>
    <p class="note">These accounts are never picked for unfollowing. Switch one off to put it back in its category${off ? ` (<b>${off}</b> switched off)` : ''}.</p>`;
  for (const [reason, desc] of groups) {
    const g = list.filter((r) => baseReason(r) === reason).sort((a, b) => (+b.total_interactions || 0) - (+a.total_interactions || 0));
    if (!g.length) continue;
    h += `<section class="grp"><div class="grp-h"><b>${esc(reason === 'You interact with this account' ? 'You interact with them' : reason)} <small>${esc(desc)} · ${g.length}</small></b></div>`;
    for (const r of g) {
      const id = r.account_id, name = r.display_name || (r.username ? '@' + r.username : 'Account ' + id);
      const on = reason === 'Kept by you' ? true : norm(r.protect) !== 'no';
      const n = +r.total_interactions || 0, cat = CAT[id] ? CAT[id].cat : '';
      const sub = [r.username && r.display_name ? '@' + r.username : '', reason === 'You interact with this account' ? plural(n, 'interaction', 'interactions') : '', !on && cat ? 'back in ' + cat : ''].filter(Boolean).join(' · ');
      h += `<div class="q"><span class="who"><b><a href="${esc(PL().href(r))}" target="_blank" rel="noopener">${esc(name)}</a></b><span>${esc(sub)}</span></span>
        <label class="allsw"><input type="checkbox" role="switch" data-protect="${esc(id)}" ${on ? 'checked' : ''} aria-label="Protect ${esc(name)}"></label></div>`;
    }
    h += `</section>`;
  }
  if (!list.length) h += `<div class="empty"><p><b>No accounts are protected</b></p></div>`;
  return h + `</div><div class="tray"><button class="btn primary block" data-view="pick">Back to Pick</button></div>`;
}

// ---------- Re-follow ----------
function refollowView() {
  const qs = queued(), list = lostRows().filter((r) => !qs.has(r.account_id));
  const sel = list.filter((r) => !refOff.has(r.account_id)), inQ = Q.items.filter((x) => x.mode === 'follow').length;
  const checkN = checkRows(qs).length, mins = Math.max(1, Math.round(checkN * 2.5 / 60));
  let h = `<div class="pb" data-body="refollow"><p><b>Follow accounts again</b></p>`;
  if (inQ) h += `<div class="status" role="status"><span class="grow"><b>${inQ}</b> already waiting in the queue to be followed again.</span><button class="btn neutral" data-view="queue">Open queue</button></div>`;
  if (list.length) {
    h += `<p class="note">These accounts are marked as unfollowed or no longer followed in your list. Untick anyone you don't want back. Private accounts get a follow request.</p>
      <label class="allsw"><input type="checkbox" role="switch" id="ref-all" ${sel.length === list.length ? 'checked' : ''}> Select all (${list.length})</label><div>`;
    for (const r of list.slice(0, 1000)) {
      const id = r.account_id, name = r.display_name || (r.username ? '@' + r.username : 'Account ' + id);
      const why = norm(r.status) === 'unfollowed' ? 'unfollowed with Bulk Unfollow' : 'no longer followed';
      h += `<label class="q ref"><input type="checkbox" data-ref="${esc(id)}" ${refOff.has(id) ? '' : 'checked'}><span class="who"><b>${esc(name)}</b><span>${r.username && r.display_name ? '@' + esc(r.username) + ' · ' : ''}${esc(why)}</span></span></label>`;
    }
    h += `</div>`;
  } else h += `<div class="empty"><p><b>No one to follow again yet</b></p><p>Your list has no accounts marked as unfollowed or no longer followed.</p></div>`;
  h += `<div class="status warn"><span class="grow"><b>Missing someone?</b> Check all ${checkN} accounts to find who you no longer follow. About ${mins} min; nothing is unfollowed.</span><button class="btn secondary" id="b-checkall" ${checkN ? '' : 'disabled'}>Check all</button></div></div>`;
  h += `<div class="tray"><button class="btn primary block" id="b-refollow" ${sel.length ? '' : 'disabled'}>Follow ${sel.length} again</button>
    <button class="btn neutral block" data-view="pick">Back</button></div>`;
  return h;
}

function runResults() { return DONE.filter((d) => d.runId === Q.reportRunId); }
function reportStats() {
  const res = runResults();
  const enrichOnly = res.length > 0 && res.every((d) => d.mode === 'enrich');
  const unf = res.filter((d) => d.result === 'unfollowed'), was = res.filter((d) => d.result === 'was not followed');
  const practice = res.filter((d) => d.dry && d.ok), failed = res.filter((d) => !d.ok);
  const byCat = {}; for (const d of unf) byCat[d.cat] = (byCat[d.cat] || 0) + 1;
  const followOnly = res.length > 0 && res.every((d) => d.mode === 'follow');
  const back = res.filter((d) => d.mode === 'follow' && d.ok);
  const requested = back.filter((d) => /requested/.test(d.result));
  return { res, enrichOnly, unf, was, practice, failed, byCat, followOnly, back, requested };
}
function reportView() {
  const s = reportStats(), secs = Math.max(0, Math.round(((Q.finishedAt || Date.now()) - (Q.startedAt || Date.now())) / 1000));
  const took = secs >= 60 ? `${Math.floor(secs / 60)} min ${secs % 60} s` : `${secs} s`;
  const saved = (ui.savedReports || []).find((x) => x.runId === Q.reportRunId);
  let h = `<div class="pb" data-body="report"><p><b>${s.enrichOnly ? 'Look-up finished.' : s.followOnly ? 'Re-follow finished.' : 'All done.'}</b> Here's what happened.</p>`;
  if (s.followOnly) h += `<div class="stats"><div class="stat"><b>${s.back.length - s.requested.length}</b><span>following again</span></div>${s.requested.length ? `<div class="stat"><b>${s.requested.length}</b><span>requested (private)</span></div>` : ''}<div class="stat"><b>${s.failed.length}</b><span>could not follow</span></div></div>`;
  else if (s.enrichOnly) h += `<div class="stats"><div class="stat"><b>${s.res.length - s.failed.length}</b><span>profiles updated</span></div><div class="stat"><b>${s.res.filter((d) => d.result === 'no longer followed').length}</b><span>you no longer follow</span></div><div class="stat"><b>${s.failed.length}</b><span>could not open</span></div></div>`;
  else h += `<div class="stats"><div class="stat"><b>${s.unf.length}</b><span>unfollowed</span></div><div class="stat"><b>${s.was.length}</b><span>already not following</span></div>
      ${s.practice.length ? `<div class="stat"><b>${s.practice.length}</b><span>practice only</span></div>` : ''}<div class="stat"><b>${s.failed.length}</b><span>could not open</span></div></div>
      <div class="bycat" aria-label="Unfollowed by category">${Object.entries(s.byCat).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div><span>${esc(k)}</span><b>${n}</b></div>`).join('')}<div><span>Time taken</span><b>${took}</b></div></div>`;
  if (handle) h += `<div class="saved">${SVG.check}<span>Saved to ${esc(handle.name)}</span></div>`;
  h += saved ? `<div class="saved">${SVG.check}<span>Report saved: ${esc(saved.dir)} / ${esc(saved.file)}</span></div>
      <p class="note">One row per account with its result. Reports always go to this folder.</p>`
    : `<p class="note">Save a report file with one row per account. The first time, choose a folder; later reports are saved there automatically.</p>`;
  h += `<details class="lists"><summary>Every account (${s.res.length})</summary>${s.res.slice(0, 500).map((d) => { const r = byId[d.id] || {};
    return `<div class="q"><span class="who"><b>${esc(r.display_name || (d.u ? '@' + d.u : d.id))}</b><span>${esc(d.cat || '')}</span></span><span class="${d.ok ? 'res-ok' : 'res-bad'}">${d.ok ? SVG.check : '⚠'} ${esc(d.result)}</span></div>`; }).join('')}</details></div>`;
  h += `<div class="tray">${saved ? '' : `<button class="btn secondary block" id="b-savereport">${SVG.save} Save report</button>`}
    ${saved || s.failed.length ? `<div class="row2">${saved ? `<button class="btn secondary" id="b-reportdir">Change report folder</button>` : ''}${s.failed.length ? `<button class="btn neutral" id="b-retry">Retry ${s.failed.length} failed</button>` : ''}</div>` : ''}
    ${s.unf.length ? `<button class="btn neutral block" id="b-undorun">${SVG.undo} Undo: follow these ${s.unf.length} again</button>` : ''}
    <button class="btn primary block" id="b-done">${s.enrichOnly || s.followOnly ? 'Pick categories' : 'Pick more categories'}</button></div>`;
  return h;
}
function reportCSV() {
  const s = reportStats();
  const cols = ['account_id', 'username', 'display_name', 'category', 'result', 'ok', 'practice', 'time'];
  const e = (v) => { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [cols.join(','), ...s.res.map((d) => { const r = byId[d.id] || {};
    return [d.id, d.u || r.username, r.display_name, d.cat, d.result, d.ok ? 'yes' : 'no', d.dry ? 'yes' : 'no', new Date(d.at).toISOString()].map(e).join(','); })].join('\n') + '\n';
}
async function saveReport(pickFolder) {
  try {
    let dir = pickFolder ? null : await idbGet('reportDir');
    if (dir && !(await perm(dir))) { if ((await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') dir = null; }
    if (!dir) { dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'bulk-unfollow-reports' }); await idbPut('reportDir', dir); }
    await writeReport(dir);
  } catch (e) { if (e.name !== 'AbortError') toast('Could not save the report: ' + e.message); }
}
async function writeReport(dir) {
  const d = new Date(Q.finishedAt || Date.now()), pad = (n) => String(n).padStart(2, '0');
  const file = `unfollow-report-${PL().reportTag}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.csv`;
  const fh = await dir.getFileHandle(file, { create: true }); const w = await fh.createWritable(); await w.write(reportCSV()); await w.close();
  ui.savedReports = [...(ui.savedReports || []).filter((x) => x.runId !== Q.reportRunId), { runId: Q.reportRunId, dir: dir.name, file }].slice(-50); saveUi();
  // accounts that failed stay followed: undo their "queued" mark
  const fix = {}; for (const r of runResults()) if (!r.ok && byId[r.id] && norm(byId[r.id].status) === 'queued') fix[r.id] = { status: 'following' };
  if (Object.keys(fix).length && handle) await updateCSV(fix);
  render(); toast(`Report saved: ${file}`);
}
let autoSaving = false;
async function autoSaveReport() {                     // after the first time, save silently if Chrome still allows it
  if (autoSaving || !Q.reportRunId || (ui.savedReports || []).some((x) => x.runId === Q.reportRunId) || !runResults().length) return;
  autoSaving = true;
  try { const dir = await idbGet('reportDir'); if (dir && (await perm(dir))) await writeReport(dir); } catch (e) { console.error(e); } finally { autoSaving = false; }
}

// ---------- events ----------
function wire() {
  const on = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };
  const all = (sel, fn) => document.querySelectorAll(sel).forEach((e) => (e.onclick = (ev) => fn(e, ev)));
  // header and tabs
  all('[data-open]', (b, ev) => { ev.stopPropagation(); openMenu = openMenu === b.dataset.open ? null : b.dataset.open; render();
    if (openMenu) { const m = $('b-' + openMenu).nextElementSibling; (m.querySelector('[aria-checked="true"]') || m.querySelector('.opt:not(:disabled)')).focus(); } });
  all('[data-plat]', (b) => { if (ui.platform === b.dataset.plat) { openMenu = null; render(); return; } ui.platform = b.dataset.plat; openMenu = null; importing = null; history = []; search = ''; editing = null; saveUi(); load(); });
  on('b-size', () => { ui.size = { 16: '18', 18: '20', 20: '16' }[ui.size]; saveUi(); applyPrefs(); render(); });
  on('b-theme', () => { ui.theme = { auto: 'light', light: 'dark', dark: 'auto' }[ui.theme]; saveUi(); applyPrefs(); render(); });
  document.querySelectorAll('.menu').forEach((m) => (m.onkeydown = (e) => {
    const opts = [...m.querySelectorAll('.opt:not(:disabled)')], i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); opts[(i + 1) % opts.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); opts[(i - 1 + opts.length) % opts.length].focus(); }
    if (e.key === 'Escape') { const k = openMenu; openMenu = null; render(); $('b-' + k).focus(); }
  }));
  all('[data-view]', (b) => { ui.view = b.dataset.view; openMenu = null; saveUi(); render(); });
  // before you start
  const lok = $('legal-ok'); if (lok) lok.onchange = () => { $('b-legal').disabled = !lok.checked; };
  on('b-legal', () => { if (!$('legal-ok').checked) return; ui.legalAck = LEGAL_VERSION; ui.legalAckAt = new Date().toISOString(); saveUi(); render(); });
  // start / import
  on('b-zip', () => startImport('zip')); on('b-folder', () => startImport('folder')); on('b-opencsv', openCsv);
  on('b-reconnect', async () => { try { await handle.requestPermission({ mode: 'readwrite' }); } catch {} load(); });
  on('b-savenew', saveNew); on('b-merge', mergeInto); on('b-cancelimport', () => { importing = null; render(); });
  // pick
  all('[data-cat]', (b) => { const k = b.dataset.cat, p = PS().picks; setPicks(p.includes(k) ? p.filter((x) => x !== k) : [...p, k]); });
  document.querySelectorAll('[data-group]').forEach((s) => (s.onchange = () => {
    const g = s.dataset.group, cats = TAXONOMY.find(([n]) => n === g)[2], p = PS().picks.filter((x) => x !== 'G:' + g);
    setPicks(s.checked ? [...p.filter((x) => !cats.includes(x)), 'G:' + g] : p);
  }));
  on('b-undo', () => { const prev = history.pop(); if (prev) { PS().picks = prev; saveUi(); render(); } });
  on('b-toreview', () => { ui.view = 'review'; search = ''; lastScroll.review = 0; saveUi(); render(); });
  on('b-enrich', async () => { const qs = queued(); const ids = rows.filter((r) => !r.enriched_at && !gone(r) && norm(r.action) !== 'withheld' && !qs.has(r.account_id));
    const res = await send({ type: 'enqueue', items: ids.map((r) => ({ id: r.account_id, u: r.username, cat: 'look up', mode: 'enrich', platform: ui.platform })) });
    toast(res && res.paused ? `Added ${ids.length} look-ups. Your queue is paused with ${res.waiting} accounts already waiting; open Queue to check them before pressing Resume.` : `Looking up ${ids.length} profiles. Nothing is unfollowed. See the Queue tab.`); });
  on('b-savelist', () => { naming = 'new'; render(); setTimeout(() => $('nm') && $('nm').focus(), 0); });
  on('b-namecancel', () => { naming = null; render(); });
  all('[data-nameok]', (b) => { const v = ($('nm').value || '').trim(); if (!v) { $('nm').focus(); return; }
    const ps = PS();
    if (b.dataset.nameok === 'new') { ps.lists.unshift({ id: Date.now().toString(36), name: v, items: [...ps.picks] }); toast(`Saved "${v}"`); }
    else { const l = ps.lists.find((x) => x.id === b.dataset.nameok); if (l) l.name = v; toast('Renamed'); }
    naming = null; saveUi(); render(); });
  const nm = $('nm'); if (nm) nm.onkeydown = (e) => { if (e.key === 'Enter') document.querySelector('[data-nameok]').click(); if (e.key === 'Escape') { naming = null; render(); } };
  all('[data-lapply]', (b) => { const l = PS().lists.find((x) => x.id === b.dataset.lapply); editing = null; setPicks([...l.items]); toast(`Applied "${l.name}"`); });
  all('[data-ledit]', (b) => { const l = PS().lists.find((x) => x.id === b.dataset.ledit); editing = l.id; setPicks([...l.items]); });
  on('b-editsave', () => { const l = PS().lists.find((x) => x.id === editing); if (l) { l.items = [...PS().picks]; toast(`Saved changes to "${l.name}"`); } editing = null; saveUi(); render(); });
  on('b-editcancel', () => { editing = null; render(); });
  all('[data-lren]', (b) => { naming = b.dataset.lren; render(); setTimeout(() => $('nm') && $('nm').focus(), 0); });
  all('[data-ldel]', (b) => { confirmDel = b.dataset.ldel; render(); });
  all('[data-lkeep]', () => { confirmDel = null; render(); });
  all('[data-ldel2]', (b) => { const ps = PS(), i = ps.lists.findIndex((x) => x.id === b.dataset.ldel2), l = ps.lists[i];
    ps.lists.splice(i, 1); confirmDel = null; if (editing === l.id) editing = null; saveUi(); render();
    toast(`Deleted "${l.name}"`, () => { PS().lists.splice(i, 0, l); saveUi(); render(); }); });
  // review
  const q = $('q'); if (q) q.oninput = () => { search = q.value; render(); };
  all('[data-rcat]', (b) => { PS().reviewCat = b.dataset.rcat; openMenu = null; lastScroll.review = 0; saveUi(); render(); });
  all('[data-sort]', (b) => { ui.sort = b.dataset.sort; openMenu = null; saveUi(); render(); });
  all('[data-keep]', (b) => { const ps = PS(), id = b.dataset.keep; ps.kept = ps.kept.includes(id) ? ps.kept.filter((x) => x !== id) : [...ps.kept, id]; saveUi(); render(); });
  const dry = $('dry'); if (dry) dry.onchange = () => { ui.dry = dry.checked; saveUi(); render(); };
  on('b-queue', queueShown);
  const body = document.querySelector('[data-body]'), rh = document.querySelector('[data-rh]');
  if (body && rh) {
    let last = body.scrollTop;
    body.onscroll = () => { if (openMenu) return; const y = body.scrollTop; if (y > last + 4 && y > 80) rh.classList.add('hidden'); else if (y < last - 4 || y < 40) rh.classList.remove('hidden'); last = y; };
    rh.addEventListener('focusin', () => rh.classList.remove('hidden'));
  }
  // queue
  on('b-pause', () => send({ type: 'pause', save: false }));
  on('b-savestop', async () => { await send({ type: 'pause', save: true });
    const ch = {}; for (const x of Q.items) if (!x.dry && x.mode === 'unfollow') ch[x.id] = { status: 'queued' };
    if (Object.keys(ch).length) await updateCSV(ch); toast('Queue saved. Resume whenever you like.'); });
  on('b-resume', () => send({ type: 'resume' }));
  on('b-showtab', () => send({ type: 'focusWorker' }));
  on('b-discard', () => { confirmDiscard = true; render(); });
  on('b-discardno', () => { confirmDiscard = false; render(); });
  on('b-discard2', async () => { confirmDiscard = false; const r = await send({ type: 'clear' });
    const ch = {}; for (const id of (r && r.dropped) || []) if (byId[id] && norm(byId[id].status) === 'queued') ch[id] = { status: 'following' };
    if (Object.keys(ch).length) await updateCSV(ch); toast('Queue discarded'); });
  all('[data-qrm]', async (b) => { const id = b.dataset.qrm; await send({ type: 'remove', ids: [id] });
    if (byId[id] && norm(byId[id].status) === 'queued') await updateCSV({ [id]: { status: 'following' } }); });
  on('b-restore', () => { const qs = queued(); const list = rows.filter((r) => norm(r.status) === 'queued' && !qs.has(r.account_id));
    send({ type: 'enqueue', items: list.map((r) => ({ id: r.account_id, u: r.username, cat: r.classification || CAT[r.account_id].cat, mode: 'unfollow', platform: ui.platform })) }); });
  on('b-savereport', () => saveReport(false));
  on('b-reportdir', () => saveReport(true));
  on('b-retry', () => { const f = reportStats().failed; send({ type: 'enqueue', items: f.map((d) => ({ id: d.id, u: d.u, cat: d.cat, mode: d.mode, dry: d.dry, platform: d.platform || 'x' })) }); });
  // always kept: protection switch (saved in the list file, so it follows the list)
  document.querySelectorAll('[data-protect]').forEach((c) => (c.onchange = async () => {
    const r = byId[c.dataset.protect]; if (!r) return;
    const ch = norm(r.action) === 'follow' ? { action: c.checked ? 'follow' : '' } : { protect: c.checked ? '' : 'no' };
    try { await updateCSV({ [r.account_id]: ch }); } catch (e) { toast('Could not save to your list: ' + e.message); }
    const name = r.username ? '@' + r.username : r.display_name;
    toast(c.checked ? `${name} is protected again` : `${name} is back in ${CAT[r.account_id].cat}`); render(); }));
  // re-follow
  document.querySelectorAll('[data-ref]').forEach((c) => (c.onchange = () => { const id = c.dataset.ref; if (c.checked) refOff.delete(id); else refOff.add(id); render(); }));
  const ra = $('ref-all'); if (ra) ra.onchange = () => { refOff = ra.checked ? new Set() : new Set(lostRows().map((r) => r.account_id)); render(); };
  on('b-refollow', async () => { const qs = queued(), list = lostRows().filter((r) => !qs.has(r.account_id) && !refOff.has(r.account_id));
    if (!list.length) return;
    const res = await send({ type: 'enqueue', items: list.map((r) => followJob(r.account_id, r.username, r.classification)) });
    refOff = new Set(); ui.view = 'queue'; saveUi(); render();
    toast(res && res.paused ? `${plural(list.length, 'account', 'accounts')} added. The queue is paused with ${res.waiting} waiting; press Resume to start.` : `Following ${plural(list.length, 'account', 'accounts')} again. See the Queue tab.`); });
  on('b-checkall', async () => { const list = checkRows(queued());
    const res = await send({ type: 'enqueue', items: list.map((r) => ({ id: r.account_id, u: r.username, cat: 'look up', mode: 'enrich', platform: ui.platform })) });
    toast(res && res.paused ? `Added ${list.length} checks. The queue is paused with ${res.waiting} waiting; open Queue to check them before pressing Resume.` : `Checking ${list.length} profiles. Nothing is unfollowed. Anyone you no longer follow will show up here.`); });
  on('b-undorun', async () => { const u = reportStats().unf.filter((d) => !d.dry);
    if (!u.length) return;
    const res = await send({ type: 'enqueue', items: u.map((d) => ({ ...followJob(d.id, d.u, d.cat), platform: d.platform || 'x' })) });
    await send({ type: 'dismissReport' });
    toast(res && res.paused ? `${plural(u.length, 'account', 'accounts')} added. The queue is paused; press Resume to start.` : `Following ${plural(u.length, 'account', 'accounts')} again.`); });
  on('b-done', async () => { await send({ type: 'dismissReport' }); ui.view = 'pick'; saveUi(); render(); });
}
document.addEventListener('click', (e) => { if (openMenu && !e.target.closest('.dd')) { openMenu = null; render(); } });

load();
