// Bulk Unfollow v3 - service worker. Owns the queue and the single worker tab.
// All queue changes go through here (one serialized handler), so the side panel and the worker tab never
// overwrite each other. Storage (chrome.storage.local):
//   xbuQ       {items:[{id,u,cat,mode,dry}], running, idle, total, n, fails, msg, pausedBy,
//               runId, startedAt, finishedAt, reportRunId}
//   xbuResults {id: {change, seq}}  CSV changes waiting for the side panel to write them
//   xbuDone    [{id,u,cat,mode,dry,result,ok,at,runId}]  last 5000 results, newest last
// chrome.storage.session: xbuWorker = tab id of the worker tab.
const ORIGIN = 'https://x.com';
const MAX_FAILS = 5;
// Each job carries its platform; X jobs are keyed by numeric id, Instagram jobs by username.
const jobUrl = (job) => job.platform === 'ig' ? `https://www.instagram.com/${encodeURIComponent(job.id)}/` : `${ORIGIN}/i/user/${job.id}`;
const PNAME = (job) => (job && job.platform === 'ig' ? 'Instagram' : 'X');
const EMPTY_Q = { items: [], running: false, idle: true, total: 0, n: 0, fails: 0, msg: '', pausedBy: '', runId: 0, startedAt: 0, finishedAt: 0, reportRunId: 0 };

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

const get = async (k, d) => (await chrome.storage.local.get(k))[k] ?? d;
const getQ = async () => ({ ...EMPTY_Q, ...(await get('xbuQ', {})) });
const setQ = (q) => chrome.storage.local.set({ xbuQ: q });

let chain = Promise.resolve();
const serial = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

async function workerTab() {
  const { xbuWorker } = await chrome.storage.session.get('xbuWorker');
  if (xbuWorker == null) return null;
  try { return await chrome.tabs.get(xbuWorker); } catch { return null; }
}
// Start (or wake) the worker tab on the first queued profile. Only called when the worker is idle or
// missing, so it never interrupts a profile that is being processed.
async function kick(q) {
  if (!q.running || !q.items.length) return;
  const url = jobUrl(q.items[0]);
  const t = await workerTab();
  if (t) await chrome.tabs.update(t.id, { url });
  else {
    const nt = await chrome.tabs.create({ url, active: false, pinned: true });
    await chrome.storage.session.set({ xbuWorker: nt.id });
  }
  q.idle = false;
}
const pause = (q, msg, by) => { q.running = false; q.idle = true; q.msg = msg; q.pausedBy = by; };

// Chrome was closed while a queue was running: keep the queue, wait for the user to press Resume.
chrome.runtime.onStartup.addListener(() => serial(async () => {
  const q = await getQ();
  if (q.running && q.items.length) { pause(q, 'Paused because Chrome was closed. Your queue is saved.', 'chrome'); await setQ(q); }
}));
chrome.tabs.onRemoved.addListener((tabId) => serial(async () => {
  const t = await chrome.storage.session.get('xbuWorker');
  if (t.xbuWorker !== tabId) return;
  await chrome.storage.session.remove('xbuWorker');
  const q = await getQ();
  if (q.running && q.items.length) pause(q, 'Paused because the worker tab was closed. Your queue is saved.', 'tab');
  q.idle = true; await setQ(q);
}));

