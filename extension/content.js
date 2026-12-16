// Bulk Unfollow v2 - content script. Runs on every x.com tab but does nothing unless the
// service worker says this tab is THE worker tab (fixes: every open tab started its own run).
// The worker takes one job at a time from the queue in background.js, opens that profile,
// enriches or unfollows it, reports the result, then moves to the next.
(() => {
  if (window.__xBulk) return;
  window.__xBulk = true;
  const ORIGIN = location.origin;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (sel, root = document) => root.querySelector(sel);
  const send = (msg) => new Promise((res) => { try { chrome.runtime.sendMessage(msg, (r) => res(chrome.runtime.lastError ? null : r)); } catch { res(null); } });

  // ---------- profile scraping (X "xds" layout, Dec 2026: no data-testid; old testids kept as fallback) ----------
  const profileUrl = (id) => `${ORIGIN}/i/user/${id}`;
  const label = (b) => ((b.innerText || '').trim() || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ');
  // Profile header = the h1's nearest ancestor that also holds the "/following" count link.
  function header() {
    const main = $('main'); const h1 = main && main.querySelector('h1');
    if (!h1) return null;
    let c = h1;
    while (c && c !== main && !c.querySelector('a[href$="/following"]')) c = c.parentElement;
    return c && c !== main ? c : null;
  }
  // Buttons of the profile header area only: inside <main>, before the Posts/Replies tab list.
  // Excludes the timeline and the "Who to follow" sidebar, whatever the button order is.
  function headerButtons() {
    const main = $('main'); if (!main) return [];
    const tab = main.querySelector('[role="tablist"]');
    return [...main.querySelectorAll('button, [role="button"]')]
      .filter((b) => !tab || (b.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING));
  }
  function pageState() {
    const txt = ($('main') || document.body).innerText || '';
    if (/Account suspended/i.test(txt)) return 'suspended';
    if (/withheld/i.test(txt) && !header()) return 'withheld';       // e.g. "withheld in India in response to a legal demand"
    if (/This account doesn.t exist/i.test(txt)) return 'not_found';
    if (header() || $('[data-testid="UserName"]')) return 'active';
    if (/Something went wrong|Try reloading|Rate limit/i.test(txt)) return 'error';
    return null;
  }
  async function waitProfile(ms = 15000) {
    for (let t = 0; t < ms; t += 500) {
      const s = pageState();
      if (s && s !== 'error') { await sleep(500); return pageState() || s; }
      if (s === 'error' && t > 5000) return 'error';
      await sleep(500);
    }
    return 'not_loaded';
  }
  // The banner URL carries the numeric user id: /profile_banners/<id>/... Used to make sure the
  // redirect from /i/user/<id> landed on the right account (no banner -> cannot check -> allowed).
  function idMismatch(id) {
    const img = $('main a[href$="/header_photo"] img');
    const m = img && img.src.match(/profile_banners\/(\d+)\//);
    return m && m[1] !== id ? m[1] : null;
  }
  const num = (s) => {
    s = (s || '').replace(/,/g, '').trim();
    const m = s.match(/^([\d.]+)\s*([KMB])?$/i);
    return m ? String(Math.round(parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '').toLowerCase()] || 1))) : s;
  };
  function scrape(id) {
    const hd = header() || document;
    const h1 = $('main h1');
    const nameBox = h1 ? h1.parentElement.parentElement : null;      // h1 + badges + @handle
    const av = $('main a[href$="/photo"] img');
    let handle = (av && /^@/.test(av.alt) ? av.alt.slice(1) : '') ||
      ([...(nameBox || hd).querySelectorAll('span')].map((s) => s.innerText.trim()).find((t) => /^@\w+$/.test(t)) || '').slice(1);
    if (!handle && !location.pathname.startsWith('/i/')) handle = location.pathname.split('/')[1] || '';
    const count = (sel) => { const a = hd.querySelector(sel); return a ? num((a.querySelector('span') || a).innerText.split('\n')[0]) : ''; };
    const item = (re) => { const ic = [...hd.querySelectorAll('svg[data-icon]')].find((s) => re.test(s.dataset.icon)); return ic ? (ic.parentElement.innerText || '').trim() : ''; };
    const wsIcon = [...hd.querySelectorAll('svg[data-icon]')].find((s) => /link|url/.test(s.dataset.icon));
    const wsA = wsIcon && wsIcon.parentElement.querySelector('a');
    // bio: header children that are not the name block, the icon rows, or the counts
    const bio = header() ? [...header().children].filter((c) => !c.querySelector('h1') && !c.querySelector('svg[data-icon]') &&
      !c.querySelector('a[href$="/following"]') && !c.querySelector('a[href$="/photo"]')).map((c) => c.innerText.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ') : '';
    const scope = nameBox || hd;
    return {
      username: handle, display_name: h1 ? h1.innerText.trim() : '', profile_url: handle ? `https://x.com/${handle}` : profileUrl(id),
      bio,
      followers_count: count('a[href$="/verified_followers"]') || count('a[href$="/followers"]'),
      following_count: count('a[href$="/following"]'),
      verified: scope.querySelector('[aria-label*="erified"]') ? 'yes' : 'no',
      protected: scope.querySelector('[aria-label*="rotected"], use[href*="lock"], svg[data-icon*="lock"]') ? 'yes' : 'no',
      location: item(/location|pin/),
      website: wsA ? (wsA.title || wsA.innerText).trim() : '',
      joined: item(/calendar/).replace(/^Joined\s*/i, ''),
      avatar_url: av ? av.src : '',
    };
  }
  // This account's Follow/Following button in the profile header, wherever it sits
  // (beside Message, or beside Subscribe). Returns {b, following} or null.
  function followBtn(id) {
    let b = $(`[data-testid="${id}-unfollow"]`);
    if (b) return { b, following: true };
    b = $(`[data-testid="${id}-follow"]`);
    if (b) return { b, following: false };
    for (const x of headerButtons()) {
      const l = label(x);
      if (/^(Following|Unfollow)( @\w+)?$/i.test(l)) return { b: x, following: true };
      if (/^Follow( back)?( @\w+)?$/i.test(l)) return { b: x, following: false };
    }
    return null;
  }
  // After clicking "Following": the confirm control (dialog, alert dialog, or menu item "Unfollow ...").
  function confirmBtn(orig) {
    const legacy = $('[data-testid="confirmationSheetConfirm"]');
    if (legacy) return legacy;
    return [...document.querySelectorAll('[role="dialog"] *, [role="alertdialog"] *, [role="menu"] *, [data-slot*="dialog"] *, [data-slot*="menu"] *')]
      .filter((x) => x !== orig && (x.tagName === 'BUTTON' || /^(button|menuitem)$/.test(x.getAttribute('role') || '')))
      .find((x) => /^Unfollow\b/i.test(label(x))) || null;
  }
  function buttonDump() {
    return headerButtons().map((x) => label(x) || '?').filter(Boolean).slice(0, 10).join(' | ') || 'none';
  }

  // ---------- worker badge (only in the worker tab) ----------
  let badgeEl = null;
  function badge(text) {
    if (!badgeEl) {
      badgeEl = document.createElement('div');
      badgeEl.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;padding:8px 14px;' +
        'border-radius:20px;background:#0f1419;color:#e7e9ea;font:13px system-ui;border:1px solid #2f3336;box-shadow:0 4px 20px #0008;max-width:90vw';
      document.body.appendChild(badgeEl);
    }
    badgeEl.textContent = 'Bulk Unfollow worker tab · ' + text;
  }

  async function runJob(job) {
    const { id, mode, dry } = job;
    const state = await waitProfile();
    let result, ok = false, failed = false, change = null;
    const wrong = state === 'active' ? idMismatch(id) : null;
    if (wrong) result = `skipped: page shows account ${wrong}`;
    else if (state === 'active') {
      const p = scrape(id);
      if (mode === 'enrich') {
        change = { ...p, account_state: 'active', enriched_at: new Date().toISOString() };
        result = `enriched (${p.followers_count} followers)`; ok = true;
      } else {
        let f = null;
        for (let i = 0; i < 20 && !f; i++) { f = followBtn(id); if (!f) await sleep(500); }
        change = { username: p.username, display_name: p.display_name };
        if (!f) result = 'no follow button found. Saw: ' + buttonDump();
        else if (!f.following) { result = 'was not followed'; change.status = 'unfollowed'; ok = true; }
        else if (dry) { result = `dry run (would click "${label(f.b)}")`; ok = true; }
        else {
          f.b.click();
          let c = null;
          for (let i = 0; i < 10 && !c; i++) { await sleep(300); c = confirmBtn(f.b); }
          if (!c) result = 'no confirm dialog. Saw: ' + buttonDump();
          else {
            c.click();
            let after = null;
            for (let i = 0; i < 10; i++) { await sleep(300); after = followBtn(id); if (after && !after.following) break; }
            if (after && !after.following) { result = 'unfollowed'; change.status = 'unfollowed'; ok = true; }
            else result = 'unverified (button still says Following)';
          }
        }
      }
    } else if (state === 'suspended' || state === 'not_found' || state === 'withheld') {
      result = state; ok = true;
      change = { account_state: state, enriched_at: new Date().toISOString(), ...(state === 'withheld' ? { action: 'withheld' } : {}) };
    } else { result = state; failed = true; }                 // not_loaded / error
    return { id, change, result, ok, failed };
  }

  (async () => {
    let r = await send({ type: 'next' });
    if (!r || r.role !== 'worker') return;                    // a normal tab: leave it alone
    for (;;) {
      if (!r.job) { badge(r.msg ? r.msg : 'queue empty, waiting'); return; }
      const job = r.job;
      const here = location.pathname.startsWith('/i/user/' + job.id) || sessionStorage.getItem('xbu-at') === job.id;
      if (!here) { sessionStorage.setItem('xbu-at', job.id); location.href = profileUrl(job.id); return; }
      badge(`${job.mode === 'enrich' ? 'enriching' : job.dry ? 'dry run' : 'unfollowing'} ${job.u ? '@' + job.u : job.id} · ${r.n + 1}/${r.total}`);
      const res = await runJob(job);
      sessionStorage.removeItem('xbu-at');
      await send({ type: 'done', ...res });
      badge(`${res.result} · next in a moment`);
      await sleep(500 + Math.random() * 500);                 // 0.5-1 s between profiles
      r = await send({ type: 'next' });
      if (!r || r.role !== 'worker') return;
      if (r.job) { sessionStorage.setItem('xbu-at', r.job.id); location.href = profileUrl(r.job.id); return; }
    }
  })();
})();