const handlers = {
  async enqueue({ items }) {
    const q = await getQ();
    // Never let new jobs silently restart a paused queue: accounts already waiting there (often unfollows)
    // would run first. New jobs join the queue and wait for an explicit Resume.
    const pausedWithWaiting = !q.running && q.items.length > 0;
    if (!q.items.length) Object.assign(q, { total: 0, n: 0, runId: Date.now(), startedAt: Date.now(), finishedAt: 0, reportRunId: 0 });
    const have = new Set(q.items.map((x) => `${x.platform || 'x'}:${x.id}`));
    const add = items.filter((x) => !have.has(`${x.platform || 'x'}:${x.id}`));
    q.items.push(...add); q.total += add.length;
    if (pausedWithWaiting) { await setQ(q); return { added: add.length, paused: true, waiting: q.items.length - add.length }; }
    Object.assign(q, { running: true, fails: 0, msg: '', pausedBy: '' });
    const t = await workerTab();
    if (q.idle || !t) await kick(q);
    await setQ(q);
    return { added: add.length };
  },
  async remove({ ids }) {
    const q = await getQ();
    const drop = new Set(ids);
    const busy = !q.idle && q.items[0] && drop.has(q.items[0].id);        // being processed: let it finish
    const before = q.items.length;
    q.items = q.items.filter((x, i) => !drop.has(x.id) || (i === 0 && busy));
    q.total -= before - q.items.length;
    await setQ(q);
  },
  async clear() {                                    // discard every waiting account
    const q = await getQ();
    const dropped = (q.idle ? q.items : q.items.slice(1)).map((x) => x.id);
    q.items = q.idle ? [] : q.items.slice(0, 1); q.total = q.n + q.items.length;
    if (!q.items.length) { q.running = false; q.msg = ''; q.pausedBy = ''; }
    await setQ(q);
    return { dropped };
  },
  async pause({ save }) { const q = await getQ(); pause(q, save ? 'Saved. Resume whenever you like.' : 'Paused', save ? 'user-save' : 'user'); await setQ(q); },
  async resume() {
    const q = await getQ(); Object.assign(q, { running: true, fails: 0, msg: '', pausedBy: '' });
    const t = await workerTab();
    if (q.idle || !t) await kick(q);
    await setQ(q);
  },
  async dismissReport() { const q = await getQ(); q.reportRunId = 0; await setQ(q); },
  async focusWorker() { const t = await workerTab(); if (t) await chrome.tabs.update(t.id, { active: true }); return { ok: !!t }; },
  // From a content script: is this tab the worker, and what is the next job?
  async next(_, sender) {
    const t = await workerTab();
    if (!t || !sender.tab || sender.tab.id !== t.id) return { role: 'none' };
    const q = await getQ();
    if (!q.running || !q.items.length) { q.idle = true; await setQ(q); return { role: 'worker', job: null, msg: q.msg }; }
    q.idle = false; await setQ(q);
    return { role: 'worker', job: q.items[0], n: q.n, total: q.total };
  },
  // From the worker: a job finished. failed = the page did not load (counts toward the auto-pause).
  async done({ id, change, result, ok, failed, limited }, sender) {
    const t = await workerTab();
    if (!t || !sender.tab || sender.tab.id !== t.id) return {};
    const q = await getQ();
    const job = q.items[0];
    if (!job || job.id !== id) return {};
    q.items.shift(); q.n++;
    if (change && Object.keys(change).length) {
      const r = await get('xbuResults', {});
      r[id] = { change: { ...(r[id]?.change || {}), ...change }, seq: Date.now(), platform: job.platform || 'x' };
      await chrome.storage.local.set({ xbuResults: r });
    }
    const d = await get('xbuDone', []);
    d.push({ id, u: change?.username || job.u || '', cat: job.cat || '', mode: job.mode, dry: !!job.dry, platform: job.platform || 'x', result, ok: !!ok, at: Date.now(), runId: q.runId });
    await chrome.storage.local.set({ xbuDone: d.slice(-5000) });
    q.fails = failed ? q.fails + 1 : 0;
    if (limited && /not logged in/i.test(result || '')) pause(q, `You are not logged in to ${PNAME(job)} in this browser. Log in, then press Resume. Your queue is saved.`, 'login');
    else if (limited) pause(q, `${PNAME(job)} showed "Try again later", so it is limiting this activity for a while. Your queue is saved.`, 'limits');
    else if (q.fails >= MAX_FAILS) pause(q, `${MAX_FAILS} profiles in a row did not load, so ${PNAME(job)} is probably limiting this activity for a while. Your queue is saved.`, 'limits');
    if (!q.items.length) { q.running = false; q.idle = true; q.finishedAt = Date.now(); q.reportRunId = q.runId; }
    await setQ(q);
    return {};
  },
  // From the side panel: these results are now in the CSV.
  async ack({ entries }) {
    const r = await get('xbuResults', {});
    for (const [id, seq] of entries) if (r[id] && r[id].seq === seq) delete r[id];
    await chrome.storage.local.set({ xbuResults: r });
  },
};

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const h = handlers[msg && msg.type];
  if (!h) return false;
  serial(() => h(msg, sender)).then((r) => reply(r || {}), (e) => reply({ error: String(e) }));
  return true;
});
