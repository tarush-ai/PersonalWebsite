const BC_PUBLIC = true;
// ---- js/core.js
// Between Checkpoints · core: helpers, data loading, contents, views, skim mode,
// and the scroll-linked step controller. Figure values are fetched on demand
// from data/ (a versioned catalog plus small assets); nothing is fitted.
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const root = document.documentElement;
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MINUS = '\u2212';
const sg = (v, d) => { const s = Math.abs(v).toFixed(d); return Number(s) === 0 ? (0).toFixed(d) : (v < 0 ? MINUS : '+') + s; };
const cm = (n) => Number(n).toLocaleString('en-US');
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const SVGT = new Set(['svg', 'g', 'line', 'rect', 'circle', 'path', 'text', 'polyline', 'polygon', 'defs', 'marker', 'pattern', 'tspan', 'title', 'clipPath', 'ellipse']);
function h(tag, a = {}, ...kids) {
  const el = SVGT.has(tag) ? document.createElementNS(NS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (v == null || v === false) continue;
    if (k === 'text') el.textContent = v; else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(9).forEach((c) => c != null && c !== false && el.append(c));
  return el;
}
const svgEl = (w, hh, label) => {
  const s = h('svg', { viewBox: `0 0 ${w} ${hh}`, width: w, height: hh, role: 'img', 'aria-label': label, style: `max-width:${w}px;margin:0 auto` });
  // a label that runs past the edge widens the view box, so nothing is clipped on narrow screens
  requestAnimationFrame(() => { if (!s.isConnected) return; try { const b = s.getBBox(), x0 = Math.min(0, Math.floor(b.x - 2)), x1 = Math.max(w, Math.ceil(b.x + b.width + 2)); if (x0 < 0 || x1 > w) s.setAttribute('viewBox', `${x0} 0 ${x1 - x0} ${hh}`); } catch (_) {} });
  s.append(h('defs', {}, h('pattern', { id: 'hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('rect', { width: 6, height: 6, fill: 'var(--wash)' }), h('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'var(--ink-4)', 'stroke-width': 1 }))));
  return s;
};
function onWidth(el, fn) { let w = 0; new ResizeObserver(() => { const n = Math.round(el.clientWidth); if (n && n !== w) { w = n; fn(n); } }).observe(el); }
function seg(label, opts, val, pick) {
  const g = h('span', { class: 'grp', role: 'group', 'aria-label': label }, label ? h('span', { class: 'lab', text: label }) : null);
  const s = h('span', { class: 'seg' });
  const bs = opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === val), text: t, onclick: () => { set(v); pick(v); } }));
  const set = (v) => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === v)));
  s.append(...bs); g.append(s); g.set = set; return g;
}
const head = (k, t, s, tag) => h('div', { class: 'inst-h' }, h('span', {}, h('span', { class: 'inst-k', text: k }), t ? h('span', { class: 'inst-t', text: t }) : null), h('span', {}, s ? h('span', { class: 'inst-s', text: s }) : null, tag ? h('span', { class: 'tag', style: 'margin-left:10px', text: tag }) : null));
const legend = (items) => h('div', { class: 'legend' }, items.map(([c, t, dot]) => h('span', {}, h('i', { class: dot ? 'dot' : '', style: `background:var(--${c})` }), t)));
const readout = (keys) => { const cells = keys.map((k) => { const x = h('span', { class: 'x' }); return { el: h('div', {}, h('span', { class: 'k', text: k }), x), x }; }); return { el: h('div', { class: 'readout', style: `--n:${keys.length}` }, cells.map((c) => c.el)), set: (i, txt, cls = '') => { cells[i].x.textContent = txt; cells[i].x.className = `x ${cls}`; } }; };
const signCls = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
const FIG = {};                       // figure builders by mount id
const mountOf = (id) => document.querySelector(`.mount[data-fig="${id}"]`);

// ---------- data: catalog plus assets, cached; obsolete requests cancelled ----------
const DATA = (() => {
  const cache = new Map(); let catalog = null;
  const get = (asset, signal) => {
    if (!cache.has(asset)) cache.set(asset, fetch(`data/${asset}`, { signal }).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); }).catch((e) => { cache.delete(asset); throw e; }));
    return cache.get(asset);
  };
  return {
    catalog: () => catalog || (catalog = fetch('data/catalog.json').then((r) => r.json())),
    series: async (id, signal) => { const c = await DATA.catalog(); const s = c.series.find((x) => x.id === id); if (!s) throw new Error(`no series ${id}`); return { meta: s, data: await get(s.asset, signal) }; },
  };
})();
function failed(el, e) { el.replaceChildren(h('p', { class: 'note', text: `The data for this figure could not be loaded (${e.message}). The table in the text carries the same values.` })); }

// ---------- theme ----------
document.querySelector('.theme')?.addEventListener('click', () => {
  const dark = root.getAttribute('data-theme') ? root.getAttribute('data-theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const next = dark ? 'light' : 'dark'; root.setAttribute('data-theme', next); try { localStorage.setItem('theme', next); } catch (_) {}
});

// ---------- source view tabs ----------
document.querySelectorAll('.sourced').forEach((f) => f.querySelectorAll('.view-b').forEach((b) => b.addEventListener('click', () => {
  f.classList.toggle('show-source', b.dataset.view === 'source');
  f.querySelectorAll('.view-b').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
})));

// ---------- TL;DR box ----------
(() => { const t = document.getElementById('tldr'); if (!t) return; const kids = []; for (let e = t.nextElementSibling; e && !e.matches('hr, h1, h2, .part-rule'); e = e.nextElementSibling) kids.push(e); if (!kids.some((e) => e.tagName === 'UL')) return; const box = h('div', { class: 'tldr' }); t.before(box); box.append(t, ...kids); const ul = kids.find((e) => e.tagName === 'UL'); kids.filter((e) => e.tagName === 'P').forEach((p) => p.classList.add(kids.indexOf(p) < kids.indexOf(ul) ? 'tldr-lead' : 'tldr-q')); })();

// (contents, reading modes and the short route live in nav.js)

// ---------- scroll-driven figures ----------
// The figure pins in the viewport while its own scroll track passes; each slice of
// the track is one step. A small play button runs the same steps without scrolling.
// progress(p) receives the continuous position (0–1) for figures that scrub.
const TRACKS = [];
function steps(el, labels, apply, _unused, opts = {}) {
  const n = labels.length;
  let cur = -1, follow = !REDUCE, timer = 0;
  const dots = h('span', { class: 'sdots', role: 'tablist', 'aria-label': 'Steps' });
  const bs = labels.map((t, i) => h('button', { type: 'button', role: 'tab', 'aria-label': `Step ${i + 1}: ${t}`, onclick: () => { stopPlay(); follow = false; go(i); } }));
  dots.append(...bs);
  const cap = h('span', { class: 'scap', 'aria-live': 'polite' });
  const play = h('button', { class: 'splay', type: 'button', 'aria-label': 'Play the steps', html: ICON.play });
  const go = (i, quiet) => { if (i === cur) return; cur = i; bs.forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.classList.toggle('done', k < i); }); cap.textContent = `${i + 1} / ${n} · ${labels[i]}`; if (!quiet || true) apply(i); };
  const stopPlay = () => { clearInterval(timer); timer = 0; play.innerHTML = ICON.play; play.setAttribute('aria-label', 'Play the steps'); };
  play.onclick = () => { if (timer) return stopPlay(); follow = false; let i = cur >= n - 1 ? -1 : cur; play.innerHTML = ICON.pause; play.setAttribute('aria-label', 'Pause'); timer = setInterval(() => { i++; if (i >= n) { stopPlay(); return; } go(i); }, opts.ms || 1400); };
  dots.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { follow = false; const k = Math.max(0, Math.min(n - 1, cur + (e.key === 'ArrowRight' ? 1 : -1))); go(k); bs[k].focus(); e.preventDefault(); } });
  const ui = h('div', { class: 'sbar' }, play, dots, cap);
  // the track
  const fig = el;                                   // pin the instrument; captions follow it
  const track = h('div', { class: 'track' });
  queueMicrotask(() => {
    fig.before(track); track.append(fig); fig.classList.add('pinned');
    const pre = () => (opts.prelude && !REDUCE ? opts.prelude.vh * innerHeight : 0);
    const sz = () => { const fh = fig.offsetHeight, vh = innerHeight, skim = root.classList.contains('skim'), pin = !REDUCE && !skim && fh < vh - 50; if (skim) { follow = false; go(opts.skimStep ?? n - 1); } track.classList.toggle('on', pin); track.style.height = pin ? `${fh + pre() + n * Math.max(160, vh * (opts.per || 0.42))}px` : ''; fig.style.top = pin ? `${opts.prelude ? 56 : Math.max(60, (vh - fh) / 2)}px` : ''; };
    new ResizeObserver(sz).observe(fig); addEventListener('resize', sz); addEventListener('bc-mode', () => { sz(); if (!root.classList.contains('skim')) follow = !REDUCE; }); sz();
    TRACKS.push(() => {
      const r = track.getBoundingClientRect(); let p;
      if (track.classList.contains('on')) { const span = r.height - fig.offsetHeight, top = parseFloat(fig.style.top) || 60; p = Math.max(0, Math.min(1, (top - r.top) / Math.max(1, span))); }
      else { const vh = innerHeight; p = Math.max(0, Math.min(1, (vh * 0.8 - r.top) / Math.max(1, vh * 0.6 + r.height * 0.4))); }
      if (root.classList.contains('skim')) return;
      if (p > 0 && p < 1 && !timer) follow = true;     // scrolling inside the track rejoins
      if (!follow) return;
      if (opts.prelude && !REDUCE && track.classList.contains('on')) {
        const span = r.height - fig.offsetHeight, f = Math.min(0.95, pre() / Math.max(1, span));
        opts.prelude.draw(Math.min(1, p / f));
        p = Math.max(0, (p - f) / (1 - f));
      }
      if (opts.progress) opts.progress(p);
      go(Math.min(n - 1, Math.floor(p * n * 0.999)));
    });
  });
  if (REDUCE) setTimeout(() => go(n - 1), 0); else setTimeout(() => go(0), 0);
  // scroll to the first data step (end of any prelude)
  const toData = () => { const r = track.getBoundingClientRect(); const top = scrollY + r.top - (parseFloat(fig.style.top) || 56); scrollTo({ top: top + pre() + 2, behavior: REDUCE ? 'auto' : 'smooth' }); };
  return { el: ui, go, toData, track };
}
addEventListener('scroll', () => requestAnimationFrame(() => TRACKS.forEach((f) => f())), { passive: true });

// ---------- the player (play/pause, range, typed step) ----------
const ICON = { play: '<svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z"/></svg>', pause: '<svg viewBox="0 0 10 10"><path d="M1.5 1h2.5v8H1.5zM6 1h2.5v8H6z"/></svg>' };
function scrubber({ min, max, value, label, fmt = cm, onChange, ms = 220, step = 1, typed = true }) {
  const btn = h('button', { class: 'play', type: 'button', 'aria-label': 'Play', html: ICON.play });
  const num = h('input', { type: 'number', min, max, step, value, 'aria-label': `${label}, type a value` });
  const rng = h('input', { type: 'range', min, max, step, value, 'aria-label': label });
  const out = h('span', { text: fmt(value) });
  let t = 0, on = false;
  const set = (v, src) => { v = Math.max(min, Math.min(max, Math.round(v / step) * step)); rng.value = v; num.value = v; out.textContent = fmt(v); rng.setAttribute('aria-valuetext', fmt(v)); onChange(v, src); };
  const stop = () => { on = false; clearTimeout(t); btn.innerHTML = ICON.play; btn.setAttribute('aria-label', 'Play'); };
  const loop = () => { if (!on) return; const v = +rng.value + step; if (v > max) { stop(); return; } set(v, 'play'); t = setTimeout(loop, ms); };
  btn.onclick = () => { if (on) return stop(); if (+rng.value >= max) set(min, 'play'); on = true; btn.innerHTML = ICON.pause; btn.setAttribute('aria-label', 'Pause'); t = setTimeout(loop, ms); };
  rng.oninput = () => { stop(); set(+rng.value, 'user'); };
  num.onchange = () => { stop(); set(+num.value, 'user'); };
  return { el: h('div', { class: 'scrub', style: typed ? '' : 'grid-template-columns:auto minmax(0,1fr) auto' }, btn, typed ? num : null, rng, out), set, stop, get v() { return +rng.value; } };
}

// build every figure once its mount comes near the viewport
function boot() {
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); run(e.target); } }), { rootMargin: '600px 0px' }) : null;
  const run = (m) => { const f = FIG[m.dataset.fig]; if (!f || m.dataset.built) return; m.dataset.built = '1'; Promise.resolve().then(() => f(m)).catch((e) => { console.error(m.dataset.fig, e); failed(m, e); }); };
  window.BOOT = { run };
  document.querySelectorAll('.mount[data-fig]').forEach((m) => (io && !['registry', 'hero'].includes(m.dataset.fig) ? io.observe(m) : run(m)));
  if (location.hash) { const t = document.querySelector(location.hash); if (t) setTimeout(() => t.scrollIntoView(), 60); }
}

// ---------- the database: one read-only SQLite file, queried in a worker ----------
// Small answers come back as rows; the page caches every distinct query.
const DB = (() => {
  let w = null, n = 0; const wait = new Map(), cache = new Map();
  const start = () => { if (w) return; w = new Worker('static/dbworker.js'); w.onmessage = ({ data }) => { const p = wait.get(data.id); wait.delete(data.id); if (!p) return; data.error ? p.reject(new Error(data.error)) : p.resolve(data.rows.map((r) => Object.fromEntries(data.cols.map((c, i) => [c, r[i]])))); }; };
  return {
    warm() { start(); return DB.q('SELECT 1 AS ok'); },
    q(sql, params = []) { const key = sql + '|' + JSON.stringify(params); if (cache.has(key)) { const p = cache.get(key); cache.delete(key); cache.set(key, p); return p; } if (cache.size > 400) cache.delete(cache.keys().next().value); start(); const id = ++n; const p = new Promise((resolve, reject) => { wait.set(id, { resolve, reject }); w.postMessage({ id, url: '../data/bc.sqlite', sql, params }); }); cache.set(key, p); p.catch(() => cache.delete(key)); return p; },
  };
})();
// warm the database while the reader is still in the opening
if ('requestIdleCallback' in window) requestIdleCallback(() => DB.warm(), { timeout: 2500 }); else setTimeout(() => DB.warm(), 1500);

// ---- js/nav.js
// ---------- navigation: the contents model, the margin index, the compact bar and its sheet ----------
// Position in the article comes from in-flow headings in document order. Explorer and
// Registry are shortcuts, never sections. The skim route is a reading mode over the same page.
const NAV = (() => {
  const TOC = JSON.parse(document.getElementById('toc-data')?.textContent || '[]');
  const PARTS = []; TOC.forEach((x) => { if (x.part) PARTS.push({ ...x, kids: [] }); else PARTS[PARTS.length - 1]?.kids.push(x); });
  const SHORTCUTS = [{ id: 'explorer', t: 'Explorer' }, { id: 'registry', t: 'Developmental registry' }, { id: 'code-and-reproducibility', t: 'Code and reproducibility' }];
  const STOPS = [
    [1, 'What happened between the saves?'], [2, 'Did the copying search transfer, or the address?'], [3, 'When could one neuron reverse a layer’s orientation?'],
    [4, 'How quickly can we measure upstream gradients?'], [5, 'Can we reconstruct an explanation?']];
  const art = document.getElementById('article');
  const heads = () => [...art.querySelectorAll('h1.part-h, h2.sec-h[id^="s-"], h2.sec-h[data-toc]')];
  const partOf = (id) => PARTS.find((p) => p.id === id || p.kids.some((k) => k.id === id));
  let mode = 'full';
  const isSkim = () => mode === 'skim';

  // ---- reading mode, keeping the reader's place ----
  const anchorEl = () => { const els = [...art.querySelectorAll(':scope > *, .track > *')].filter((e) => e.offsetParent && e.getBoundingClientRect().bottom > 70); return els[0] || null; };
  function setMode(m, opts = {}) {
    const keep = opts.keep === undefined ? anchorEl() : opts.keep, off = keep ? keep.getBoundingClientRect().top : 0;
    mode = m; root.classList.toggle('skim', m === 'skim'); try { localStorage.setItem('bc-mode2', m); } catch (_) {}
    modeSeg.set(m); cta.update(); dispatchEvent(new Event('bc-mode'));
    if (keep && keep.offsetParent) { const r = keep.getBoundingClientRect(); scrollBy(0, r.top - off); }
    up(true);
  }
  // reveal: any target hidden by skim opens the full article around it
  function reveal(el) { if (!el) return; if (isSkim() && !el.offsetParent) setMode('full', { keep: null }); }

  // ---- the skim stops ----
  const stopEls = (k) => [...art.querySelectorAll(`[data-skim="${k}"]`)];
  STOPS.forEach(([k, q], i) => {
    const els = stopEls(k); if (!els.length) return;
    const first = els[0].closest('.track') || els[0], last = els[els.length - 1].closest('.track') || els[els.length - 1];
    const top = h('div', { class: 'skim-ui skim-q', 'data-ui': '', id: `skim-${k}` }, h('span', { class: 'skim-n', text: String(k) }), h('span', { class: 'skim-t', text: q }));
    if (k === 1) { const hero = els.find((e) => e.dataset?.fig === 'hero'); const put = () => { const live = hero?.querySelector('.op:not(.cine-still)'); if (live) { live.before(top); return true; } return false; };
      if (!put()) { first.before(top); if (hero) { const mo = new MutationObserver(() => { if (put()) mo.disconnect(); }); mo.observe(hero, { childList: true, subtree: true }); } } }
    else first.before(top);
    const ctx = h('button', { class: 'btn', type: 'button', text: 'Read in context', onclick: () => { resumeAt = i + 1; setMode('full', { keep: els[0] }); els[0].scrollIntoView({ block: 'start', behavior: 'auto' }); scrollBy(0, -80); pill.hidden = false; } });
    const nxt = i < STOPS.length - 1 ? h('button', { class: 'btn primary', type: 'button', text: 'Continue skim ↓', onclick: () => document.getElementById(`skim-${STOPS[i + 1][0]}`)?.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }) }) : null;
    (last).after(h('div', { class: 'skim-ui skim-act', 'data-ui': '' }, ctx, nxt));
    if (k === 5) { const p22 = els.find((e) => e.tagName === 'P' && /^The compact/.test(e.textContent)); p22?.before(h('p', { class: 'skim-ui skim-sub', 'data-ui': '', text: 'A separate test · neuronal attribution, §22' })); }
  });
  const thr = art.querySelector('.mount[data-fig="throughput"]');
  const endCard = h('div', { class: 'skim-ui skim-end', 'data-ui': '' }, h('p', { class: 'skim-t', text: 'End of the short route' }),
    h('div', { class: 'skim-act' }, h('button', { class: 'btn primary', type: 'button', text: 'The throughput comparison · §24', onclick: () => { setMode('full', { keep: null }); (thr || document.getElementById('s-24')).scrollIntoView({ block: 'start' }); scrollBy(0, -80); } }),
      h('button', { class: 'btn', type: 'button', text: 'Discussion', onclick: () => { setMode('full', { keep: null }); document.getElementById('part-viii')?.scrollIntoView(); } }),
      h('button', { class: 'btn', type: 'button', text: 'Read the full article', onclick: () => { setMode('full', { keep: null }); scrollTo(0, 0); } })));
  (stopEls(5).pop()?.nextElementSibling || art.lastElementChild).after(endCard);
  let resumeAt = 0;
  const pill = h('button', { class: 'resume', type: 'button', hidden: true, 'data-ui': '', onclick: () => { pill.hidden = true; setMode('skim', { keep: null }); const s = STOPS[Math.min(resumeAt, STOPS.length - 1)]; document.getElementById(resumeAt >= STOPS.length ? '' : `skim-${s[0]}`)?.scrollIntoView({ block: 'start' }) || endCard.scrollIntoView(); } });
  pill.textContent = 'Resume the short route →'; document.body.append(pill);

  // ---- the top bar: contents, place, progress, mode ----
  const bar = document.querySelector('.topbar');
  const where = h('button', { class: 'tb-where', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': 'Contents' }, h('span', { class: 'tb-c', text: 'Contents' }), h('span', { class: 'tb-at' }));
  const prog = h('i', { class: 'tb-prog' });
  const modeSeg = seg('', [['skim', 'Skim'], ['full', 'Full article']], 'full', (m) => setMode(m)); modeSeg.classList.add('mode'); modeSeg.setAttribute('aria-label', 'Reading mode');
  bar.querySelector(".home")?.after(where);
  bar.querySelector('.theme')?.before(modeSeg); bar.append(prog);

  // ---- the sheet ----
  const sheet = h('dialog', { class: 'sheet', 'aria-label': 'Contents' });
  document.body.append(sheet);
  let openPart = null;
  function fillSheet() {
    const cur = state.part, list = h('ol', { class: 'sh-parts' });
    if (isSkim()) {
      STOPS.forEach(([k, q]) => list.append(h('li', {}, h('a', { href: `#skim-${k}`, class: state.stop === k ? 'on' : '', onclick: () => sheet.close() }, h('span', { text: String(k) }), q))));
      list.append(h('li', { class: 'sh-full' }, h('button', { type: 'button', class: 'btn', text: 'Switch to the full article', onclick: () => { sheet.close(); setMode('full'); } })));
    } else PARTS.forEach((p) => {
      const exp = (openPart || cur) === p.id, li = h('li', { class: `sh-p${cur === p.id ? ' cur' : ''}` });
      const hd = h('div', { class: 'sh-ph' }, h('a', { href: `#${p.id}`, onclick: () => sheet.close() }, h('span', { text: p.n }), p.t));
      if (p.kids.length) hd.append(h('button', { type: 'button', class: 'sh-tog', 'aria-expanded': String(exp), 'aria-label': `${exp ? 'Hide' : 'Show'} the sections of part ${p.n}`, text: exp ? '−' : '+', onclick: () => { openPart = exp ? '__none' : p.id; fillSheet(); sheet.querySelector(`[data-p="${p.id}"] .sh-tog`)?.focus(); } }));
      li.dataset.p = p.id; li.append(hd);
      if (exp && p.kids.length) li.append(h('ol', { class: 'sh-kids' }, p.kids.map((k) => h('li', {}, h('a', { href: `#${k.id}`, class: state.sec === k.id ? 'on' : '', onclick: () => sheet.close() }, h('span', { text: k.n }), k.t)))));
      list.append(li);
    });
    const sc = h('ul', { class: 'sh-short' }, SHORTCUTS.filter((x) => !x.hidden).map((x) => h('li', {}, h('a', { href: `#${x.id}`, onclick: (e) => { e.preventDefault(); sheet.close(); go(x.id); } }, x.t))));
    sheet.replaceChildren(h('div', { class: 'sh-h' }, h('b', { text: isSkim() ? 'The short route' : 'Contents' }), h('button', { type: 'button', class: 'sh-x', 'aria-label': 'Close contents', text: '×', onclick: () => sheet.close() })), list, h('p', { class: 'sh-lab', text: 'Shortcuts' }), sc);
  }
  where.onclick = () => { openPart = null; fillSheet(); sheet.showModal(); (sheet.querySelector('a.on') || sheet.querySelector('.cur a') || sheet.querySelector('a'))?.focus(); };
  sheet.addEventListener('close', () => where.focus());
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

  // ---- the margin index (wide screens) ----
  const ix = h('nav', { class: 'ix', 'aria-label': 'Contents', 'data-ui': '' });
  document.body.append(ix);
  let folded = false; try { folded = localStorage.getItem('bc-ix') === 'folded'; } catch (_) {}
  const userOpen = new Set(); const userShut = new Set();
  function fillIx() {
    ix.classList.toggle('folded', folded);
    const tog = h('button', { type: 'button', class: 'ix-tog', 'aria-expanded': String(!folded), text: folded ? 'Contents' : 'Hide', onclick: () => { folded = !folded; try { localStorage.setItem('bc-ix', folded ? 'folded' : 'open'); } catch (_) {} fillIx(); } });
    if (folded) { ix.replaceChildren(tog, h('ol', { class: 'ix-marks' }, (isSkim() ? STOPS.map(([k, q]) => ({ id: `skim-${k}`, n: k, t: q })) : PARTS).map((p) => h('li', {}, h('a', { href: `#${p.id}`, class: (state.part === p.id || `skim-${state.stop}` === p.id) ? 'on' : '', 'aria-label': `${p.n} ${p.t}` }))))); return; }
    const list = h('ol', { class: 'ix-l' });
    if (isSkim()) STOPS.forEach(([k, q]) => list.append(h('li', { class: 'ix-k' }, h('a', { href: `#skim-${k}`, class: state.stop === k ? 'on' : '' }, h('span', { text: String(k) }), q))));
    else PARTS.forEach((p) => {
      const open = p.kids.length && !userShut.has(p.id) && (state.part === p.id || userOpen.has(p.id));
      const li = h('li', { class: `ix-p${state.part === p.id ? ' cur' : ''}` }, h('div', { class: 'ix-ph' }, h('a', { href: `#${p.id}` }, h('span', { text: p.n }), p.t),
        p.kids.length ? h('button', { type: 'button', class: 'ix-tg', 'aria-expanded': String(!!open), 'aria-label': `${open ? 'Fold' : 'Unfold'} part ${p.n}`, text: open ? '−' : '+', onclick: () => { if (open) { userShut.add(p.id); userOpen.delete(p.id); } else { userOpen.add(p.id); userShut.delete(p.id); } fillIx(); } }) : null));
      if (open) li.append(h('ol', { class: 'ix-kids' }, p.kids.map((k) => h('li', {}, h('a', { href: `#${k.id}`, class: state.sec === k.id ? 'on' : '' }, h('span', { text: k.n }), k.t)))));
      list.append(li);
    });
    ix.replaceChildren(h('div', { class: 'ix-h' }, h('span', { text: isSkim() ? 'Short route' : 'Contents' }), tog), h('div', { class: 'ix-bar' }, h('i')), list,
      h('ul', { class: 'ix-short' }, SHORTCUTS.filter((x) => !x.hidden).map((x) => h('li', {}, h('a', { href: `#${x.id}`, onclick: (e) => { e.preventDefault(); go(x.id); } }, x.t)))));
    ix.querySelector('a.on')?.scrollIntoView({ block: 'nearest' });
  }

  // ---- position ----
  const state = { part: null, sec: null, stop: null, p: 0 };
  let busy = false, sig = '';
  function up(force) {
    busy = false;
    let part = null, sec = null, stop = null;
    if (isSkim()) { STOPS.forEach(([k]) => { const e = document.getElementById(`skim-${k}`); if (e && e.getBoundingClientRect().top < innerHeight * 0.35) stop = k; }); }
    else for (const e of heads()) { if (e.getBoundingClientRect().top >= innerHeight * 0.3) break; if (e.matches('h1')) { part = e.id; sec = null; } else sec = e.id; }
    const r = art.getBoundingClientRect(), p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    prog.style.setProperty('--p', p.toFixed(4)); ix.querySelector('.ix-bar i')?.style.setProperty('--p', p.toFixed(4));
    root.classList.toggle('scrolled', scrollY > 40);
    const s2 = `${mode}|${part}|${sec}|${stop}`;
    if (!force && s2 === sig) return; sig = s2; Object.assign(state, { part, sec, stop });
    const P = PARTS.find((x) => x.id === part), S = P?.kids.find((k) => k.id === sec);
    where.querySelector('.tb-at').textContent = isSkim() ? (stop ? `Short route · ${stop} of 5` : 'Short route') : P ? `${P.n} · ${S ? `§${S.n} ${S.t}` : P.t}` : '';
    fillIx();
  }
  addEventListener('scroll', () => { if (!busy) { busy = true; requestAnimationFrame(() => up()); } }, { passive: true });
  addEventListener('resize', () => up(true));
  new ResizeObserver(() => up(true)).observe(art);

  // ---- shortcuts: mount the target first, unfold it in skim ----
  // figures above build lazily and change height; keep the target in place while they settle
  function settle(el, n = 0) { setTimeout(() => { const t = el.getBoundingClientRect().top; if (Math.abs(t - 64) > 6 && n < 6) { el.scrollIntoView({ block: 'start' }); settle(el, n + 1); } }, n ? 350 : 900); }
  function go(id) {
    const el = document.getElementById(id); if (!el) return;
    reveal(el);
    if (el.matches('.mount[data-fig]') && !el.dataset.built) window.BOOT?.run(el);
    requestAnimationFrame(() => { el.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }); settle(el); });
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'); if (!a || a.closest('.sheet') && a.onclick) return;
    const id = decodeURIComponent(a.getAttribute('href').slice(1)); const el = id && document.getElementById(id); if (!el) return;
    if (isSkim() && !el.offsetParent && !id.startsWith('skim-')) { setMode('full', { keep: null }); }
    if (el.matches('.mount[data-fig]') && !el.dataset.built) window.BOOT?.run(el);
  });

  // ---- the prominent ways in, under the TL;DR ----
  const cta = h('div', { class: 'cta', 'data-ui': '' });
  const goB = h('button', { type: 'button', class: 'cta-b' }), sub = h('span', { class: 'cta-s' });
  cta.append(h('div', { class: 'cta-m' }, goB, sub));
  cta.update = () => { goB.innerHTML = isSkim() ? '<span>Read the full article</span><i>→</i>' : '<span>Skim the short route</span><i>→</i>'; sub.textContent = isSkim() ? 'All 25 sections, every paragraph' : 'Five questions, each with its measurement and qualification'; };
  goB.onclick = () => { if (isSkim()) setMode('full'); else { setMode('skim', { keep: null }); document.getElementById('skim-1')?.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }); } };
  document.querySelector('.tldr')?.after(cta);
  const TAKE = [[['fig-recovery', '§12']], [['fig-survivor', '§12']], [['fig-film', '§18'], ['fig-levelchange', '§13']], [['transfer', '§13']], [['fig-margincredit', '§21']], [['does-a-gradient-predict-how-a-neurons-contribution-will-change', '§20']], [['fig-throughput', '§24'], ['gram', '§20']]];
  const tl = document.querySelector('.tldr ul') || [...art.querySelectorAll('h3#tldr ~ ul')][0];
  if (tl && tl.children.length === TAKE.length) [...tl.children].forEach((li, i) => {
    const ok = TAKE[i].filter(([id]) => document.getElementById(id));
    if (ok.length) li.append(h('span', { class: 'tk-go', 'data-ui': '' }, ...ok.map(([id, s2], k) => h('a', { href: `#${id}`, onclick: (e) => { e.preventDefault(); go(id); history.replaceState(history.state, '', `#${id}`); }, text: `${k ? '' : '→ '}${id.startsWith('fig-') || id === 'transfer' || id === 'gram' ? 'figure' : 'table'} · ${s2}` }))));
  });

  let saved = 'full'; try { saved = localStorage.getItem('bc-mode2') || 'full'; } catch (_) {}
  const deep = (location.hash && location.hash !== '#article') || /[?&]x[pnb]=/.test(location.search);
  setMode(deep ? 'full' : saved, { keep: null });
  addEventListener('hashchange', () => { const t = location.hash && document.getElementById(location.hash.slice(1)); if (t) reveal(t); });
  // a deep link to a neuron lands in the explorer, even without its hash
  if (/[?&]x[np]=/.test(location.search) && !location.hash) setTimeout(() => go('explorer'), 0);
  return { setMode, reveal, go, settle, get mode() { return mode; } };
})();

// ---------- one explorer, reachable from anywhere ----------
// Actions queue until the explorer is ready; the origin (scroll offset, element, focus)
// is kept so the reader can return to exactly where they left the article.
const BCQ = (() => {
  const q = []; let origin = null;
  const ex = () => document.getElementById('explorer');
  function open(addr, t, opts = {}) {
    const from = opts.from || document.activeElement;
    const ref = from?.closest?.('.track') || from?.closest?.('.mount, figure, p') || from;
    origin = { y: scrollY, el: from, ref, top: ref?.getBoundingClientRect?.().top ?? null, label: opts.back || 'Back to the article' };
    if (opts.measure) { LENS.st.measure = opts.measure; LENS.st.keepM = true; }
    const el = ex(); NAV.reveal(el); if (el && !el.dataset.built) window.BOOT?.run(el);
    if (window.BCX) window.BCX.open(addr, t, opts); else q.push([addr, t, opts]);
    requestAnimationFrame(() => { el?.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }); if (el) NAV.settle(el); });
  }
  function back() {
    if (!origin) return;
    const { el, ref, top, y } = origin;
    if (ref?.isConnected && top != null) scrollTo({ top: scrollY + ref.getBoundingClientRect().top - top, behavior: 'auto' }); else scrollTo(0, y);
    el?.focus?.({ preventScroll: true });
  }
  return { open, back, drain: () => { while (q.length) window.BCX.open(...q.shift()); }, show: () => NAV.go('explorer'), get origin() { return origin; } };
})();

// ---- js/repro.js
// ---------- code and reproducibility: repository links, the opening figure as released, copy controls ----------
// Every URL comes from #code-data, written by the build after checking each path against the release.
const CODE = (() => { try { return JSON.parse(document.getElementById('code-data')?.textContent || '{}'); } catch (_) { return {}; } })();
const GH_MARK = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';
const srcLine = (links) => h('p', { class: 'src-l', 'data-ui': '' }, h('span', { class: 'src-k', text: 'Source' }), ...links.flatMap(([t, u], i) => [i ? h('span', { class: 'src-d', text: '·', 'aria-hidden': 'true' }) : null, h('a', { href: u, text: t })]).filter(Boolean));

(() => {
  if (!CODE.repo) return;
  // a quiet way back to the code from anywhere: the top bar
  const bar = document.querySelector('.topbar');
  bar?.querySelector('.theme')?.before(h('a', { class: 'tb-code', href: CODE.repo, 'aria-label': 'Code on GitHub', title: 'Code on GitHub', html: `${GH_MARK}<span>Code</span>` }));
  // small source links under the figures the README maps to code
  document.querySelectorAll('.mount[data-fig]').forEach((m) => { const l = CODE.links?.[m.dataset.fig]; if (l && m.dataset.fig !== 'repro') m.after(srcLine(l)); });
  // copy controls for the commands
  document.querySelectorAll('.repro .cmd').forEach((box) => {
    const pre = box.querySelector('pre'), said = h('span', { class: 'sr', 'aria-live': 'polite' });
    const btn = h('button', { class: 'copy', type: 'button', 'aria-label': 'Copy the commands', text: 'Copy' });
    btn.onclick = async () => {
      const txt = pre.innerText.replace(/\n+$/, '') + '\n';
      let ok = false;
      try { await navigator.clipboard.writeText(txt); ok = true; } catch (_) {
        const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        try { ok = document.execCommand('copy'); } catch (__) { ok = false; }
      }
      btn.textContent = ok ? 'Copied' : 'Select and copy'; said.textContent = ok ? 'Commands copied' : 'Copy unavailable; the commands are selected';
      clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = 'Copy'; said.textContent = ''; }, 1800);
    };
    box.append(btn, said);
  });
})();

// Reproducing the opening experiment, in the reader's browser: the released 20,160-byte panel
// (21 updates × 240 positions, FP32), checked against its SHA-256, then ranked exactly as
// scripts/between_checkpoints.py does. It ranks recorded values; it does not rerun the model.
const PANEL_SHA = '7706c08c53734729b1ec5fcc32680ad92bf455dd0a9b4201980e68d20538d6cd';
FIG.repro = async (m) => {
  const plot = h('div', { class: 'plot' }), status = h('p', { class: 'repro-status' }), table = h('div', { class: 'repro-tbl' });
  const slider = h('input', { type: 'range', min: 40, max: 60, step: 1, value: 46, class: 'repro-range', 'aria-label': 'Optimizer update' });
  const read = h('p', { class: 'repro-read', 'aria-live': 'polite' });
  m.append(h('div', { class: 'inst repro-fig' }, head('Computed here', 'Site 29 among 240 positions', 'B14U639 · updates 40–60'), plot,
    h('div', { class: 'repro-ctl' }, h('label', { class: 'repro-lab', text: 'Update' }), slider, read), table, status,
    h('div', { class: 'repro-foot' }, legend([['pos', 'positive'], ['neg', 'negative'], ['ink', 'site 29 in first place']]), CODE.links?.repro ? srcLine(CODE.links.repro) : null)));
  status.textContent = 'Reading the released file…';
  let raw;
  try { const r = await fetch('data/b14u639-panel.bin'); if (!r.ok) throw new Error(r.status); raw = await r.arrayBuffer(); }
  catch (e) { status.textContent = 'The released file could not be loaded here, so nothing is computed.'; return; }
  if (raw.byteLength !== 20160) { status.textContent = 'The file has the wrong length, so nothing is computed.'; return; }
  let checked = null;
  try { if (crypto?.subtle) { const d = new Uint8Array(await crypto.subtle.digest('SHA-256', raw)); checked = [...d].map((x) => x.toString(16).padStart(2, '0')).join('') === PANEL_SHA; } } catch (_) { checked = null; }
  if (checked === false) { status.textContent = 'The file failed its SHA-256 check, so nothing is computed.'; return; }
  const dv = new DataView(raw);
  // as in under17.py: rank = 1 + strictly larger absolute responses; ties share a rank; the first maximum wins
  const rows = Array.from({ length: 21 }, (_, k) => {
    const v = Array.from({ length: 240 }, (_, j) => dv.getFloat32((k * 240 + j) * 4, true)), a = v.map(Math.abs);
    let rank = 1, win = 0; for (let j = 0; j < 240; j++) { if (a[j] > a[29]) rank++; if (a[j] > a[win]) win = j; }
    return { t: 40 + k, v: v[29], rank, win, wv: v[win] };
  });
  rows.forEach((r, k) => { r.flip = k > 0 && rows[k - 1].v * r.v < 0; });
  status.textContent = `${checked ? 'SHA-256 verified · ' : 'SHA-256 not checked in this browser · '}5,040 values · ranked in this browser from the released file. This ranks recorded responses; it does not rerun the model.`;
  let sel = 46, W = 900;
  const N = 21;
  const draw = () => {
    const narrow = W < 600, L = narrow ? 34 : 150, R = 8, cw = (W - L - R) / N, X = (k) => L + k * cw + cw / 2;
    const A = { y: 14, h: narrow ? 80 : 92 }, Rk = { y: 0, h: narrow ? 78 : 92 }, C = { y: 0, h: 24 }; Rk.y = A.y + A.h + 24; C.y = Rk.y + Rk.h + 18;
    const Ht = C.y + C.h + 26, M = 0.09, Ya = (v) => A.y + A.h / 2 - (v / M) * (A.h / 2), Yr = (r) => Rk.y + (Math.log(r) / Math.log(240)) * Rk.h;
    const svg = svgEl(W, Ht, `Computed from the released panel: site 29 of B14U639 at updates 40 to 60. ${rows.map((r) => `update ${r.t}: ${sg(r.v, 5)}, rank ${r.rank}, first place site ${r.win}`).join('; ')}.`);
    const k0 = sel - 40;
    svg.append(h('rect', { x: X(k0) - cw / 2 + 1, y: A.y - 8, width: cw - 2, height: C.y + C.h - A.y + 14, rx: 5, fill: 'var(--amber-soft)', stroke: 'var(--amber)', 'stroke-width': 1 }));
    rows.forEach((r, k) => { if (r.flip) svg.append(h('line', { x1: X(k) - cw / 2, x2: X(k) - cw / 2, y1: A.y - 4, y2: A.y + A.h + 4, stroke: 'var(--ink-3)', 'stroke-dasharray': '2 3' })); });
    svg.append(h('line', { x1: L, x2: W - R, y1: Ya(0), y2: Ya(0), stroke: 'var(--hair)' }));
    [1, 10, 100, 240].forEach((t) => { svg.append(h('line', { x1: L, x2: W - R, y1: Yr(t), y2: Yr(t), stroke: 'var(--hair)', opacity: 0.6 }), h('text', { class: 't2', x: L - 8, y: Yr(t) + 4, 'text-anchor': 'end', text: t })); });
    svg.append(h('polyline', { points: rows.map((r, k) => `${X(k)},${Yr(r.rank)}`).join(' '), fill: 'none', stroke: 'var(--ink-3)', 'stroke-width': 1.2 }));
    rows.forEach((r, k) => {
      const bw = Math.min(cw * 0.5, 16), w = Math.min(cw - 4, 34), is29 = r.win === 29, on = k === k0;
      svg.append(h('rect', { x: X(k) - bw / 2, y: Math.min(Ya(0), Ya(r.v)), width: bw, height: Math.max(1.5, Math.abs(Ya(r.v) - Ya(0))), rx: 2, fill: r.v > 0 ? 'var(--pos)' : 'var(--neg)' }));
      svg.append(h('circle', { cx: X(k), cy: Yr(r.rank), r: on ? 5.5 : 3.8, fill: r.rank === 1 ? 'var(--ink)' : 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.5 }));
      svg.append(h('rect', { x: X(k) - w / 2, y: C.y, width: w, height: C.h, rx: 5, fill: is29 ? 'var(--ink)' : 'none', stroke: is29 ? 'var(--ink)' : 'var(--hair)' }));
      if (!narrow || is29 || on) svg.append(h('text', { x: X(k), y: C.y + 16, 'text-anchor': 'middle', style: `font-size:${narrow ? 8.5 : 11}px;font-variant-numeric:tabular-nums;fill:${is29 ? 'var(--paper)' : 'var(--ink-2)'}`, text: r.win }));
      const hit = h('rect', { x: X(k) - cw / 2, y: 0, width: cw, height: Ht, fill: 'transparent', style: 'cursor:pointer' }); hit.addEventListener('click', () => pick(r.t)); svg.append(hit);
    });
    if (!narrow) [['Activation', A.y + 10], ['Rank of 240', Rk.y + 4], ['In first place', C.y + 16]].forEach(([t, y]) => svg.append(h('text', { class: 't2', x: 0, y, text: t })));
    (narrow ? [...new Set([0, 20, sel - 40])] : [0, 6, 7, 10, 20]).forEach((k) => svg.append(h('text', { class: 't2', x: X(k), y: Ht - 6, 'text-anchor': 'middle', style: k === k0 ? 'font-weight:700;fill:var(--ink)' : '', text: rows[k].t })));
    plot.replaceChildren(svg);
    const r = rows[k0];
    read.textContent = `update ${r.t} · activation ${sg(r.v, 5)} · rank ${r.rank} of 240 · first place: site ${r.win}${r.win === 29 ? '' : ` (${sg(r.wv, 5)})`}${r.flip ? ' · sign changed from the previous update' : ''}`;
    const pickRows = [40, 46, 47, 60].includes(sel) ? [40, 46, 47, 60] : [40, 46, 47, sel, 60].sort((a, b) => a - b);
    table.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ['Update', 'Activation', 'Rank', 'Winner'].map((c) => h('th', { text: c })))),
      h('tbody', {}, pickRows.map((t) => { const x = rows[t - 40]; const tr = h('tr', { class: t === sel ? 'on' : '' }, h('td', { text: t }), h('td', { text: sg(x.v, 5) }), h('td', { text: x.rank }), h('td', { text: x.win })); tr.addEventListener('click', () => pick(t)); return tr; }))));
  };
  const pick = (t) => { sel = t; slider.value = t; draw(); };
  slider.addEventListener('input', () => pick(+slider.value));
  onWidth(m, (w) => { W = Math.min(w, 1100); draw(); });
};

// ---- js/figs-a.js
// ---------- §3 · identical endpoints, different histories (schematic) ----------
FIG.detector = (m) => {
  const H = { A: (t) => true, B: (t) => t <= 130 || t >= 171, C: (t) => t === 100 || t === 200 };
  const names = { A: 'History 1', B: 'History 2', C: 'History 3' };
  let every = 100;
  const plot = h('div', { class: 'plot' });
  const same = h('p', { class: 'note', 'aria-live': 'polite' });
  m.append(h('div', { class: 'inst' }, head('Illustration', 'One detector, three possible histories', 'constructed histories, not measurements'),
    steps(m, ['Observe every 100 updates', 'Every 50', 'Every 25', 'Every 10', 'Every update'], (i) => { every = [100, 50, 25, 10, 1][i]; draw(); }).el,
    plot, legend([['ink', 'qualifies'], ['hair', 'does not qualify'], ['pos', 'observation', true]]), same));
  let W = 900;
  function draw() {
    const L = 84, R = 14, rh = 46, Ht = 3 * rh + 34, X = (t) => L + ((t - 100) / 100) * (W - L - R);
    const svg = svgEl(W, Ht, `Three schematic histories between states 100 and 200, observed every ${every} updates.`);
    const obs = []; for (let t = 100; t <= 200; t += every) obs.push(t);
    const rec = {};
    Object.keys(H).forEach((k, i) => {
      const y = 10 + i * rh;
      svg.append(h('text', { class: 't2', x: 0, y: y + 16, text: names[k] }));
      svg.append(h('rect', { x: X(100), y, width: X(200) - X(100), height: 22, rx: 3, fill: 'var(--hair-2)' }));
      for (let t = 100; t <= 200; t++) { if (!H[k](t) || H[k](t - 1) && t > 100) continue; let e = t; while (e < 200 && H[k](e + 1)) e++; svg.append(h('rect', { x: X(t) - 3, y, width: Math.max(6, X(e) - X(t) + 6), height: 22, rx: 3, fill: 'var(--ink)', opacity: 0.85 })); }
      rec[k] = obs.map((t) => (H[k](t) ? 1 : 0)).join('');
      obs.forEach((t) => svg.append(h('circle', { cx: X(t), cy: y + 11, r: every >= 10 ? 5 : 2.6, fill: H[k](t) ? 'var(--pos)' : 'var(--paper)', stroke: 'var(--pos)', 'stroke-width': 1.5 })));
    });
    [100, 125, 150, 175, 200].forEach((t) => svg.append(h('text', { x: X(t), y: Ht - 4, 'text-anchor': 'middle', text: t })));
    plot.replaceChildren(svg);
    const groups = {}; Object.keys(rec).forEach((k) => (groups[rec[k]] = groups[rec[k]] || []).push(names[k]));
    const tie = Object.values(groups).filter((g) => g.length > 1);
    same.textContent = tie.length ? `Identical observed records: ${tie.map((g) => g.join(', ')).join('; ')}.` : 'Every history gives a different observed record.';
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// ---------- §4 · the cross-checkpoint readout matrix ----------
FIG.readout = (m) => {
  const tbl = m.previousElementSibling?.querySelector('table');
  let inst = 's', rep = 't';
  const cells = tbl ? [...tbl.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].slice(1)) : null;
  const plot = h('div', { class: 'plot dg' });
  const sI = { set() {} }, sR = { set() {} };
  const stp = steps(m, ['Instrument s · representation s', 'Instrument s · representation t', 'Instrument t · representation s', 'Instrument t · representation t'], (i) => { inst = i < 2 ? 's' : 't'; rep = i % 2 ? 't' : 's'; draw(); });
  m.append(h('div', { class: 'inst' }, head('Illustration', 'The readout matrix', 'rows: instrument state · columns: representation state'), stp.el, plot));
  let W = 900;
  function draw() {
    sI.set(inst); sR.set(rep);
    if (cells) cells.forEach((row, i) => row.forEach((td, j) => td.classList.toggle('hl', ['s', 't'][i] === inst && ['s', 't'][j] === rep)));
    const Ht = 190, X = (d) => (d === 's' ? W * 0.28 : W * 0.72);
    const svg = svgEl(W, Ht, `Instrument from ${inst}, representation from ${rep}.`);
    svg.append(h('line', { class: 'base', x1: 20, x2: W - 20, y1: 150, y2: 150 }));
    ['s', 't'].forEach((d) => { svg.append(h('line', { class: 'base', x1: X(d), x2: X(d), y1: 144, y2: 156 })); svg.append(h('text', { x: X(d), y: 174, 'text-anchor': 'middle', class: 't2', text: `θ${d === 's' ? 's' : 't'} · optimizer state ${d}` })); });
    svg.append(h('text', { x: W - 20, y: 142, 'text-anchor': 'end', text: 'training →' }));
    const node = (x, y, lab, sub, col) => h('g', {}, h('rect', { x: x - 70, y: y - 22, width: 140, height: 44, rx: 10, fill: 'var(--paper)', stroke: `var(--${col})`, 'stroke-width': 1.6 }), h('text', { x, y: y - 3, 'text-anchor': 'middle', class: 'bt', text: lab }), h('text', { x, y: y + 13, 'text-anchor': 'middle', text: sub }));
    const xr = X(rep), xi = X(inst);
    svg.append(h('path', { class: 'ln on', d: `M${xr},98 C${xr},72 ${xi},84 ${xi},62`, 'marker-end': 'url(#am)' }));
    svg.append(h('defs', {}, h('marker', { id: 'am', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, h('path', { d: 'M0,1L9,5L0,9z', fill: 'var(--ink)' }))));
    svg.append(node(xr, 118, `h(θ${rep})`, 'representation', 'rep'));
    svg.append(node(xi, 40, `f(φ${inst})`, 'instrument', 'read'));
    svg.append(h('line', { x1: xr, x2: xr, y1: 140, y2: 150, stroke: 'var(--rep)', 'stroke-width': 2 }), h('line', { x1: xi, x2: xi, y1: 62, y2: 150, stroke: 'var(--read)', 'stroke-dasharray': '2 4' }));
    svg.append(h('text', { x: (xr + xi) / 2 + (xr === xi ? 96 : 0), y: 80, 'text-anchor': 'middle', class: 't', html: `R<tspan baseline-shift="sub" font-size="10">${inst},${rep}</tspan>` }));
    plot.replaceChildren(svg);
  }
  onWidth(plot, (w) => { W = Math.min(w, 760); draw(); });
};

// ---------- §5 · a SwiGLU neuron, read, gate, write, add ----------
FIG.swiglu = (m) => {
  let p = 1.2, q = 0.9, st = 0;
  const silu = (x) => x / (1 + Math.exp(-x));
  const flow = h('div', { class: 'plot dg' }), plane = h('div', { class: 'plot' });
  const ro = readout(['gᵢᵀz', 'SiLU(gᵢᵀz)', 'uᵢᵀz', 'aᵢ(x)']);
  const stp = steps(m, ['Normalize', 'Two readers', 'Signed activation', 'Writer', 'Residual'], (i) => { st = i; drawFlow(); });
  m.append(h('div', { class: 'inst' }, head('Illustration', 'One SwiGLU neuron', 'an analytic sign plane; drag the point'), stp.el,
    h('div', { class: 'split', style: 'margin-top:16px;align-items:center' }, flow, h('div', {}, plane, ro.el)), legend([['pos', 'aᵢ > 0'], ['neg', 'aᵢ < 0']])));
  let W = 520, P = 320;
  function drawFlow() {
    const Ht = 300, svg = svgEl(W, Ht, 'x, RMSNorm, z, gate and up readers, signed activation, writer column, added to the residual.');
    const box = (x, y, w, t, sub, on) => h('g', {}, h('rect', { class: `bx${on ? ' on' : ''}`, x, y, width: w, height: 40, rx: 8, style: on ? 'fill:var(--hair-2)' : '' }), h('text', { class: 'bt', x: x + w / 2, y: y + (sub ? 17 : 25), 'text-anchor': 'middle', text: t }), sub ? h('text', { x: x + w / 2, y: y + 32, 'text-anchor': 'middle', style: 'font-size:10.5px', text: sub }) : null);
    const ln = (d, on) => h('path', { class: `ln${on ? ' on' : ''}`, d });
    const c = W / 2, a = st;
    svg.append(ln(`M${c},40 L${c},62`, a >= 0), ln(`M${c},102 C${c},118 ${c - 90},112 ${c - 90},130`, a >= 1), ln(`M${c},102 C${c},118 ${c + 90},112 ${c + 90},130`, a >= 1), ln(`M${c - 90},170 C${c - 90},188 ${c},182 ${c},196`, a >= 2), ln(`M${c + 90},170 C${c + 90},188 ${c},182 ${c},196`, a >= 2), ln(`M${c},236 L${c},250`, a >= 3));
    svg.append(box(c - 60, 0, 120, 'x', 'residual', a === 4), box(c - 70, 62, 140, 'z = RMSNorm(x)', '', a === 0), box(c - 160, 130, 140, 'SiLU(gᵢᵀz)', 'gate', a === 1), box(c + 20, 130, 140, 'uᵢᵀz', 'up', a === 1), box(c - 70, 196, 140, 'aᵢ(x)', 'signed scalar', a === 2), box(c - 110, 250, 220, 'x + aᵢ(x) dᵢ', 'dᵢ: a column of the down projection', a >= 3));
    flow.replaceChildren(svg);
  }
  function drawPlane() {
    const S = P, R = 3, X = (v) => ((v + R) / (2 * R)) * S, Y = (v) => S - ((v + R) / (2 * R)) * S;
    const svg = svgEl(S, S + 24, `Reader values: gate ${p.toFixed(2)}, up ${q.toFixed(2)}; activation ${sg(silu(p) * q, 3)}.`);
    const n = 24;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const gp = -R + (i + 0.5) * (2 * R / n), uq = -R + (j + 0.5) * (2 * R / n), a = silu(gp) * uq; svg.append(h('rect', { x: X(gp) - S / n / 2, y: Y(uq) - S / n / 2, width: S / n + 0.5, height: S / n + 0.5, fill: a > 0 ? 'var(--pos)' : 'var(--neg)', opacity: Math.min(0.55, Math.abs(a) / 6 + 0.04) })); }
    svg.append(h('line', { class: 'zero', x1: X(0), x2: X(0), y1: 0, y2: S }), h('line', { class: 'zero', x1: 0, x2: S, y1: Y(0), y2: Y(0) }));
    svg.append(h('text', { x: S, y: S + 18, 'text-anchor': 'end', text: 'gᵢᵀz →' }), h('text', { x: 4, y: 12, text: '↑ uᵢᵀz' }));
    const dot = h('circle', { cx: X(p), cy: Y(q), r: 8, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 2.5, tabindex: 0, role: 'slider', 'aria-label': 'Reader values; arrow keys move the point', style: 'cursor:grab' });
    svg.append(dot);
    const move = (e) => { const b = svg.getBoundingClientRect(); p = Math.max(-R, Math.min(R, ((e.clientX - b.left) / b.width) * 2 * R - R)); q = Math.max(-R, Math.min(R, R - ((e.clientY - b.top) / (b.height * S / (S + 24))) * 2 * R)); update(); };
    svg.addEventListener('pointerdown', (e) => { move(e); svg.setPointerCapture(e.pointerId); svg.onpointermove = move; svg.onpointerup = () => (svg.onpointermove = null); });
    dot.addEventListener('keydown', (e) => { const d = 0.15; if (e.key === 'ArrowLeft') p -= d; else if (e.key === 'ArrowRight') p += d; else if (e.key === 'ArrowUp') q += d; else if (e.key === 'ArrowDown') q -= d; else return; e.preventDefault(); p = Math.max(-R, Math.min(R, p)); q = Math.max(-R, Math.min(R, q)); update(); });
    const update = () => { dot.setAttribute('cx', X(p)); dot.setAttribute('cy', Y(q)); const a = silu(p) * q; ro.set(0, sg(p, 2), signCls(p)); ro.set(1, sg(silu(p), 2), signCls(silu(p))); ro.set(2, sg(q, 2), signCls(q)); ro.set(3, sg(a, 3), signCls(a)); };
    plane.replaceChildren(svg); update();
  }
  onWidth(flow, (w) => { W = Math.min(w, 520); drawFlow(); });
  onWidth(plane, (w) => { P = Math.min(w, 340); drawPlane(); });
};

// ---------- §9 · the strongest detectors, Ai2 and Reference ----------
FIG.lexical = async (m) => {
  const { data } = await DATA.series('lexical');
  let word = 'the', panel = 0;
  const colors = {}; const pal = ['rep', 'read', 'amber', 'ink-2', 'ink-4', 'ink'];
  [...new Set(data.map((d) => d.winner))].forEach((a, i) => (colors[a] = pal[i % pal.length]));
  const plot = h('div', { class: 'plot' }), leg = h('div', { class: 'legend' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Strongest current-token detector at each paired date', 'Ai2 and Reference are separate trajectories'),
    steps(m, ['“the” · panel 1', '“the” · panel 2', '“and” · panel 1', '“and” · panel 2'], (i) => { word = i < 2 ? 'the' : 'and'; panel = i % 2; if (typeof W !== 'undefined') draw(); }).el, plot, leg));
  let W = 900;
  function draw() {
    const rows = data.filter((d) => d.word === word && d.panel === panel), dates = [...new Set(rows.map((d) => d.t))].sort((a, b) => a - b);
    const L = 86, R = 10, cw = (W - L - R) / dates.length, Ht = 148;
    const svg = svgEl(W, Ht, `Strongest detector for “${word}”, panel ${panel + 1}, at ${dates.length} dates for Ai2 and Reference.`);
    ['Ai2', 'Reference'].forEach((tr, i) => {
      const y = 18 + i * 52;
      svg.append(h('text', { class: 't2', x: 0, y: y + 20, text: tr }));
      dates.forEach((t, k) => {
        const d = rows.find((r) => r.t === t && r.traj === tr); if (!d) return;
        const x = L + k * cw, c = colors[d.winner];
        const g = h('g', { tabindex: 0 }, h('title', { text: `${tr}, update ${cm(t)}: ${d.winner}, |r| ${d.r.toFixed(4)}, sign ${d.sign > 0 ? '+' : MINUS}, ${d.pass ? 'passes the controls' : 'fails the controls'}` }),
          h('rect', { x: x + 1, y: y + 30 - 30 * d.r, width: cw - 2, height: 30 * d.r, rx: 2, fill: d.pass ? `var(--${c})` : 'var(--paper)', stroke: `var(--${c})`, 'stroke-width': 1.4, opacity: d.pass ? 0.85 : 1 }), h('line', { x1: x + 1, x2: x + cw - 1, y1: y + 30, y2: y + 30, stroke: 'var(--hair)' }));
        svg.append(g);
      });
    });
    [0, Math.floor(dates.length / 2), dates.length - 1].forEach((k, i) => svg.append(h('text', { x: i === 2 ? W - R : L + k * cw + cw / 2, y: Ht - 6, 'text-anchor': i === 2 ? 'end' : 'middle', text: cm(dates[k]) })));
    svg.append(h('text', { x: W - R, y: 12, 'text-anchor': 'end', text: 'bar height: |r| from 0 to 1' }));
    svg.append(h('text', { x: L, y: 12, text: 'training update →' }));
    plot.replaceChildren(svg);
    const seen = [...new Set(rows.map((d) => d.winner))];
    leg.replaceChildren(...seen.map((a) => h('span', {}, h('i', { style: `background:var(--${colors[a]})` }), a)), h('span', {}, h('i', { style: 'background:var(--paper);border:1.4px solid var(--ink-3)' }), 'fails the controls'));
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// ---------- §10 · two datasets, two clocks ----------
FIG.step = (m) => {
  let st = 0;
  const plot = h('div', { class: 'plot dg' });
  const stp = steps(m, ['Training experience', 'Parameter update', 'Change on fixed inputs'], (i) => { st = i; draw(); });
  m.append(h('div', { class: 'inst' }, head('Illustration', 'What each dataset observes', 'one optimizer update'), stp.el, plot, legend([['neg', 'X pretraining · on the entering weights'], ['ink', 'Δθ · one AdamW update'], ['rep', 'X mechanistic · the same fixed inputs, every state']])));
  let W = 900;
  function draw() {
    const Ht = 210, X = (k) => 60 + k * ((W - 120) / 2);
    const svg = svgEl(W, Ht, 'States t and t+1; the training batch is evaluated on θt; AdamW produces θt+1; fixed inputs are evaluated at both states.');
    svg.append(h('defs', {}, h('marker', { id: 'a2', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, h('path', { d: 'M0,1L9,5L0,9z', fill: 'var(--ink)' }))));
    [0, 1, 2].forEach((k) => { svg.append(h('circle', { cx: X(k), cy: 100, r: 22, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.5 })); svg.append(h('text', { class: 'bt', x: X(k), y: 105, 'text-anchor': 'middle', text: ['θt−1', 'θt', 'θt+1'][k] })); });
    svg.append(h('path', { class: 'ln', d: `M${X(0) + 24},100 L${X(1) - 26},100`, 'marker-end': 'url(#a2)' }));
    svg.append(h('path', { class: `ln${st === 1 ? ' on' : ''}`, d: `M${X(1) + 24},100 L${X(2) - 26},100`, 'marker-end': 'url(#a2)' }));
    svg.append(h('text', { x: (X(1) + X(2)) / 2, y: 92, 'text-anchor': 'middle', class: st === 1 ? 'bt' : '', text: 'AdamW · Δθt' }));
    // training batch on the entering weights
    const bx = X(1), on0 = st === 0;
    svg.append(h('rect', { x: bx - 64, y: 14, width: 128, height: 34, rx: 8, fill: on0 ? 'var(--neg-soft)' : 'var(--paper)', stroke: 'var(--neg)', 'stroke-width': on0 ? 1.8 : 1 }));
    svg.append(h('text', { class: 'bt', x: bx, y: 35, 'text-anchor': 'middle', text: 'Batch Bt' }));
    svg.append(h('line', { x1: bx, x2: bx, y1: 48, y2: 76, stroke: 'var(--neg)', 'stroke-width': on0 ? 2 : 1 }));
    svg.append(h('text', { x: bx + 70, y: 35, fill: 'var(--neg)', style: 'fill:var(--neg)', text: 'X pretraining, t' }));
    // fixed inputs at every state
    [0, 1, 2].forEach((k) => { const on = st === 2 && k >= 1; svg.append(h('rect', { x: X(k) - 46, y: 150, width: 92, height: 30, rx: 8, fill: on ? 'var(--rep-soft)' : 'var(--paper)', stroke: 'var(--rep)', 'stroke-width': on ? 1.8 : 1 })); svg.append(h('text', { x: X(k), y: 169, 'text-anchor': 'middle', style: 'fill:var(--rep)', text: 'fixed inputs X' })); svg.append(h('line', { x1: X(k), x2: X(k), y1: 122, y2: 150, stroke: 'var(--rep)' })); });
    if (st === 2) { svg.append(h('path', { d: `M${X(1)},186 L${X(1)},198 L${X(2)},198 L${X(2)},186`, fill: 'none', stroke: 'var(--rep)', 'stroke-width': 1.5 })); svg.append(h('text', { x: (X(1) + X(2)) / 2, y: 196, 'text-anchor': 'middle', style: 'fill:var(--rep);font-weight:650', text: 'ΔX mechanistic, t' })); }
    plot.replaceChildren(svg);
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// ---- js/fig1.js
// ---------- Figure 1 · the missing interval (B14U639, updates 40–60) ----------
FIG.fig1 = async (m) => {
  const { data: R } = await DATA.series('site-29');
  const S = R.map((r) => ({ t: r.t, v: r.activation, rank: r.rank, lead: r.maxSite, lv: r.maxSigned }));
  const N = S.length;
  let st = 0, cur = 0;                         // step; the endpoint view starts on update 40
  const shown = (k) => st > 0 || k === 0 || k === N - 1;
  const plot = h('div', { class: 'plot' });
  const ro = readout(['Update', 'Site 29 activation', 'Absolute response rank', 'Strongest site']);
  const stp = steps(m, ['Two checkpoints', 'The 19 states between', 'Rank and the strongest site', 'The sign crossing'], (i) => { st = i; if (i >= 3) cur = 6; else if (i === 0) cur = 0; draw(); }, 0, { per: 0.55, progress: (p) => { if (p > 0.25 && p < 0.75) { const k = Math.round(((p - 0.25) / 0.5) * 20); if (k !== cur) { cur = k; draw(); } } } });
  const toReg = h('a', { href: '#registry', class: 'follow', text: 'Open 40–60 in the registry', onclick: () => window.BCREG?.open({ m: 'b14u639', lo: 40, hi: 60, t: S[cur].t }) });
  m.append(h('div', { class: 'inst' }, h('div', { class: 'ctrl', style: 'justify-content:space-between' }, stp.el, toReg), plot, ro.el,
    legend([['pos', 'positive activation'], ['neg', 'negative activation'], ['ink', 'site 29 in first place'], ['ink-4', 'another site in first place']])));
  let W = 960;
  function draw() {
    const narrow = W < 600, L = narrow ? 44 : 178, R = 8, cw = (W - L - R) / N;
    const A = { y: 26, h: narrow ? 96 : 108 }, Rk = { y: 0, h: narrow ? 90 : 100 }, C = { y: 0, h: 24 };
    Rk.y = A.y + A.h + 30; C.y = Rk.y + Rk.h + 24;
    const Ht = C.y + C.h + 30, X = (k) => L + k * cw + cw / 2;
    const M = 0.09, Ya = (v) => A.y + A.h / 2 - (v / M) * (A.h / 2);
    const Yr = (r) => Rk.y + (Math.log(r) / Math.log(240)) * Rk.h;
    const svg = svgEl(W, Ht, 'B14U639 at updates 40 to 60: site 29 activation, its absolute response rank among 240 sites, and the strongest site at each update. Values are in the table below the figure.');
    const lab = (y, t, s) => { if (narrow) { svg.append(h('text', { class: 't', x: 0, y: y - 12, text: t })); return; } svg.append(h('text', { class: 't', x: 0, y: y + 4, text: t })); if (s) svg.append(h('text', { x: 0, y: y + 20, text: s })); };
    // the cursor column
    svg.append(h('rect', { x: X(cur) - cw / 2 + 1, y: A.y - 14, width: cw - 2, height: C.y + C.h - A.y + 18, rx: 5, fill: 'var(--hair-2)' }));
    // hidden columns: neutral hatch, never zero
    for (let k = 0; k < N; k++) if (!shown(k)) svg.append(h('rect', { class: 'hole', x: X(k) - cw / 2 + 2, y: A.y - 10, width: cw - 4, height: C.y + C.h - A.y + 10, rx: 4 }));
    // A · activation, zero-centred
    lab(A.y, 'Site 29 activation', 'signed');
    svg.append(h('line', { class: 'zero', x1: L, x2: W - R, y1: Ya(0), y2: Ya(0) }));
    if (!narrow) [-0.08, 0.08].forEach((t) => svg.append(h('text', { x: L - 8, y: Ya(t) + 4, 'text-anchor': 'end', text: (t < 0 ? MINUS : '+') + Math.abs(t) })));
    // B · rank, 1 at the top
    lab(Rk.y, 'Absolute response rank', 'of 240 sites · log scale');
    [1, 10, 100, 240].forEach((t) => { svg.append(h('line', { class: t === 1 ? 'base' : 'grid', x1: L, x2: W - R, y1: Yr(t), y2: Yr(t) })); svg.append(h('text', { x: L - 8, y: Yr(t) + 4, 'text-anchor': 'end', text: t })); });
    // C · the strongest site
    lab(C.y + 6, 'Strongest site');
    for (let k = 0; k < N; k++) {
      if (!shown(k)) continue;
      const d = S[k], on = k === cur, col = d.v > 0 ? 'var(--pos)' : 'var(--neg)';
      const g = h('g', { class: 'pt' });
      const bw = Math.min(cw * 0.56, 16);
      g.append(h('rect', { x: X(k) - bw / 2, y: Math.min(Ya(0), Ya(d.v)), width: bw, height: Math.max(1.5, Math.abs(Ya(d.v) - Ya(0))), rx: 2, fill: col, opacity: on ? 1 : 0.82 }));
      if (st >= 2 || k === 0 || k === N - 1) {
        g.append(h('circle', { cx: X(k), cy: Yr(d.rank), r: on ? 6.5 : 4.6, fill: d.rank === 1 ? 'var(--ink)' : 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.6 }));
        const is29 = d.lead === 29, w = Math.min(cw - 4, 34);
        g.append(h('rect', { x: X(k) - w / 2, y: C.y, width: w, height: C.h, rx: 5, fill: is29 ? 'var(--ink)' : 'var(--paper)', stroke: is29 ? 'var(--ink)' : 'var(--ink-4)' }));
        if (!narrow || is29) g.append(h('text', { x: X(k), y: C.y + 17, 'text-anchor': 'middle', style: `fill:${is29 ? 'var(--paper)' : 'var(--ink-2)'};font-size:${narrow ? 9 : 11}px;font-weight:600`, text: d.lead }));
      }
      svg.append(g);
    }
    if (st === 3) {
      const a = X(6), b = X(7);
      svg.append(h('path', { d: `M${a},${Ya(0) - 30} L${a},${Ya(0) - 40} L${b},${Ya(0) - 40} L${b},${Ya(0) - 30}`, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.2 }));
      svg.append(h('text', { class: 'v', x: (a + b) / 2, y: Ya(0) - 46, 'text-anchor': 'middle', text: 'sign change, 46 → 47' }));
      svg.append(h('text', { class: 'v', x: X(6) + 10, y: Yr(218) + 4, text: 'rank 218' }));
    }
    const yAx = Ht - 6;
    (narrow ? [0, 10, 20] : [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]).forEach((k) => svg.append(h('text', { x: X(k), y: yAx, 'text-anchor': 'middle', class: k === 6 || k === 7 ? 't2' : '', text: S[k].t })));
    svg.append(h('text', { x: W - R, y: A.y - 20, 'text-anchor': 'end', text: 'optimizer update' }));
    const pick = (e) => { const b = svg.getBoundingClientRect(); const k = Math.floor((((e.clientX - b.left) / b.width) * W - L) / cw); if (k >= 0 && k < N) { cur = k; draw(); } };
    svg.addEventListener('pointermove', pick); svg.addEventListener('pointerdown', pick);
    svg.setAttribute('tabindex', '0');
    svg.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') cur = Math.min(N - 1, cur + 1); else if (e.key === 'ArrowLeft') cur = Math.max(0, cur - 1); else return; e.preventDefault(); draw(); svg.focus(); });
    plot.replaceChildren(svg);
    const d = S[cur], vis = shown(cur);
    ro.set(0, String(d.t));
    if (vis) { ro.set(1, sg(d.v, 5), signCls(d.v)); ro.set(2, st >= 2 || cur === 0 || cur === N - 1 ? `${d.rank} of 240` : '—', st >= 2 || cur === 0 || cur === N - 1 ? '' : 'na'); ro.set(3, st >= 2 || cur === 0 || cur === N - 1 ? String(d.lead) : '—', st >= 2 || cur === 0 || cur === N - 1 ? '' : 'na'); }
    else { ro.set(1, 'intermediate measurements hidden', 'na'); ro.set(2, '—', 'na'); ro.set(3, '—', 'na'); }
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// ---- js/registry.js
// ---------- the developmental registry: 0 through 29,052 ----------
FIG.registry = async (m) => {
  const T = 29052;
  const cat = await DATA.catalog();
  const S = Object.fromEntries(cat.series.map((s) => [s.id, s]));
  const MEAS = [
    ['b7u439', 'B7U439 · deletion-cost excursions'],
    ['coord270', 'Coordinate 270 · massive activation'],
    ['coord315', 'Coordinate 315 · massive activation'],
    ['coord343', 'Coordinate 343 · massive activation'],
    ['b14u639', 'B14U639 · site 29'],
    ['b15u1367', 'B15U1367 · determinant and deletion cost'],
  ];
  const q = new URLSearchParams(location.search);
  const st = { tab: q.get('reg') === 'findings' ? 'findings' : 'timeline', m: q.get('m') || 'b7u439', b: +(q.get('b') ?? 13), lo: +(q.get('lo') ?? 0), hi: +(q.get('hi') ?? T), t: +(q.get('t') ?? 22324), q: q.get('q') || '', kind: q.get('kind') || '' };
  const clampW = () => { st.lo = Math.max(0, Math.min(T - 1, Math.round(st.lo))); st.hi = Math.max(st.lo + 1, Math.min(T, Math.round(st.hi))); st.t = Math.max(0, Math.min(T, Math.round(st.t))); };
  clampW();
  let loaded = {}, ctl = null;
  const load = async (id) => { if (loaded[id]) return loaded[id]; const r = await DATA.series(id); loaded[id] = r.data; return r.data; };
  let booting = true;
  const writeURL = (push) => {
    if (booting) return;
    const p = new URLSearchParams(location.search);
    Object.entries({ reg: st.tab, m: st.m, b: st.b, lo: st.lo, hi: st.hi, t: st.t, q: st.q, kind: st.kind }).forEach(([k, v]) => (v === '' ? p.delete(k) : p.set(k, v)));
    const url = `${location.pathname}?${p}#registry`;
    (push ? history.pushState : history.replaceState).call(history, { reg: 1 }, '', url);
  };
  addEventListener('popstate', () => { const p = new URLSearchParams(location.search); Object.assign(st, { tab: p.get('reg') === 'findings' ? 'findings' : 'timeline', m: p.get('m') || st.m, b: +(p.get('b') ?? st.b), lo: +(p.get('lo') ?? 0), hi: +(p.get('hi') ?? T), t: +(p.get('t') ?? st.t), q: p.get('q') || '', kind: p.get('kind') || '' }); clampW(); render(); });

  // ---------- layout ----------
  const tabs = h('div', { class: 'reg-tabs', role: 'tablist' });
  const tb = [['timeline', 'Training timeline'], ['findings', 'Scientific findings']].map(([k, t]) => h('button', { role: 'tab', type: 'button', text: t, onclick: () => { st.tab = k; writeURL(true); render(); } }));
  tabs.append(...tb);
  const paneT = h('div'), paneF = h('div');
  m.append(h('section', { class: 'reg', 'aria-label': 'Developmental registry' },
    h('div', { class: 'inst-h', style: 'border-top:0;padding-top:0' }, h('span', {}, h('span', { class: 'inst-k', text: 'Registry' }), h('span', { class: 'inst-t', text: 'Every model state from initialization to update 29,052' })), h('span', { class: 'inst-s', text: '29,053 selectable states · released measurements only' })),
    tabs, paneT, paneF));

  // ---------- timeline pane ----------
  const mSel = h('select', { 'aria-label': 'Measurement' }, MEAS.map(([v, t]) => h('option', { value: v, text: t })));
  const bSel = h('select', { 'aria-label': 'Block' }, Array.from({ length: 16 }, (_, k) => h('option', { value: k, text: `Block ${k}` })));
  mSel.onchange = () => { st.m = mSel.value; const s = S[st.m]; if (s.support && (st.hi < s.support[0] || st.lo > s.support[1] || st.hi - st.lo > 4 * (s.support[1] - s.support[0] + 1) && s.support[1] - s.support[0] < 100)) { st.lo = s.support[0]; st.hi = s.support[1]; st.t = Math.min(s.support[1], Math.max(s.support[0], st.t)); } writeURL(true); render(); };
  bSel.onchange = () => { st.b = +bSel.value; writeURL(false); render(); };
  const presets = h('span', { class: 'grp' }, h('span', { class: 'lab', text: 'Window' }), h('span', { class: 'seg' }, [['Whole run', 0, T], ['40–60', 40, 60], ['6,080–6,160', 6080, 6160], ['11,240–24,660', 11240, 24660], ['22,320–22,340', 22320, 22340]].map(([t, lo, hi]) => h('button', { type: 'button', text: t, onclick: () => { st.lo = lo; st.hi = hi; st.t = Math.max(lo, Math.min(hi, st.t)); writeURL(true); render(); } }))));
  const ov = h('div', { class: 'plot' }), zm = h('div', { class: 'plot' }), side = h('div', { class: 'reg-side', 'aria-live': 'polite' });
  const scr = scrubber({ min: 0, max: T, value: st.t, label: 'Optimizer state', fmt: (v) => `state ${cm(v)}`, onChange: (v, src) => { st.t = v; if (v < st.lo || v > st.hi) { const w = st.hi - st.lo; st.lo = Math.max(0, Math.min(T - w, v - Math.round(w / 2))); st.hi = st.lo + w; } if (src === 'user' || src === 'play') writeURL(false); drawZoom(); drawSide(); drawOverview(); }, ms: 120 });
  paneT.append(h('div', { class: 'ctrl' }, h('span', { class: 'grp' }, h('span', { class: 'lab', text: 'Measurement' }), mSel), bSel, presets, h('button', { class: 'btn', type: 'button', text: 'Reset', onclick: () => { Object.assign(st, { lo: 0, hi: T, t: 22324, m: 'b7u439', b: 13 }); writeURL(true); render(); } })),
    ov, h('div', { class: 'reg-grid' }, h('div', { class: 'reg-main' }, zm, scr.el), side));

  let W = 760;
  const coordT = (await DATA.series('coord270')).data.t, b7 = (await DATA.series('b7u439')).data;
  const lanes = () => [
    ['Dense record · not released', 'hole', 'ink-4', 'sched'],
    ['Weight checkpoints · 1,454', SCHED.weights, 'ink-3', 'sched'],
    ['Full restarts · 123', SCHED.restarts, 'ink', 'sched'],
    ['Ai2 paired dates · 25', S.lexical.dates, 'read'],
    ['B14U639 · every update', [S.b14u639.support], 'amber'],
    ['B15U1367 · replay', [S.b15u1367.support], 'amber'],
    ['B7U439 · 1,146 windows', b7.map(([w]) => [w, w + 20]), 'ink-2'],
    ['Coordinates · 1,248 states', coordT, 'rep'],
    ['Six-neuron signs · 4 dates', S.heatmap.dates, 'ink-2'],
    ['Six replay intervals', S.credit.dates.map((k) => [k, k + 20]), 'amber'],
  ];
  function drawOverview() {
    const L = W < 600 ? 0 : 176, R = 0, X = (t) => L + (t / T) * (W - L - R), lh = W < 600 ? 22 : 16, top = 6, ls = lanes(), Ht = top + ls.length * lh + 40;
    const svg = svgEl(W, Ht, 'Coverage of every released series across the 29,053 model states. Drag to choose a window.');
    ls.forEach(([name, spans, col, kind], i) => {
      const y = top + i * lh;
      svg.append(h('rect', { x: X(0), y, width: X(T) - X(0), height: lh - 5, fill: 'var(--hair-2)' }));
      if (spans === 'hole') svg.append(h('rect', { class: 'hole', x: X(0), y, width: X(T) - X(0), height: lh - 5 }));
      else if (Array.isArray(spans[0])) { const px = {}; spans.forEach(([a, b]) => { for (let c = Math.floor(X(a)); c <= Math.max(Math.floor(X(a)), Math.floor(X(b)) - 1); c++) px[c] = 1; }); Object.keys(px).forEach((c) => svg.append(h('rect', { x: +c, y, width: spans.length > 200 ? 1 : Math.max(2, X(spans[0][1]) - X(spans[0][0])), height: lh - 5, fill: `var(--${col})` }))); }
      else { const px = {}; spans.forEach((t) => (px[Math.floor(X(t))] = 1)); Object.keys(px).forEach((c) => svg.append(h('rect', { x: +c - (spans.length > 200 ? 0 : 1), y, width: spans.length > 200 ? 1 : 2, height: lh - 5, fill: `var(--${col})` }))); }
      svg.append(h('text', { x: W < 600 ? 0 : L - 10, y: W < 600 ? y - 1 : y + 9, 'text-anchor': W < 600 ? 'start' : 'end', style: 'font-size:10.5px;fill:var(--ink-2)', text: name }));
    });
    const yb = top + ls.length * lh + 2;
    svg.append(h('rect', { x: X(st.lo), y: 0, width: Math.max(2, X(st.hi) - X(st.lo)), height: yb, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.5 }));
    svg.append(h('line', { x1: X(st.t), x2: X(st.t), y1: 0, y2: yb, stroke: 'var(--ink)', 'stroke-dasharray': '2 2' }));
    [0, 5000, 10000, 15000, 20000, 25000, T].forEach((t) => svg.append(h('text', { x: X(t), y: yb + 16, 'text-anchor': t === 0 ? 'start' : t === T ? 'end' : 'middle', text: cm(t) })));
    let a = null;
    const tOf = (e) => { const b = svg.getBoundingClientRect(); return Math.max(0, Math.min(T, (((e.clientX - b.left) / b.width) * W - L) / (W - L - R) * T)); };
    svg.addEventListener('pointerdown', (e) => { a = tOf(e); svg.setPointerCapture(e.pointerId); });
    svg.addEventListener('pointerup', (e) => { if (a == null) return; const z = tOf(e); if (Math.abs(z - a) < T / 400) { const w = st.hi - st.lo; st.t = Math.round(z); st.lo = Math.max(0, Math.min(T - w, st.t - w / 2)); st.hi = st.lo + w; } else { st.lo = Math.min(a, z); st.hi = Math.max(a, z); st.t = Math.max(st.lo, Math.min(st.hi, st.t)); } a = null; clampW(); writeURL(true); render(); });
    ov.replaceChildren(svg);
  }
  async function drawZoom() {
    ctl?.abort(); ctl = new AbortController(); const my = ctl;
    const id = st.m; let d; try { d = await load(id); } catch (e) { if (my.signal.aborted) return; zm.replaceChildren(h('p', { class: 'note', text: `This series could not be loaded (${e.message}).` })); return; }
    if (my.signal.aborted) return;
    const L = 56, R = 12, Ht = 230, lo = st.lo, hi = st.hi, X = (t) => L + ((t - lo) / Math.max(1, hi - lo)) * (W - L - R);
    const svg = svgEl(W, Ht, `${S[id].label}, states ${cm(lo)} to ${cm(hi)}.`);
    const top = 22, ph = Ht - 64;
    let pts = []; let unit = S[id].unit, lab = '';
    if (id === 'b7u439') { pts = d.filter(([w]) => w + 20 >= lo && w <= hi).map(([w, p, mi]) => ({ t: w, t2: w + 20, a: p, b: mi })); lab = 'excursions per interval · dark: disappeared by the next checkpoint'; }
    else if (id.startsWith('coord')) { const blk = d.blocks[st.b]; d.t.forEach((t, k) => { if (t >= lo && t <= hi) pts.push({ t, a: blk.ratio[k], b: blk.abs[k], c: blk.scale[k] }); }); lab = `block ${st.b} · median within-input ratio (×), saved states only`; }
    else if (id === 'b14u639') { d.forEach((r) => { if (r.t >= lo && r.t <= hi) pts.push({ t: r.t, a: r.v }); }); lab = 'site 29 activation'; }
    else if (id === 'b15u1367') { d.det[2].forEach((v, k) => { const t = d.t0 + k; if (t >= lo && t <= hi) pts.push({ t, a: v, b: d.cost3[k] }); }); lab = 'type III determinant (dots) · type III deletion cost, nats (squares)'; }
    // a long label wraps at its separator on narrow plots
    const parts = W < 560 && lab.includes(' · ') ? [lab.slice(0, lab.indexOf(' · ')), lab.slice(lab.indexOf(' · ') + 3)] : [lab];
    svg.append(h('text', { class: 't2', x: parts.length > 1 ? 0 : L, y: parts.length > 1 ? 4 : 12, style: parts.length > 1 ? 'font-size:11px' : null }, parts.map((t, k) => h('tspan', { x: parts.length > 1 ? 0 : L, dy: k ? 13 : parts.length > 1 ? 6 : 0, text: t }))));
    // coverage under the plot: hatched where this series has no released value
    const sup = S[id].support || [lo, hi];
    if (lo < sup[0]) svg.append(h('rect', { class: 'hole', x: X(lo), y: top, width: Math.max(0, X(Math.min(hi, sup[0])) - X(lo)), height: ph }));
    if (hi > sup[1]) svg.append(h('rect', { class: 'hole', x: X(Math.max(lo, sup[1])), y: top, width: X(hi) - X(Math.max(lo, sup[1])), height: ph }));
    if (!pts.length) svg.append(h('text', { x: W / 2, y: top + ph / 2, 'text-anchor': 'middle', class: 't2', text: 'No released measurement in this window' }));
    else {
      const vals = pts.flatMap((p) => [p.a, p.b].filter((v) => typeof v === 'number' && id !== 'b7u439' || (id === 'b7u439' && v === p.a)));
      let mn = Math.min(0, ...vals), mx = Math.max(0, ...vals); if (id.startsWith('coord')) { mn = 0; mx = Math.max(110, mx); } const pad = (mx - mn) * 0.08 || 1; mn -= id === 'b7u439' || id.startsWith('coord') ? 0 : pad; mx += id === 'b7u439' ? 0 : pad;
      const Y = (v) => top + ph - ((v - mn) / (mx - mn)) * ph;
      svg.append(h('line', { class: 'zero', x1: L, x2: W - R, y1: Y(0), y2: Y(0) }));
      [mn, mx].forEach((v) => svg.append(h('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end', text: id === 'b7u439' || Math.abs(v) >= 100 ? cm(Math.round(v)) : sg(v, Math.abs(v) < 0.1 ? 3 : 2) })));
      if (id.startsWith('coord')) { svg.append(h('line', { x1: L, x2: W - R, y1: Y(100), y2: Y(100), stroke: 'var(--rep)', 'stroke-dasharray': '4 3' })); svg.append(h('text', { x: W - R, y: Y(100) - 5, 'text-anchor': 'end', style: 'fill:var(--rep)', text: '100×' })); }
      const span = hi - lo, n = pts.length, dense = n > (W - L - R) / 2;
      if (id === 'b7u439') pts.forEach((p) => { const x0 = X(Math.max(lo, p.t)), x1 = X(Math.min(hi, p.t2)); svg.append(h('rect', { x: x0, y: Y(p.a), width: Math.max(1, x1 - x0 - (span < 400 ? 1 : 0)), height: Y(0) - Y(p.a), fill: 'var(--ink-2)', opacity: 0.3 })); svg.append(h('rect', { x: x0, y: Y(p.b), width: Math.max(1, x1 - x0 - (span < 400 ? 1 : 0)), height: Y(0) - Y(p.b), fill: 'var(--ink)' })); });
      else if (dense) { // min/max envelope per pixel column, so narrow excursions stay visible
        const cols = {}; pts.forEach((p) => { const c = Math.round(X(p.t)); const e = cols[c] || (cols[c] = [Infinity, -Infinity]); e[0] = Math.min(e[0], p.a); e[1] = Math.max(e[1], p.a); });
        Object.entries(cols).forEach(([c, [a, b]]) => svg.append(h('line', { x1: +c, x2: +c, y1: Y(a), y2: Y(b) + (a === b ? 1 : 0), stroke: 'var(--rep)', 'stroke-width': 1.5 })));
      } else pts.forEach((p) => {
        const col = id.startsWith('coord') ? 'var(--rep)' : p.a > 0 ? 'var(--pos)' : 'var(--neg)';
        svg.append(h('circle', { cx: X(p.t), cy: Y(p.a), r: 3.4, fill: col }));
        if (id === 'b15u1367') svg.append(h('rect', { x: X(p.t) - 3, y: Y(p.b) - 3, width: 6, height: 6, fill: p.b > 0 ? 'var(--pos)' : 'var(--neg)', opacity: 0.7 }));
      });
    }
    // ticks at step resolution when close enough
    if (hi - lo <= 120) for (let t = lo; t <= hi; t++) svg.append(h('line', { x1: X(t), x2: X(t), y1: top + ph + 2, y2: top + ph + (t % 20 === 0 ? 9 : 5), stroke: t % 20 === 0 ? 'var(--ink)' : 'var(--ink-4)' }));
    [lo, Math.round((lo + hi) / 2), hi].forEach((t, i) => svg.append(h('text', { x: X(t), y: Ht - 8, 'text-anchor': ['start', 'middle', 'end'][i], text: cm(t) })));
    svg.append(h('line', { class: 'cur', x1: X(st.t), x2: X(st.t), y1: top - 4, y2: top + ph + 10 }));
    svg.setAttribute('tabindex', '0');
    const fromX = (e) => { const b = svg.getBoundingClientRect(); return lo + Math.round(((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (hi - lo)); };
    svg.addEventListener('pointerdown', (e) => { scr.stop(); scr.set(Math.max(lo, Math.min(hi, fromX(e))), 'user'); });
    svg.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowLeft: -1, PageUp: 20, PageDown: -20 }[e.key]; if (!k) return; e.preventDefault(); scr.set(st.t + k, 'user'); svg.focus(); });
    svg.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const c = fromX(e), f = e.deltaY > 0 ? 1.25 : 0.8, w = Math.max(10, Math.min(T, (hi - lo) * f)); st.lo = c - (c - lo) * (w / (hi - lo)); st.hi = st.lo + w; clampW(); writeURL(false); render(); }, { passive: false });
    zm.replaceChildren(svg);
    void unit;
  }
  let sideSeq = 0;
  async function drawSide() {
    const t = st.t, my = ++sideSeq, rows = [];
    const at = (title, html, sec) => rows.push(h('div', { class: 'at' }, h('b', { text: title }), h('div', { html }), sec ? h('a', { href: `#${sec}`, text: `§${sec.slice(2)}` }) : null));
    const saves = [SCHED.weights.includes(t) && 'weight checkpoint', SCHED.restarts.includes(t) && 'full optimizer checkpoint'].filter(Boolean);
    const fin = (...v) => v.every((x) => typeof x === 'number' && Number.isFinite(x));
    let failedMsg = null;
    try {
      const [a, b, c, dl, hm, lx] = await Promise.all(['b14u639', 'b15u1367', `coord${st.m.startsWith('coord') ? st.m.slice(5) : '270'}`, 'b7u439', 'heatmap', 'lexical'].map(load));
      if (my !== sideSeq) return;
      const r1 = a.find((r) => r.t === t);
      if (r1 && fin(r1.v)) at('B14U639 · site 29', `<span class="x ${signCls(r1.v)}">${sg(r1.v, 5)}</span> rank ${r1.rank} of 240 · strongest site ${r1.lead}`, 's-11');
      const k2 = t - b.t0;
      if (k2 >= 0 && k2 < b.cost3.length && fin(b.det[0][k2], b.det[1][k2], b.det[2][k2], b.cost3[k2])) at('B15U1367 · determinants, types I · II · III', `<span class="x">${b.det.map((d) => sg(d[k2], 3)).join(' · ')}</span> type III deletion cost ${sg(b.cost3[k2], 3)} nats`, 's-18');
      const ci = c.t.indexOf(t), blk = c.blocks[st.b], cid = st.m.startsWith('coord') ? st.m.slice(5) : '270';
      if (ci >= 0 && fin(blk.ratio[ci], blk.abs[ci], blk.scale[ci])) at(`Coordinate ${cid} · block ${st.b}`, `<span class="x">${blk.ratio[ci].toFixed(1)}×</span> median ratio · |activation| ${blk.abs[ci]} · background ${blk.scale[ci]}`, 's-15');
      const iv = dl.find(([w]) => t >= w && t < w + 20);
      if (iv && fin(iv[1], iv[2])) at(`B7U439 · interval ${cm(iv[0])}–${cm(iv[0] + 20)}`, `<span class="x">${iv[1]}</span> ${iv[1] === 1 ? 'excursion' : 'excursions'} · ${iv[2]} disappeared by ${cm(iv[0] + 20)}`, 's-13');
      const hrow = hm.filter((r) => r.t === t);
      if (hrow.length) at('Six-neuron signs', hrow.map((r) => `B${r.block}U${r.unit} ${r.obs > 0 ? '+' : MINUS}${r.local > 0 ? '+' : MINUS}`).join(' · '), 's-18');
      const lrow = lx.filter((r) => r.t === t && r.panel === 0);
      if (lrow.length) at('Strongest detectors, panel 1', lrow.map((r) => `${r.word} · ${r.traj}: ${r.winner}${r.pass ? '' : ' (fails controls)'}`).join('<br>'), 's-9');
    } catch (e) { if (my !== sideSeq) return; failedMsg = `Some series could not be loaded (${e.message}).`; }
    if (my !== sideSeq) return;
    side.replaceChildren(h('h4', { text: `Update ${cm(t)}` }),
      ...(saves.length ? [h('p', { class: 'saved-here', text: `Saved here: ${saves.join(' · ')}` })] : []),
      ...rows,
      ...(!rows.length && !saves.length && !failedMsg ? [h('p', { class: 'note', text: 'No released value at this update.' })] : []),
      ...(failedMsg ? [h('p', { class: 'note', text: failedMsg })] : []));
  }

  // ---------- findings pane ----------
  // a quotation that no longer appears verbatim in the manuscript is withheld in this edition
  const STALE = (() => { try { return new Set(JSON.parse(document.getElementById('stale-quotes')?.textContent || '[]')); } catch (_) { return new Set(); } })();
  const finds = (await fetch('data/findings.json').then((r) => r.json())).filter((f) => !STALE.has(f.id));
  // quotes come from the findings file, already matched to their own section
  const qIn = h('input', { type: 'search', placeholder: 'Search: neuron, block, measurement, task', value: st.q, 'aria-label': 'Search findings' });
  const kSeg = seg('Evidence', [['', 'All'], ['intervention', 'Interventions'], ['descriptive', 'Descriptive'], ['systems', 'Systems']], st.kind, (v) => { st.kind = v; writeURL(false); drawFinds(); });
  const list = h('div', { class: 'finds', 'aria-live': 'polite' });
  qIn.oninput = () => { st.q = qIn.value; writeURL(false); drawFinds(); };
  paneF.append(h('div', { class: 'ctrl' }, qIn, kSeg), list);
  // quotations are text; inline TeX fragments use the math rendered at build time
  const TEX = (() => { try { return JSON.parse(document.getElementById('tex-data')?.textContent || '{}'); } catch (_) { return {}; } })();
  const markP = (e, t) => { if (!t) return e; const i = e.toLowerCase().indexOf(t.toLowerCase()); return i < 0 ? e : `${e.slice(0, i)}<mark>${e.slice(i, i + t.length)}</mark>${e.slice(i + t.length)}`; };
  const markT = (s, t) => s.split(/(\\\([\s\S]*?\\\))/).map((part) => { const m = /^\\\(([\s\S]*?)\\\)$/.exec(part); if (m) return TEX[m[1]] || m[1].replace(/&/g, '&amp;').replace(/</g, '&lt;'); return markP(part.replace(/&/g, '&amp;').replace(/</g, '&lt;'), t); }).join('');
  function drawFinds() {
    const t = st.q.trim().toLowerCase();
    const hit = finds.filter((f) => (!st.kind || f.kind === st.kind) && (!t || `${f.quote} ${f.who} ${f.tags} ${f.denom}`.toLowerCase().includes(t)));
    list.replaceChildren(h('p', { class: 'note', text: `${hit.length} of ${finds.length} findings` }), ...hit.map((f) => h('div', { class: 'find' },
      h('a', { class: 'sec', href: `#s-${f.sec}`, text: `§${f.sec}` }), h('div', { class: 'q', html: markT(f.quote, t) }),
      h('div', { class: 'meta' }, h('span', { class: `kind ${f.kind}`, text: f.kind }), h('span', { text: f.who }), f.win ? h('span', { text: f.win[0] === f.win[1] ? `update ${cm(f.win[0])}` : `${cm(f.win[0])}–${cm(f.win[1])}` }) : null, f.who ? null : null, h('span', { text: f.denom }),
        f.win ? h('a', { href: '#registry', text: 'Open this window', onclick: () => open({ lo: f.win[0], hi: Math.max(f.win[1], f.win[0] + 1), t: f.win[0] }) }) : null))));
  }
  function render() {
    tb.forEach((b, i) => b.setAttribute('aria-selected', String(['timeline', 'findings'][i] === st.tab)));
    paneT.hidden = st.tab !== 'timeline'; paneF.hidden = st.tab !== 'findings';
    mSel.value = st.m; bSel.value = st.b; bSel.hidden = !st.m.startsWith('coord'); qIn.value = st.q; kSeg.set(st.kind);
    scr.set(st.t, 'render');
    drawOverview(); drawFinds();
  }
  function open(o) { Object.assign(st, { tab: 'timeline' }, o); if (o.m && o.m.startsWith('coord') && o.b == null) st.b = o.m === 'coord270' ? 13 : 9; clampW(); writeURL(true); render(); m.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth' }); }
  window.BCREG = { open };
  onWidth(ov, (w) => { W = w; drawOverview(); drawZoom(); });
  render(); setTimeout(() => (booting = false), 0);
};

// ---- js/figs-c.js
// ---------- shared chart pieces ----------
// horizontal bars on one scale: rows [label, value, text, colour, sub]
function hbars(rows, max, { lw = 210, unit = '', axis = true } = {}) {
  const plot = h('div', { class: 'plot' });
  onWidth(plot, (W) => {
    const narrow = W < 560, L = narrow ? 0 : lw, R = Math.max(64, ...rows.map((r) => String(r[2]).length * 7.2 + 14)), rh = narrow ? 46 : 30, Ht = rows.length * rh + (axis ? 22 : 4);
    const X = (v) => L + (v / max) * (W - L - R);
    const svg = svgEl(W, Ht, rows.map((r) => `${r[0]}: ${r[2]}`).join('. '));
    rows.forEach(([l, v, t, c, sub], i) => {
      const y = i * rh + (narrow ? 18 : 4);
      svg.append(h('text', { class: 't2', x: 0, y: narrow ? y - 4 : y + 14, text: l }));
      if (sub && !narrow) svg.append(h('text', { x: 0, y: y + 27, style: 'font-size:10.5px', text: sub }));
      svg.append(h('rect', { x: X(0), y, width: X(max) - X(0), height: 18, rx: 3, fill: 'var(--hair-2)' }));
      svg.append(h('rect', { x: X(0), y, width: Math.max(1.5, X(v) - X(0)), height: 18, rx: 3, fill: `var(--${c})` }));
      svg.append(h('text', { class: 'v', x: X(Math.max(v, 0)) + 6, y: y + 13.5, text: t }));
    });
    if (axis) [0, max].forEach((v, i) => svg.append(h('text', { x: X(v), y: Ht - 4, 'text-anchor': i ? 'end' : 'start', text: `${cm(v)}${unit}` })));
    plot.replaceChildren(svg);
  });
  return plot;
}
// a two-date comparison on its own scale
function dumb(rows, { lo, hi, fmt, a, b, title }) {
  const plot = h('div', { class: 'plot' });
  onWidth(plot, (W) => {
    const L = 0, R = 58, rh = 56, Ht = rows.length * rh + 26, X = (v) => L + 10 + ((v - lo) / (hi - lo)) * (W - L - R - 20);
    const svg = svgEl(W, Ht, `${title}: ` + rows.map((r) => `${r[0]} ${fmt(r[1])} at ${a}, ${fmt(r[2])} at ${b}`).join('; '));
    rows.forEach(([l, v0, v1, c], i) => {
      const y = i * rh + 30;
      svg.append(h('text', { class: 't2', x: 0, y: y - 14, text: l }));
      svg.append(h('line', { class: 'base', x1: X(lo), x2: X(hi), y1: y, y2: y }));
      svg.append(h('line', { x1: X(v0), x2: X(v1), y1: y, y2: y, stroke: `var(--${c})`, 'stroke-width': 3 }));
      svg.append(h('circle', { cx: X(v0), cy: y, r: 5, fill: 'var(--paper)', stroke: 'var(--ink-3)', 'stroke-width': 1.6 }));
      svg.append(h('circle', { cx: X(v1), cy: y, r: 6, fill: `var(--${c})` }));
      const up = v1 >= v0;
      svg.append(h('text', { class: 'v', x: X(v1) + (up ? 10 : -10), y: y + 4, 'text-anchor': up ? 'start' : 'end', text: fmt(v1) }));
      svg.append(h('text', { x: X(v0) + (up ? -10 : 10), y: y + 4, 'text-anchor': up ? 'end' : 'start', text: fmt(v0) }));
    });
    [lo, hi].forEach((v, i) => svg.append(h('text', { x: X(v), y: Ht - 2, 'text-anchor': i ? 'end' : 'start', text: fmt(v) })));
    plot.replaceChildren(svg);
  });
  return plot;
}
// diverging horizontal bars around zero
function dbars(rows, M, fmt) {
  const plot = h('div', { class: 'plot' });
  onWidth(plot, (W) => {
    const narrow = W < 560, L = narrow ? 0 : 260, rh = narrow ? 44 : 32, Ht = rows.length * rh + 20, X = (v) => L + ((v + M) / (2 * M)) * (W - L - 10);
    const svg = svgEl(W, Ht, rows.map((r) => `${r[0]}: ${fmt(r[1])}`).join('. '));
    svg.append(h('line', { class: 'zero', x1: X(0), x2: X(0), y1: 0, y2: Ht - 16 }));
    rows.forEach(([l, v, c], i) => {
      const y = i * rh + (narrow ? 18 : 6);
      svg.append(h('text', { class: 't2', x: 0, y: narrow ? y - 4 : y + 13, text: l }));
      svg.append(h('rect', { x: Math.min(X(0), X(v)), y, width: Math.abs(X(v) - X(0)), height: 18, rx: 3, fill: `var(--${c || (v > 0 ? 'pos' : 'neg')})` }));
      svg.append(h('text', { class: 'v', x: X(v) + (v > 0 ? 6 : -6), y: y + 13.5, 'text-anchor': v > 0 ? 'start' : 'end', text: fmt(v) }));
    });
    [-M, 0, M].forEach((v, i) => svg.append(h('text', { x: X(v), y: Ht - 2, 'text-anchor': ['start', 'middle', 'end'][i], text: v === 0 ? '0' : sg(v, 0) })));
    plot.replaceChildren(svg);
  });
  return plot;
}

// ---------- §12 · developmental survivor bias ----------
FIG.survivor = (m) => {
  let sel = 'final';
  const box = h('div');
  const draw = () => box.replaceChildren(sel === 'final'
    ? hbars([['Qualifying episodes', 67.27, '67.27% missed', 'neg', '806,046 episodes'], ['Qualifying neuronal time', 37.66, '37.66% missed', 'neg', 'time spent qualifying']], 100, { unit: '%' })
    : hbars([['Lexical contrast 1', 64.57, '64.57%', 'neg'], ['Lexical contrast 2', 67.76, '67.76%', 'neg'], ['Lexical contrast 3', 68.25, '68.25%', 'neg'], ['Lexical contrast 4', 70.04, '70.04%', 'neg'], ['Copying', 65.32, '65.32%', 'neg'], ['Combined', 67.27, '67.27%', 'ink']], 100, { unit: '%' }));
  m.append(h('div', { class: 'inst' }, head('Measured', 'Selecting neurons at the final checkpoint', 'share of the history missed'),
    steps(m, ['Episodes and qualifying time', 'Each measurement'], (i) => { sel = i ? 'by' : 'final'; draw(); }).el, box));
};

// ---------- §13 · B7U439 across all 1,146 intervals ----------
FIG.b7u439 = async (m) => {
  const [{ data: D }, { data: C }] = await Promise.all([DATA.series('b7u439'), DATA.series('cadence')]);
  const plot = h('div', { class: 'plot' });
  const cad = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'B7U439 · deletion-cost excursions in every twenty-update interval', '30 fixed natural-language inputs'),
    plot, legend([['neg-soft', 'excursions in the interval'], ['neg', 'gone by the next checkpoint']]),
    h('div', { style: 'margin-top:26px' }, head('Measured', 'Missed by observation spacing', 'the same 11,167 and 13,355 excursions'), cad),
    h('div', { class: 'ctrl', style: 'margin-top:10px' }, h('a', { href: '#registry', class: 'follow', text: 'Open B7U439 in the registry', onclick: () => window.BCREG?.open({ m: 'b7u439', lo: 0, hi: 29052 }) }))));
  onWidth(plot, (W) => {
    const L = 34, R = 6, Ht = 150, top = 8, ph = 112, mx = Math.max(...D.map((d) => d[1])), X = (t) => L + (t / 29052) * (W - L - R), Y = (v) => top + ph - (v / mx) * ph;
    const svg = svgEl(W, Ht, `Per-interval excursions and disappearances for B7U439 across ${D.length} intervals; maximum ${mx} in one interval.`);
    svg.append(h('rect', { class: 'hole', x: X(0), y: top, width: X(29052) - X(0), height: ph }));
    D.forEach(([w]) => svg.append(h('rect', { x: X(w), y: top, width: Math.max(0.6, X(w + 20) - X(w)), height: ph, fill: 'var(--page)' })));
    const cols = {};
    D.forEach(([w, p, mi]) => { const c = Math.floor(X(w)); const e = cols[c] || (cols[c] = [0, 0]); e[0] = Math.max(e[0], p); e[1] = Math.max(e[1], mi); });
    Object.entries(cols).forEach(([c, [p, mi]]) => { svg.append(h('line', { x1: +c + 0.5, x2: +c + 0.5, y1: Y(0), y2: Y(p), stroke: 'var(--neg)', opacity: 0.3 })); if (mi) svg.append(h('line', { x1: +c + 0.5, x2: +c + 0.5, y1: Y(0), y2: Y(mi), stroke: 'var(--neg)' })); });
    svg.append(h('line', { class: 'base', x1: L, x2: W - R, y1: Y(0), y2: Y(0) }));
    [0, mx].forEach((v) => svg.append(h('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end', text: v })));
    [0, 10000, 20000, 29052].forEach((t, i) => svg.append(h('text', { x: X(t), y: Ht - 4, 'text-anchor': i ? (i === 3 ? 'end' : 'middle') : 'start', text: cm(t) })));
    svg.append(h('text', { x: W - R, y: 12, 'text-anchor': 'end', text: 'hatched: no released window · last window 29,020–29,040' }));
    plot.replaceChildren(svg);
  });
  onWidth(cad, (W) => {
    const grids = [1, 2, 4, 5, 10, 20], cases = [['B7_prior', 'neg', '30 inputs · 11,167'], ['B7_other', 'read', '34 inputs · 13,355']];
    const L = 44, R = 150, Ht = 170, top = 10, ph = 120, X = (g) => L + (grids.indexOf(g) / (grids.length - 1)) * (W - L - R), Y = (v) => top + ph - (v / 40) * ph;
    const svg = svgEl(W, Ht, 'Share of excursions missed at each observation spacing. ' + cases.map(([c, , l]) => `${l}: ` + grids.map((g) => { const r = C.find((x) => x.grid === g && x.case === c); return `${g}: ${(100 * r.missed / r.pos).toFixed(2)}%`; }).join(', ')).join('. '));
    [0, 10, 20, 30, 40].forEach((v) => { svg.append(h('line', { class: 'grid', x1: L, x2: W - R, y1: Y(v), y2: Y(v) })); svg.append(h('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end', text: `${v}%` })); });
    grids.forEach((g) => svg.append(h('text', { x: X(g), y: Ht - 6, 'text-anchor': 'middle', text: `every ${g}` })));
    cases.forEach(([c, col, l]) => {
      const pts = grids.map((g) => { const r = C.find((x) => x.grid === g && x.case === c); return [X(g), Y((100 * r.missed) / r.pos), r]; });
      svg.append(h('polyline', { points: pts.map((p) => p.slice(0, 2).join(',')).join(' '), fill: 'none', stroke: `var(--${col})`, 'stroke-width': 1.6 }));
      pts.forEach(([x, y]) => svg.append(h('circle', { cx: x, cy: y, r: 4, fill: `var(--${col})` })));
      const [x, y, r] = pts[pts.length - 1], dy = c === 'B7_prior' ? 30 : -14; svg.append(h('text', { class: 'v', x: x + 10, y: y + dy, style: `fill:var(--${col})`, text: `${cm(r.missed)} of ${cm(r.pos)}` }), h('text', { x: x + 10, y: y + dy + 14, text: l }));
    });
    cad.replaceChildren(svg);
  });
};

// ---------- §13 · a level versus a change ----------
FIG.levelchange = (m) => {
  m.append(h('div', { class: 'inst' }, head('Measured', 'Missed at checkpoints, by definition of the event', 'matched late-training observations'),
    hbars([['Peak activation level', 0.85, '0.85% of 126,922', 'ink-3', 'population sample'], ['Change in peak activation', 38.54, '38.54% of 5,330', 'neg', 'same sample'], ['B7U439 absolute activation change', 31.13, '31.13% of 771', 'neg'], ['B7U439 relative activation change', 28.71, '28.71% of 2,755', 'neg'], ['B7U439 deletion-cost change', 30.2, '30.20% of 4,808', 'pos']], 100, { unit: '%', lw: 250 })));
};

// ---------- §14 · stable accuracy, changing heads ----------
FIG.agreement = async (m) => {
  const { data: AG } = await DATA.series('agreement');
  const strip = h('div', { class: 'plot' });
  onWidth(strip, (W) => { const V = AG.visits, X = (t) => 10 + (t / 29052) * (W - 20), Ht = 58, svg = svgEl(W, Ht, `${V.length} competent visits: B14H10 led at every one; the final three heads recurred at ${V.filter((v) => v.sameTopThree).length}.`); svg.append(h('line', { class: 'base', x1: 10, x2: W - 10, y1: 24, y2: 24 })); V.forEach((v) => svg.append(h('rect', { x: X(v.t) - 1.5, y: 12, width: 3, height: 24, rx: 1, fill: v.sameTopThree ? 'var(--ink)' : 'var(--ink-4)' }, h('title', { text: `update ${cm(v.t)}: leader ${v.leader}${v.sameTopThree ? ' · final top three' : ''}` })))); [0, 29052].forEach((t, i) => svg.append(h('text', { x: X(t), y: Ht - 4, 'text-anchor': i ? 'end' : 'start', text: cm(t) }))); strip.replaceChildren(svg); });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Update 7,460 → update 29,052', 'each measurement on its own scale'),
    h('div', { class: 'split' }, h('div', {}, h('p', { class: 'lab', text: 'Agreement accuracy' }), dumb([['106 additional nouns', 98.58, 99.76, 'ink']], { lo: 95, hi: 100, fmt: (v) => `${v.toFixed(2)}%`, a: '7,460', b: '29,052', title: 'Agreement accuracy' })),
      h('div', {}, h('p', { class: 'lab', text: 'Exchange cost, logits' }), dumb([['B14H10', 3.232, 3.809, 'pos'], ['B13H7', 1.346, 1.07, 'neg']], { lo: 0, hi: 4, fmt: (v) => v.toFixed(3).replace(/\.000$/, ''), a: '7,460', b: '29,052', title: 'Exchange cost' }))),
    legend([['ink-3', 'update 7,460', true], ['ink', 'update 29,052', true]]),
    h('div', { style: 'margin-top:24px' }, head('Measured', '67 competent visits', 'B14H10 led at every visit · dark: the final three heads recurred'), strip)));
};

// ---------- §15 · three coordinates across blocks and saved states ----------
FIG.massive = async (m) => {
  const ids = ['coord315', 'coord343', 'coord270'];
  const sets = await Promise.all(ids.map((i) => DATA.series(i)));
  const D = sets.map((s) => s.data), T = D[0].t;
  let k = T.indexOf(24660); if (k < 0) k = T.length - 1;
  const grid = h('div', { class: 'plot' });
  const ro = readout(['Saved state', 'Coordinate 315', 'Coordinate 343', 'Coordinate 270']);
  const scr = scrubber({ min: 0, max: T.length - 1, value: k, label: 'Saved weight state', fmt: (i) => `update ${cm(T[i])}`, onChange: (i) => { k = i; draw(); }, ms: 40, typed: false });
  const stp = steps(m, ['Initialization', 'Early training', 'Middle of training', 'End of training'], () => {}, 0, { per: 0.6, progress: (p) => scr.set(Math.round(p * (T.length - 1)), 'scroll') });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Fraction of inputs above 100× background, by block', '1,248 saved weight states · 16 blocks · scroll to advance'), stp.el, grid, scr.el, ro.el,
    legend([['hair-2', 'no input above 100×'], ['rep', 'every input above 100× · shade is the fraction']])));
  let W = 900;
  function draw() {
    const L = 96, R = 8, rows = 3, bw = (W - L - R) / 16, rh = 34, Ht = rows * rh + 30;
    const svg = svgEl(W, Ht, `At update ${T[k]}: fraction of inputs over 100 times background, per block, for coordinates 315, 343 and 270.`);
    ids.forEach((id, r) => {
      svg.append(h('text', { class: 't2', x: 0, y: r * rh + 21, text: `Coordinate ${id.slice(5)}` }));
      for (let b = 0; b < 16; b++) { const v = D[r].blocks[b].over[k]; svg.append(h('rect', { x: L + b * bw + 1, y: r * rh + 4, width: bw - 2, height: rh - 8, rx: 3, fill: v > 0 ? 'var(--rep)' : 'var(--hair-2)', opacity: v > 0 ? 0.15 + 0.85 * v : 1 }, h('title', { text: `block ${b}: ${(100 * v).toFixed(1)}% of inputs above 100×; median ratio ${D[r].blocks[b].ratio[k]}×` }))); }
    });
    for (let b = 0; b < 16; b += 1) svg.append(h('text', { x: L + b * bw + bw / 2, y: Ht - 6, 'text-anchor': 'middle', style: b === 9 || b === 13 ? 'fill:var(--ink);font-weight:650' : '', text: b }));
    grid.replaceChildren(svg);
    ro.set(0, cm(T[k])); ids.forEach((id, r) => ro.set(r + 1, `${D[r].blocks[9].ratio[k].toFixed(1)}× at block 9`));
  }
  onWidth(grid, (w) => { W = w; draw(); });
  scr.set(k, 'init');
};

// ---------- §15 · coordinate 270, block 13: the background shrinks ----------
FIG.contraction = async (m) => {
  const { data: D } = await DATA.series('coord270');
  const B = D.blocks[13], T = D.t;
  const plot = h('div', { class: 'plot' });
  let k = T.indexOf(24660);
  const ro = readout(['Update', 'Median |activation|', 'Median background', 'Median ratio']);
  const scr = scrubber({ min: 0, max: T.length - 1, value: k, label: 'Saved weight state', fmt: (i) => `update ${cm(T[i])}`, onChange: (i) => { k = i; draw(); }, ms: 30, typed: false });
  const stp = steps(m, ['The signal grows', 'The background shrinks', 'The ratio crosses 100×'], () => {}, 0, { per: 0.6, progress: (p) => scr.set(Math.round(p * (T.length - 1)), 'scroll') });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Coordinate 270 at block 13, every saved state', 'aligned axes · scroll to advance'), stp.el, plot, scr.el, ro.el,
    h('div', { class: 'ctrl', style: 'margin-top:10px' }, h('a', { href: '#registry', class: 'follow', text: 'Open coordinate 270 in the registry', onclick: () => window.BCREG?.open({ m: 'coord270', b: 13, lo: 11240, hi: 29052, t: 24660 }) }))));
  let W = 900;
  function draw() {
    const L = 64, R = 10, ph = 84, gap = 40, rows = [['abs', 'Median |activation|', 'ink', false], ['scale', 'Median background', 'ink-3', false], ['ratio', 'Median ratio', 'rep', true]];
    const Ht = rows.length * (ph + gap) + 26, X = (t) => L + (t / 29052) * (W - L - R);
    const svg = svgEl(W, Ht, `Coordinate 270, block 13, at update ${T[k]}: median absolute activation ${B.abs[k]}, background ${B.scale[k]}, median ratio ${B.ratio[k]}.`);
    rows.forEach(([key, lab, col, isR], r) => {
      const top = r * (ph + gap) + 30, v = B[key].filter((x) => x != null), mx = isR ? Math.max(120, ...v) : Math.max(...v), Y = (x) => top + ph - (x / mx) * ph;
      svg.append(h('text', { class: 't2', x: L, y: top - 12, text: lab }));
      svg.append(h('line', { class: 'base', x1: L, x2: W - R, y1: Y(0), y2: Y(0) }));
      if (isR) { svg.append(h('line', { x1: L, x2: W - R, y1: Y(100), y2: Y(100), stroke: 'var(--rep)', 'stroke-dasharray': '4 3' })); svg.append(h('text', { x: L - 6, y: Y(100) + 4, 'text-anchor': 'end', style: 'fill:var(--rep)', text: '100×' })); }
      svg.append(h('text', { x: L - 6, y: Y(mx) + 8, 'text-anchor': 'end', text: cm(Math.round(mx)) }));
      const cols = {}; T.forEach((t, i) => { const x = B[key][i]; if (x == null) return; const c = Math.round(X(t)); const e = cols[c] || (cols[c] = [x, x]); e[0] = Math.min(e[0], x); e[1] = Math.max(e[1], x); });
      for (let i = 1; i < T.length; i++) if (T[i] - T[i - 1] > 20) svg.append(h('rect', { class: 'hole', x: X(T[i - 1]) + 1, y: top, width: Math.max(1, X(T[i]) - X(T[i - 1]) - 2), height: ph }));
      Object.entries(cols).forEach(([c, [a, b]]) => svg.append(h('line', { x1: +c, x2: +c, y1: Y(a), y2: Y(b) - 1.2, stroke: `var(--${col})`, 'stroke-width': 1.6 })));
      svg.append(h('circle', { cx: X(T[k]), cy: Y(B[key][k]), r: 5, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 2 }));
    });
    [11240, 24660].forEach((t) => svg.append(h('line', { x1: X(t), x2: X(t), y1: 6, y2: Ht - 18, stroke: 'var(--ink-4)', 'stroke-dasharray': '2 3' }), h('text', { x: X(t), y: Ht - 4, 'text-anchor': 'middle', class: 't2', text: cm(t) })));
    svg.append(h('line', { class: 'cur', x1: X(T[k]), x2: X(T[k]), y1: 6, y2: Ht - 18 }));
    plot.replaceChildren(svg);
    ro.set(0, cm(T[k])); ro.set(1, String(B.abs[k])); ro.set(2, String(B.scale[k])); ro.set(3, `${B.ratio[k]}×${B.ratio[k] >= 100 ? ' · over 100×' : ''}`);
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// ---------- §16 · opposed writers ----------
FIG.opposed = (m) => {
  let full = true;
  const plot = h('div', { class: 'plot' });
  const tbl = hbars([['4,300', 42 / 224, '42/224', 'ink'], ['9,500', 25 / 146, '25/146', 'ink'], ['14,000', 3 / 224, '3/224', 'ink'], ['19,000', 0, '0/224', 'ink'], ['25,000', 2 / 224, '2/224', 'ink']], 0.25, { lw: 90, axis: false });
  m.append(h('div', { class: 'inst' }, head('Measured', 'B5U1319 and B15U1367 at the final checkpoint', 'angle drawn from the measured cosine'),
    h('div', { class: 'split', style: 'align-items:center' }, h('div', {}, steps(m, ['All coordinates', 'Without the three massive coordinates'], (i) => { full = !i; if (plot.isConnected) draw(); }).el, plot),
      h('div', {}, h('p', { class: 'lab', text: 'Same sequence selected, both maxima at position zero' }), tbl)),
    h('div', { class: 'ctrl', style: 'margin-top:10px' }, h('button', { class: 'act', type: 'button', html: '<span>Open B5U1319’s writer</span><i>→</i>', onclick: (e) => BCQ.open('B5U1319', 29052, { measure: 'writer', from: e.currentTarget, back: 'Back to §16' }) }), h('button', { class: 'act', type: 'button', html: '<span>Open B15U1367</span><i>→</i>', onclick: (e) => BCQ.open('B15U1367', null, { from: e.currentTarget, back: 'Back to §16' }) }))));
  let W = 420;
  function draw() {
    const c = full ? -0.9712 : -0.8143, th = Math.acos(c), S = Math.min(W, 400), Ht = 210, cx = S / 2, cy = 120, r = 150;
    const svg = svgEl(S, Ht, `Two unit vectors at cosine ${c}, an angle of ${(th * 180 / Math.PI).toFixed(1)} degrees.`);
    const p1 = [cx + r * Math.cos(Math.PI / 2 - th / 2), cy - r * Math.sin(Math.PI / 2 - th / 2) * 0.55], p2 = [cx - r * Math.cos(Math.PI / 2 - th / 2), p1[1]];
    svg.append(h('defs', {}, ['pos', 'neg'].map((k) => h('marker', { id: `m${k}`, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, h('path', { d: 'M0,1L9,5L0,9z', fill: `var(--${k})` })))));
    const a1 = Math.atan2(cy - p1[1], p1[0] - cx), a2 = Math.atan2(cy - p2[1], p2[0] - cx);
    svg.append(h('path', { d: `M${cx + 40 * Math.cos(a1)},${cy - 40 * Math.sin(a1)} A40,40 0 0 0 ${cx + 40 * Math.cos(a2)},${cy - 40 * Math.sin(a2)}`, fill: 'none', stroke: 'var(--ink-4)' }));
    svg.append(h('line', { x1: cx, y1: cy, x2: p1[0], y2: p1[1], stroke: 'var(--pos)', 'stroke-width': 2.4, 'marker-end': 'url(#mpos)' }), h('line', { x1: cx, y1: cy, x2: p2[0], y2: p2[1], stroke: 'var(--neg)', 'stroke-width': 2.4, 'marker-end': 'url(#mneg)' }));
    svg.append(h('text', { class: 't', x: p1[0], y: p1[1] - 10, 'text-anchor': 'end', style: 'fill:var(--pos)', text: 'd B5U1319' }), h('text', { class: 't', x: p2[0], y: p2[1] - 10, style: 'fill:var(--neg)', text: 'd B15U1367' }));
    svg.append(h('text', { class: 'v', x: cx, y: cy + 34, 'text-anchor': 'middle', text: `cos = ${sg(c, 4)} · ${(th * 180 / Math.PI).toFixed(1)}°` }));
    plot.replaceChildren(svg);
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// ---------- §16 · cancellation develops ----------
FIG.cancel = (m) => {
  const R = [[1000, 39.3, 100.1], [4320, 70.2, 84.9], [9600, 95.3, 32.2], [19200, 97.2, 20.8], [29052, 98, 11.9]];
  const plot = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'B15U1367 and the incoming variation, three massive coordinates', 'five measured dates'), plot,
    legend([['ink', 'variation along the writer direction', true], ['pos', 'variation remaining after the focal write', true]])));
  onWidth(plot, (W) => {
    const L = 44, Rr = 60, Ht = 220, top = 12, ph = 170, X = (t) => L + (Math.log(t) - Math.log(1000)) / (Math.log(29052) - Math.log(1000)) * (W - L - Rr), Y = (v) => top + ph - (v / 105) * ph;
    const svg = svgEl(W, Ht, R.map((r) => `update ${r[0]}: ${r[1]}% along the writer, ${r[2]}% remaining`).join('. '));
    [0, 50, 100].forEach((v) => { svg.append(h('line', { class: 'grid', x1: L, x2: W - Rr, y1: Y(v), y2: Y(v) })); svg.append(h('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end', text: `${v}%` })); });
    [[1, 'ink'], [2, 'pos']].forEach(([k, c]) => {
      svg.append(h('polyline', { points: R.map((r) => `${X(r[0])},${Y(r[k])}`).join(' '), fill: 'none', stroke: `var(--${c})`, 'stroke-width': 1.4, 'stroke-dasharray': '3 3' }));
      R.forEach((r) => { svg.append(h('circle', { cx: X(r[0]), cy: Y(r[k]), r: 5, fill: `var(--${c})` })); svg.append(h('text', { class: 'v', x: X(r[0]) + 8, y: Y(r[k]) + (k === 1 ? -8 : 16), text: `${r[k]}%` })); });
    });
    R.forEach((r) => svg.append(h('text', { x: X(r[0]), y: Ht - 4, 'text-anchor': 'middle', text: cm(r[0]) })));
    svg.append(h('text', { x: W - Rr, y: Ht - 18, 'text-anchor': 'end', text: 'update · log scale' }));
    plot.replaceChildren(svg);
  });
};

// ---------- §17 · foreground, background, together ----------
FIG.perturb = (m) => {
  m.append(h('div', { class: 'inst' }, head('Measured', 'B15U1367 · projected response per unit dose', 'positive amplifies the disturbance, negative cancels it'),
    dbars([['Writer direction alone', 1.046], ['Accompanying background alone', -2.039], ['Both together', -0.994], ['Writer direction with shuffled background', -0.322]], 2.5, (v) => sg(v, 3)),
    legend([['pos', 'amplifies'], ['neg', 'cancels']])));
};

// ---------- §17 · the same response, opposite benefit ----------
FIG.rms = (m) => {
  let cond = 'orig';
  const out = h('div');
  const draw = () => {
    const resp = cond === 'orig' ? '−0.9926553' : '−0.9926550', ben = cond === 'orig' ? 0.0638 : -0.0505;
    out.replaceChildren(h('div', { class: 'split' },
      h('div', {}, h('p', { class: 'lab', text: 'Neuronal response' }), h('p', { style: 'font-size:34px;font-weight:700;letter-spacing:-.03em;margin:0;font-variant-numeric:tabular-nums;color:var(--neg)', text: resp }), h('p', { class: 'note', text: 'full precision' })),
      h('div', {}, h('p', { class: 'lab', text: 'Benefit of allowing the neuron to respond, nats' }), dbars([['Original edit', 0.0638], ['RMS-matched edit', -0.0505]].map(([l, v]) => [l, v, l === (cond === 'orig' ? 'Original edit' : 'RMS-matched edit') ? null : 'ink-4']), 0.08, (v) => sg(v, 4)))));
    void ben;
  };
  m.append(h('div', { class: 'inst' }, head('Measured', 'Two edits with an almost identical normalized input', null), steps(m, ['Original edit', 'RMS-matched edit'], (i) => { cond = i ? 'rms' : 'orig'; draw(); }).el, out));
};

// ---- js/figs-d.js
// ---------- §18 · two clocks in one neuron ----------
FIG.film = async (m) => {
  const { data: D } = await DATA.series('b15u1367');
  const N = 21, t0 = D.t0; let st = 0, cur = 4;
  const xl = h('button', { class: 'follow', type: 'button', onclick: (e) => BCQ.open('B15U1367', t0 + cur, { from: e.currentTarget, back: 'Back to §18' }) });
  const plot = h('div', { class: 'plot' });
  const ro = readout(['Update', 'Type I determinant', 'Type II determinant', 'Type III determinant', 'Type III deletion cost, nats']);
  const stp = steps(m, ['Orientation', 'Usefulness', 'The two-update lag'], (i) => { st = i; draw(); }, 0, { per: 0.6, progress: (p) => scr.set(t0 + Math.round(p * 20), 'scroll') });
  const scr = scrubber({ min: t0, max: t0 + 20, value: t0 + cur, label: 'Optimizer update', fmt: (v) => `update ${cm(v)}`, onChange: (v) => { cur = v - t0; draw(); }, ms: 300 });
  m.append(h('div', { class: 'inst' }, head('Measured', 'When did the neuron start helping the prediction?', 'B15U1367 · negative determinant: orientation reverses · negative cost: deletion helps'), h('div', { class: 'ctrl', style: 'justify-content:space-between' }, stp.el, h('span', {}, h('a', { href: '#registry', class: 'follow', text: 'Registry', onclick: () => window.BCREG?.open({ m: 'b15u1367', lo: 22320, hi: 22340, t: t0 + cur }) }), ' · ', xl)),
    plot, scr.el, ro.el, legend([['pos', 'positive'], ['neg', 'negative']])));
  let W = 960;
  function draw() {
    xl.textContent = `Open B15U1367 at update ${cm(t0 + cur)} →`;
    const narrow = W < 600, L = narrow ? 58 : 150, R = 10, X = (k) => L + (k + 0.5) * ((W - L - R) / N), cw = (W - L - R) / N;
    const rows = [['Type I', D.det[0], 'determinant'], ['Type II', D.det[1], 'determinant'], ['Type III', D.det[2], 'determinant'], ['Type III', D.cost3, 'deletion cost, nats']];
    const rh = narrow ? 56 : 50, gap = 16, top = 20, Ht = top + rows.length * rh + gap + 30;
    const svg = svgEl(W, Ht, 'Determinants of B15U1367 for three starting-token types and the type III deletion cost at updates 22,320 to 22,340.');
    svg.append(h('rect', { x: X(cur) - cw / 2 + 1, y: 4, width: cw - 2, height: Ht - 30, rx: 5, fill: 'var(--hair-2)' }));
    if (st === 2) [[2, 0, 2, 'types I · II'], [4, 2, 3, 'type III'], [6, 3, 4, 'cost, type III']].forEach(([k, r0, r1, t]) => { const yA = top + r0 * rh + (r0 === 3 ? gap : 0), yB = top + r1 * rh + (r1 >= 3 ? gap : 0); svg.append(h('rect', { x: X(k) - cw / 2 + 1, y: yA, width: cw - 2, height: yB - yA, rx: 5, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.2 })); if (!narrow) svg.append(h('text', { class: 'v', x: X(k) + cw / 2 + 4, y: yA + 12, style: 'font-size:10.5px', text: t })); });
    svg.append(h('text', { class: 'lab', x: narrow ? 0 : 0, y: 14, style: 'font-size:10.5px;letter-spacing:.1em;fill:var(--ink-3)', text: 'ORIENTATION' }));
    rows.forEach(([lab, vals, unit], r) => {
      const y0 = top + r * rh + (r === 3 ? gap : 0), mid = y0 + rh / 2 - 4, M = r === 3 ? 1.8 : 1.2, Y = (v) => mid - (v / M) * (rh / 2 - 8);
      if (r === 3) svg.append(h('text', { class: 'lab', x: 0, y: y0 - 6, style: 'font-size:10.5px;letter-spacing:.1em;fill:var(--ink-3)', text: 'USEFULNESS' }));
      const off = r === 3 && st === 0;
      svg.append(h('text', { class: 't2', x: 0, y: mid - 2, text: lab })); svg.append(h('text', { x: 0, y: mid + 13, style: 'font-size:10.5px', text: narrow ? (r === 3 ? 'cost' : 'det.') : unit }));
      svg.append(h('line', { class: 'zero', x1: L, x2: W - R, y1: mid, y2: mid }));
      vals.forEach((v, k) => {
        if (off) { svg.append(h('rect', { class: 'hole', x: X(k) - cw * 0.3, y: mid - (rh / 2 - 8), width: cw * 0.6, height: rh - 16, rx: 2 })); return; }
        const bw = Math.min(cw * 0.6, 18);
        svg.append(h('rect', { x: X(k) - bw / 2, y: Math.min(mid, Y(v)), width: bw, height: Math.max(1.5, Math.abs(Y(v) - mid)), rx: 2, fill: v > 0 ? 'var(--pos)' : 'var(--neg)', opacity: k === cur ? 1 : 0.78 }));
      });
    });
    const yAx = Ht - 8;
    (narrow ? [0, 20] : [0, 2, 4, 6, 10, 15, 20]).forEach((k) => svg.append(h('text', { x: X(k), y: yAx, 'text-anchor': narrow ? (k ? 'end' : 'start') : 'middle', class: st === 2 && [2, 4, 6].includes(k) ? 't' : '', text: cm(t0 + k) })));
    const pick = (e) => { const b = svg.getBoundingClientRect(); const k = Math.floor((((e.clientX - b.left) / b.width) * W - L) / cw); if (k >= 0 && k < N) scr.set(t0 + k, 'user'); };
    svg.addEventListener('pointerdown', pick);
    plot.replaceChildren(svg);
    ro.set(0, cm(t0 + cur)); D.det.forEach((s, i) => ro.set(i + 1, sg(s[cur], 3), signCls(s[cur])));
    if (st === 0) ro.set(4, 'revealed in step 2', 'na'); else ro.set(4, sg(D.cost3[cur], 3), signCls(D.cost3[cur]));
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// ---------- Figure 2 · the sign heatmap, with the values behind it ----------
FIG.fig2 = async (m) => {
  const { data: D } = await DATA.series('heatmap');
  const order = [[1, 314], [1, 399], [2, 1205], [2, 370], [5, 1319], [5, 1338]], dates = [1300, 12140, 15420, 22800];
  const grid = h('div', { class: 'plot' }), info = readout(['Neuron', 'Update', 'Observational slope', 'Local response']);
  let mag = false;
  const key = h('div', { class: 'f2key' }, h('span', { class: 'f2k', html: '<i style="background:var(--pos)">+</i><i style="background:var(--neg)">−</i>' }), h('span', { text: 'left: observational slope · right: local response · red positive, blue negative' }));
  const stp = steps(m, ['Signs', 'Signs and magnitude'], (i) => { mag = !!i; grid.dispatchEvent(new Event('mag')); });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Six neurons at four dates', 'before an effect floor'), stp.el, key, grid, info.el));
  let sel = [2, 1205, 12140]; const outlines = new Map();
  const select = (b, u, t) => { sel = [b, u, t]; outlines.forEach((r, k) => r.setAttribute('opacity', k === `${b}-${u}-${t}` ? 1 : 0)); const d = D.find((r) => r.block === b && r.unit === u && r.t === t); info.set(0, `B${b}U${u}`); info.set(1, cm(t)); info.set(2, sg(d.obs, 4), signCls(d.obs)); info.set(3, sg(d.local, 4), signCls(d.local)); };
  onWidth(grid, (W) => {
    const L = 96, cw = Math.min(150, (W - L) / 4), ch = 40, Ht = order.length * (ch + 6) + 34;
    const svg = svgEl(Math.min(W, L + cw * 4), Ht, 'Signs of the observational slope and local response for six neurons at four dates; focus a cell for its values.');
    outlines.clear();
    dates.forEach((t, j) => svg.append(h('text', { class: 't2', x: L + j * cw + cw / 2, y: 14, 'text-anchor': 'middle', text: cm(t) })));
    order.forEach(([b, u], i) => {
      const y = 24 + i * (ch + 6);
      svg.append(h('text', { class: 't2', x: 0, y: y + ch / 2 + 4, text: `B${b}U${u}` }));
      dates.forEach((t, j) => {
        const d = D.find((r) => r.block === b && r.unit === u && r.t === t); const x = L + j * cw + 4, w = (cw - 8) / 2;
        const g = h('g', { tabindex: 0, role: 'button', 'aria-label': `B${b}U${u} at ${t}: observational ${sg(d.obs, 4)}, local ${sg(d.local, 4)}`, style: 'cursor:pointer;outline:none' });
        [[d.obs, 0], [d.local, 1]].forEach(([v, s]) => { g.append(h('rect', { class: 'f2c', 'data-v': v, x: x + s * w, y, width: w - 1, height: ch, fill: v > 0 ? 'var(--pos)' : v < 0 ? 'var(--neg)' : 'var(--hair)', opacity: mag ? 0.3 + 0.7 * Math.min(1, Math.log10(1 + Math.abs(v) * 100) / 2.5) : 0.9 })); g.append(h('text', { x: x + s * w + w / 2, y: y + ch / 2 + 5, 'text-anchor': 'middle', style: 'fill:#fff;font-size:14px;font-weight:700;pointer-events:none', text: v > 0 ? '+' : v < 0 ? MINUS : '0' })); });
        const o = h('rect', { x: x - 2, y: y - 2, width: 2 * w + 3, height: ch + 4, rx: 4, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, opacity: 0 });
        g.append(o); outlines.set(`${b}-${u}-${t}`, o);
        const pk = () => select(b, u, t);
        g.addEventListener('click', pk); g.addEventListener('focus', pk); g.addEventListener('mouseenter', pk);
        svg.append(g);
      });
    });
    svg.append(h('text', { x: L, y: Ht - 4, text: 'six neurons × four dates · focus a cell for both values' }));
    grid.replaceChildren(svg); select(...sel);
  });
  grid.addEventListener('mag', () => grid.querySelectorAll('.f2c').forEach((r) => { const v = +r.dataset.v; r.setAttribute('opacity', mag ? 0.3 + 0.7 * Math.min(1, Math.log10(1 + Math.abs(v) * 100) / 2.5) : 0.9); }));
};

// ---------- §19 · B5U1338 at 11,280 ----------
FIG.waterfall = (m) => {
  const cmp = h('div', { class: 'plot' }), plot = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'B5U1338 · change in mean signed write, 11,280 → 11,281', null),
    h('p', { class: 'lab', text: 'Current-gradient comparison · not part of the sum' }), cmp,
    h('p', { class: 'lab', style: 'margin-top:18px', text: 'The realized change, term by term' }), plot,
    legend([['pos', 'increase'], ['neg', 'decrease'], ['ink', 'realized change'], ['ink-4', 'current-gradient comparison']])));
  const draw = (box, steps, W, ghost) => {
    const narrow = W < 600, L = narrow ? 0 : 230, R = 70, rh = narrow ? 46 : 34, Ht = steps.length * rh + 26, lo = -0.45, hi = 1.0, X = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R);
    const svg = svgEl(W, Ht, steps.map((s) => `${s[0]} ${sg(s[1], 4)}`).join('; '));
    svg.append(h('line', { class: 'zero', x1: X(0), x2: X(0), y1: 0, y2: Ht - 18 }));
    let acc = 0;
    steps.forEach(([lab, v, kind], i) => {
      const y = i * rh + (narrow ? 18 : 6), a = kind ? 0 : acc, b = kind ? v : acc + v;
      svg.append(h('text', { class: kind === 'total' ? 't' : 't2', x: 0, y: narrow ? y - 4 : y + 13, text: lab }));
      svg.append(h('rect', { x: X(Math.min(a, b)), y, width: Math.max(1.5, Math.abs(X(b) - X(a))), height: 18, rx: 2, fill: ghost ? 'var(--ink-4)' : kind === 'total' ? 'var(--ink)' : v > 0 ? 'var(--pos)' : 'var(--neg)' }));
      svg.append(h('text', { class: 'v', x: X(Math.max(a, b)) + 6, y: y + 13.5, text: sg(v, 4) }));
      if (!kind && i < steps.length - 2) svg.append(h('line', { x1: X(b), x2: X(b), y1: y + 18, y2: y + rh, stroke: 'var(--ink-4)', 'stroke-dasharray': '2 2' }));
      if (!kind) acc = b;
    });
    [-0.4, 0, 0.5, 1].forEach((v) => svg.append(h('text', { x: X(v), y: Ht - 2, 'text-anchor': 'middle', text: v === 0 ? '0' : sg(v, 1) })));
    box.replaceChildren(svg);
  };
  onWidth(cmp, (W) => draw(cmp, [['Current gradient contribution', 0.617, 'free']], W, true));
  onWidth(plot, (W) => draw(plot, [['Actual local parameter update', -0.3402], ['Changed upstream input', 0.8367], ['Normalization gain', 0.0925], ['Interaction', -0.0013], ['Realized change', 0.5876, 'total']], W));
};

// ---------- §20 · exposure times gain ----------
FIG.exposure = (m) => {
  let e = 0.8, g = 0.25;
  const plot = h('div', { class: 'plot' });
  const ro = readout(['Error exposure (dᵢᵀδ)²', 'Local gain ‖∇ₓaᵢ‖²', '‖cᵢ‖²']);
  const sE = h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: e, 'aria-label': 'Error exposure' }), sG = h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: g, 'aria-label': 'Local gain' });
  sE.oninput = () => { e = +sE.value; draw(); }; sG.oninput = () => { g = +sG.value; draw(); };
  m.append(h('div', { class: 'inst' }, head('Illustration', 'Upstream gradient energy is exposure × gain', 'One neuronal use · illustrative values'),
    h('div', { class: 'split', style: 'align-items:center' }, plot, h('div', {}, h('label', { class: 'lab', text: 'Error exposure' }), sE, h('label', { class: 'lab', style: 'display:block;margin-top:12px', text: 'Local gain' }), sG, ro.el))));
  let W = 420;
  function draw() {
    const S = Math.min(W, 340), Ht = S, pad = 30, X = (v) => pad + v * (S - pad - 6), Y = (v) => Ht - pad - v * (Ht - pad - 6);
    const svg = svgEl(S, Ht, `Exposure ${e.toFixed(2)}, gain ${g.toFixed(2)}, energy ${(e * g).toFixed(3)}.`);
    svg.append(h('rect', { x: X(0), y: Y(1), width: X(1) - X(0), height: Y(0) - Y(1), fill: 'var(--hair-2)' }));
    svg.append(h('rect', { x: X(0), y: Y(g), width: X(e) - X(0), height: Y(0) - Y(g), fill: 'var(--read)', opacity: 0.55 }));
    svg.append(h('text', { x: S - 6, y: Ht - 8, 'text-anchor': 'end', text: 'exposure →' }), h('text', { x: pad + 4, y: 14, text: '↑ gain' }));
    plot.replaceChildren(svg);
    ro.set(0, e.toFixed(2)); ro.set(1, g.toFixed(2)); ro.set(2, (e * g).toFixed(3));
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// ---------- §20 · query/key and value associations ----------
FIG.assoc = (m) => {
  const R = [['Reference, update 160', 0.333, 0.351], ['Reference, update 640', 0.501, -0.067], ['Reference, update 23,760', 0.467, -0.204], ['Public 60M endpoint', 0.442, -0.238], ['Public 90M endpoint', 0.417, 0.063], ['Public 150M endpoint', 0.333, 0.179]];
  const plot = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Rank correlations, paired by model state', 'random unit signals'), plot, legend([['ink', 'query and key association', true], ['rep', 'value association', true]])));
  onWidth(plot, (W) => {
    const narrow = W < 600, L = narrow ? 0 : 200, Rr = 50, rh = narrow ? 46 : 34, Ht = R.length * rh + 30, lo = -0.3, hi = 0.6, X = (v) => L + ((v - lo) / (hi - lo)) * (W - L - Rr);
    const svg = svgEl(W, Ht, R.map((r) => `${r[0]}: query and key ${sg(r[1], 3)}, value ${sg(r[2], 3)}`).join('. '));
    svg.append(h('line', { class: 'zero', x1: X(0), x2: X(0), y1: 0, y2: Ht - 20 }));
    R.forEach(([l, qk, v], i) => {
      const y = i * rh + (narrow ? 24 : 14) + (i >= 3 ? 8 : 0);
      svg.append(h('text', { class: 't2', x: 0, y: narrow ? y - 10 : y + 4, text: l }));
      svg.append(h('line', { x1: X(v), x2: X(qk), y1: y, y2: y, stroke: 'var(--ink-4)', 'stroke-width': 2 }));
      svg.append(h('circle', { cx: X(qk), cy: y, r: 6, fill: 'var(--ink)' }), h('circle', { cx: X(v), cy: y, r: 6, fill: 'var(--rep)' }));
      svg.append(h('text', { class: 'v', x: X(Math.max(qk, v)) + 10, y: y + 4, text: sg(qk, 3) }), h('text', { class: 'v', x: X(Math.min(qk, v)) - 10, y: y + 4, 'text-anchor': 'end', style: 'fill:var(--rep)', text: sg(v, 3) }));
    });
    [lo, 0, 0.3, hi].forEach((v) => svg.append(h('text', { x: X(v), y: Ht - 4, 'text-anchor': 'middle', text: v === 0 ? '0' : sg(v, 1) })));
    plot.replaceChildren(svg);
  });
};

// ---------- §21 · an unchanged total ----------
FIG.binding = (m) => {
  const V = { end: [-0.72332, -0.4591], every: [-0.39254, -0.78988] }; const TOT = -1.18242;
  let s = 'end';
  const bar = h('div', { style: 'position:relative;height:96px;margin:18px 0 6px' });
  const tbl = h('div', { class: 'readout', style: '--n:3' });
  const stp = steps(m, ['Two endpoints', 'Every 20 updates'], (i) => { s = i ? 'every' : 'end'; draw(); });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Entity-binding input, updates 6,080 → 6,160', 'margin change, logits'), h('div', { class: 'ctrl' }, stp.el), bar, tbl,
    legend([['rep', 'representation contribution'], ['read', 'vocabulary readout contribution'], ['ink', 'total margin change']])));
  const segR = h('div', { style: 'position:absolute;top:28px;height:34px;background:var(--rep);border-radius:4px 0 0 4px;transition:width .7s var(--ease), left .7s var(--ease)' });
  const segV = h('div', { style: 'position:absolute;top:28px;height:34px;background:var(--read);border-radius:0 4px 4px 0;transition:width .7s var(--ease), left .7s var(--ease)' });
  const totL = h('div', { style: 'position:absolute;top:14px;height:62px;width:2px;background:var(--ink);left:0' });
  const zero = h('div', { style: 'position:absolute;top:14px;height:62px;width:1px;background:var(--ink-4);right:0' });
  const labR = h('div', { class: 'v', style: 'position:absolute;top:68px;font-size:13px;font-weight:650;color:var(--rep);transition:left .7s var(--ease);font-variant-numeric:tabular-nums' });
  const labV = h('div', { class: 'v', style: 'position:absolute;top:68px;font-size:13px;font-weight:650;color:var(--read);transition:left .7s var(--ease);font-variant-numeric:tabular-nums' });
  const labT = h('div', { style: 'position:absolute;top:-6px;left:0;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums', text: `total ${sg(TOT, 5)}` });
  const labZ = h('div', { style: 'position:absolute;top:-6px;right:0;font-size:12px;color:var(--ink-3)', text: '0' });
  bar.append(segR, segV, totL, zero, labR, labV, labT, labZ);
  function draw() {
    const [r, v] = V[s], f = (x) => `${(Math.abs(x) / Math.abs(TOT)) * 100}%`;
    // the bar runs from the total (left) to zero (right): readout nearest zero, then representation
    segV.style.left = `calc(100% - ${f(v)})`; segV.style.width = f(v);
    segR.style.left = '0%'; segR.style.width = f(r);
    labR.style.left = `calc(${(Math.abs(r) / Math.abs(TOT)) * 50}% - 30px)`; labR.textContent = sg(r, 5);
    labV.style.left = `calc(100% - ${(Math.abs(v) / Math.abs(TOT)) * 50}% - 30px)`; labV.textContent = sg(v, 5);
    tbl.replaceChildren(...[['Representation', r], ['Vocabulary readout', v], ['Total margin change', TOT]].map(([k, x], i) => h('div', {}, h('span', { class: 'k', text: k }), h('span', { class: 'x', style: `color:var(--${['rep', 'read', 'ink'][i]})`, text: sg(x, 5) }))));
  }
  draw();
};

// ---------- §22 · prediction, certification, and the 46 bytes ----------
FIG.certify = async (m) => {
  const { data: C } = await DATA.series('credit');
  const funnel = hbars([['Actual attribution reversals', 2004, '2,004', 'ink'], ['Predicted reversals', 1778, '1,778', 'amber', '1,767 correct · 11 not'], ['Correct predictions', 1767, '1,767 · recall 88.17%', 'amber'], ['Certified, supplementary projections', 1999, '1,999 of 2,004', 'rep']], 2004, { lw: 240 });
  const bytes = h('div', { class: 'plot' });
  const six = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Six intervals · 98,304 neuron-input combinations each', 'prediction and certification are separate methods'), funnel,
    h('div', { style: 'margin-top:26px' }, head('Record', '46 additional bytes per neuron per interval', '38 signed eight-bit values and two FP32 scales'), bytes),
    h('div', { style: 'margin-top:26px' }, head('Measured', 'By interval', 'starting update'), six, legend([['ink', 'reversals'], ['amber', 'predicted'], ['rep', 'certified']])),
    h('p', { class: 'note', text: 'Six-interval analysis only. The twelve-interval follow-up is a separate analysis, reported in the text below; it is not drawn here.' })));
  onWidth(bytes, (W) => {
    const n = 38, cw = Math.min(16, (W - 120) / (n + 8)), Ht = 64, svg = svgEl(W, Ht, '38 one-byte values and two four-byte scales: 46 bytes.');
    for (let i = 0; i < n; i++) svg.append(h('rect', { x: i * (cw + 2), y: 10, width: cw, height: 26, rx: 2, fill: 'var(--read)', opacity: 0.75 }));
    for (let i = 0; i < 2; i++) svg.append(h('rect', { x: n * (cw + 2) + 8 + i * (4 * cw + 6), y: 10, width: 4 * cw, height: 26, rx: 2, fill: 'var(--ink)' }));
    svg.append(h('text', { x: 0, y: 54, text: '38 × int8 = 38 bytes' }), h('text', { x: n * (cw + 2) + 8, y: 54, text: '2 × FP32 = 8 bytes' }));
    svg.append(h('text', { class: 'v', x: n * (cw + 2) + 8 + 2 * (4 * cw + 6) + 8, y: 28, text: '= 46 bytes' }));
    bytes.replaceChildren(svg);
  });
  onWidth(six, (W) => {
    const L = 58, R = 40, rh = 30, Ht = C.length * rh + 20, X = (v) => L + (v / 500) * (W - L - R);
    const svg = svgEl(W, Ht, C.map((c) => `${c.k}: ${c.rev} reversals, ${c.pred} predicted, ${c.cert} certified`).join('. '));
    C.forEach((c, i) => { const y = i * rh + 4; svg.append(h('text', { x: L - 8, y: y + 14, 'text-anchor': 'end', text: cm(c.k) }));
      [['rev', 'ink'], ['pred', 'amber'], ['cert', 'rep']].forEach(([k, col], j) => svg.append(h('rect', { x: L, y: y + j * 7, width: X(c[k]) - L, height: 5, rx: 2, fill: `var(--${col})` })));
      svg.append(h('text', { x: X(c.rev) + 6, y: y + 12, text: c.rev })); });
    [0, 250, 500].forEach((v) => svg.append(h('text', { x: X(v), y: Ht - 2, 'text-anchor': 'middle', text: v })));
    six.replaceChildren(svg);
  });
};

// ---------- §23 · what compression preserves ----------
FIG.compress = async (m) => {
  const { data: C } = await DATA.series('compression');
  const prec = C.filter((r) => /FP|bit/.test(r.record)), summ = C.filter((r) => !/FP|bit/.test(r.record)), tot = C[0].exact;
  m.append(h('div', { class: 'inst' }, head('Measured', 'Copying episodes recovered exactly', `neuron, sign and both boundaries · of ${cm(tot)} episodes`),
    h('p', { class: 'lab', text: 'Precision of the stored products' }), hbars(prec.map((r) => [r.record, r.exact, `${cm(r.exact)} · roster ${r.roster == null ? 'not measured' : `${(100 * r.roster).toFixed(2)}%`}`, 'rep']), tot, { lw: 120 }),
    h('p', { class: 'lab', style: 'margin-top:18px', text: 'Alternative summaries · not points on a bit-depth curve' }), hbars(summ.map((r) => [r.record, r.exact, cm(r.exact), 'read']), tot, { lw: 200 })));
};

// ---------- §24 · bare and instrumented service rates ----------
FIG.throughput = (m) => {
  const R = [['Strict Reference', 175440, 124633, '71.05%'], ['Optimized Reference', 216211, 143774, '66.50%']];
  const plot = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Service benchmark · tokens per second', 'retention relative to each trainer’s own bare rate'), plot, legend([['ink-4', 'bare'], ['ink', 'instrumented']])));
  onWidth(plot, (W) => {
    const narrow = W < 600, L = narrow ? 0 : 170, Rr = 120, rh = narrow ? 70 : 56, Ht = R.length * rh + 22, X = (v) => L + (v / 280000) * (W - L - Rr);
    const svg = svgEl(W, Ht, R.map((r) => `${r[0]}: bare ${r[1]}, instrumented ${r[2]}, ${r[3]} retained`).join('. '));
    R.forEach(([l, a, b, ret], i) => { const y = i * rh + (narrow ? 22 : 8);
      svg.append(h('text', { class: 't2', x: 0, y: narrow ? y - 6 : y + 18, text: l }));
      svg.append(h('rect', { x: X(0), y, width: X(a) - X(0), height: 16, rx: 3, fill: 'var(--ink-4)' }), h('text', { class: 'v', x: X(a) + 6, y: y + 12, text: cm(a) }));
      svg.append(h('rect', { x: X(0), y: y + 20, width: X(b) - X(0), height: 16, rx: 3, fill: 'var(--ink)' }), h('text', { class: 'v', x: X(b) + 6, y: y + 32, text: `${cm(b)} · ${ret} retained` })); });
    [0, 140000, 280000].forEach((v) => svg.append(h('text', { x: X(v), y: Ht - 2, 'text-anchor': 'middle', text: cm(v) })));
    plot.replaceChildren(svg);
  });
};

// ---- js/history.js
// ---------- one neuron's history: any address, every optimizer state ----------
// Rows come one at a time from the local review adapter (), never from a static copy.
// 200: 29,053 little-endian float32 slots, index = optimizer state. 204: the address is outside
// the display atlas. Anything else is a load failure, and says so. Nonfinite slots are states
// without a displayed value: the line breaks there and nothing is interpolated or zeroed.
const HIST = (() => {
  const N = 29053, T = N - 1, MAXROWS = 24;
  const STAT = 'Weighted mean signed SwiGLU activation at 64 fixed natural-language positions';
  let cov = null;
  // the public edition never calls the review adapter: it carries B14U639's history only (data/rows/)
  const PUBLIC_ROWS = new Set(['B14U639']);
  const coverage = () => BC_PUBLIC ? Promise.resolve(null) : cov || (cov = fetch('', { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((c) => { if (c.rows?.length !== 16 || c.rows.some((r) => r.length !== 1536)) throw new Error('unexpected coverage'); return c; })
    .catch((e) => { cov = null; throw e; }));
  const cache = new Map();
  function summarize(v) {
    let n = 0, mn = Infinity, mx = -Infinity, gaps = [], g0 = -1;
    for (let t = 0; t < N; t++) {
      const x = v[t];
      if (Number.isFinite(x)) { n++; if (x < mn) mn = x; if (x > mx) mx = x; if (g0 >= 0) { gaps.push([g0, t - 1]); g0 = -1; } }
      else if (g0 < 0) g0 = t;
    }
    if (g0 >= 0) gaps.push([g0, T]);
    return { n, mn, mx, gaps };
  }
  async function row(a, signal) {
    if (cache.has(a)) { const v = cache.get(a); cache.delete(a); cache.set(a, v); return v; }
    if (BC_PUBLIC && !PUBLIC_ROWS.has(a)) return { status: 'unpublished' };
    const r = await fetch(BC_PUBLIC ? `data/rows/${a}.bin` : ``, { signal, cache: BC_PUBLIC ? 'default' : 'no-store' });
    let out;
    if (r.status === 204) out = { status: 'excluded' };
    else if (r.status === 200) {
      const buf = await r.arrayBuffer();
      if (buf.byteLength !== N * 4) throw new Error(`unexpected length ${buf.byteLength}`);
      const dv = new DataView(buf), v = new Float32Array(N);
      for (let t = 0; t < N; t++) v[t] = dv.getFloat32(t * 4, true);
      out = { status: 'ok', v, ...summarize(v) };
    } else throw new Error(`HTTP ${r.status}`);
    cache.set(a, out); if (cache.size > MAXROWS) cache.delete(cache.keys().next().value);
    return out;
  }
  const tickV = (v, step) => { const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9)); return `${v < 0 ? MINUS : '+'}${Math.abs(v).toFixed(d)}`; };
  const fmtV = (x) => (x === 0 ? '0' : `${x < 0 ? MINUS : '+'}${Math.abs(x).toPrecision(4)}`);
  const hatch = (g, col) => { const k = document.createElement('canvas'); k.width = k.height = 6; const x = k.getContext('2d'); x.strokeStyle = col; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 6); x.lineTo(6, 0); x.stroke(); return g.createPattern(k, 'repeat'); };
  const nice = (span, n) => { const r = span / n, p = Math.pow(10, Math.floor(Math.log10(r))), k = r / p; return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p; };

  // ---- the plot: canvas, min/max per pixel column, open gaps, hover, drag to zoom ----
  function plot(host, R, opts = {}) {
    const st = { lo: 0, hi: T, cur: null, hover: null, drag: null, ...(opts.view ? { lo: opts.view[0], hi: opts.view[1] } : {}) };
    if (opts.cursor != null && Number.isFinite(opts.cursor)) st.cur = Math.max(0, Math.min(T, opts.cursor));
    const cv = h('canvas', { class: 'hist-cv', tabindex: 0, role: 'img' });
    const read = h('p', { class: 'hist-read', 'aria-live': 'polite' });
    const full = h('button', { class: 'btn hist-full', type: 'button', text: 'Whole run', hidden: true, onclick: () => { st.lo = 0; st.hi = T; changed(); } });
    const wrap = h('div', { class: 'hist-plot' }, cv);
    const el = h('div', { class: 'hist' }, h('div', { class: 'hist-top' }, read, full), wrap);
    host.replaceChildren(el);
    let W = 600, H = 240, dpr = 1;
    const L = () => (W < 480 ? 46 : 58), Rm = 10, TOP = 12, BOT = 26;
    const X = (t) => L() + ((t - st.lo) / Math.max(1, st.hi - st.lo)) * (W - L() - Rm);
    const tAt = (x) => Math.round(st.lo + ((x - L()) / (W - L() - Rm)) * (st.hi - st.lo));
    const gapAt = (t) => R.gaps.find(([a, b]) => t >= a && t <= b);
    function range() {
      let mn = Infinity, mx = -Infinity;
      for (let t = Math.max(0, Math.floor(st.lo)); t <= Math.min(T, Math.ceil(st.hi)); t++) { const x = R.v[t]; if (Number.isFinite(x)) { if (x < mn) mn = x; if (x > mx) mx = x; } }
      if (mn === Infinity) { mn = R.mn; mx = R.mx; }
      mn = Math.min(0, mn); mx = Math.max(0, mx); if (mx - mn < 1e-9) { mx += 1e-3; mn -= 1e-3; }
      const pad = (mx - mn) * 0.08; return [mn - (mn < 0 ? pad : 0), mx + (mx > 0 ? pad : 0)];
    }
    function draw() {
      const r = wrap.getBoundingClientRect(); W = Math.max(280, Math.round(r.width)); H = W < 480 ? 210 : 250; dpr = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`; }
      const g = cv.getContext('2d'), c = cssOf(cv); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const [mn, mx] = range(), ph = H - TOP - BOT, Y = (v) => TOP + ph - ((v - mn) / (mx - mn)) * ph, l = L(), pw = W - l - Rm;
      g.font = `11px "BC Text", system-ui, sans-serif`;
      // sign bands: above zero and below zero, labelled, not only coloured
      g.fillStyle = c('--pos-wash'); g.fillRect(l, TOP, pw, Y(0) - TOP);
      g.fillStyle = c('--neg-wash'); g.fillRect(l, Y(0), pw, TOP + ph - Y(0));
      // gaps: hatched, never a value
      g.save(); g.beginPath(); g.rect(l, TOP, pw, ph); g.clip();
      const hp = hatch(g, c('--ink-4')); g.globalAlpha = 0.55;
      for (const [a, b] of R.gaps) { if (b < st.lo || a > st.hi) continue; const x0 = X(a - 0.5), x1 = X(b + 0.5); g.fillStyle = c('--paper'); g.fillRect(x0, TOP, Math.max(1, x1 - x0), ph); g.fillStyle = hp; g.fillRect(x0, TOP, Math.max(1, x1 - x0), ph); }
      g.globalAlpha = 1;
      g.restore();
      // y grid
      const step = nice(mx - mn, 4);
      g.strokeStyle = c('--hair'); g.lineWidth = 1; g.fillStyle = c('--ink-3'); g.textAlign = 'right';
      for (let v = Math.ceil(mn / step) * step; v <= mx + 1e-12; v += step) { const y = Math.round(Y(v)) + 0.5; if (Math.abs(v) > step / 1e6) { g.beginPath(); g.moveTo(l, y); g.lineTo(W - Rm, y); g.stroke(); } g.fillText(Math.abs(v) < step / 1e6 ? '0' : tickV(v, step), l - 6, y + 4); }
      g.strokeStyle = c('--ink-3'); g.beginPath(); g.moveTo(l, Math.round(Y(0)) + 0.5); g.lineTo(W - Rm, Math.round(Y(0)) + 0.5); g.stroke();
      // x ticks on the full training axis
      const xs = nice(st.hi - st.lo, W < 480 ? 3 : 6); g.textAlign = 'center'; g.fillStyle = c('--ink-3');
      for (let t = Math.ceil(st.lo / xs) * xs; t <= st.hi; t += xs) { const x = X(t); g.fillRect(Math.round(x), TOP + ph, 1, 4); if (x > l + 14 && x < W - Rm - 14) g.fillText(cm(Math.round(t)), x, H - 8); }
      g.textAlign = 'left'; g.fillText(cm(Math.round(st.lo)), l, H - 8); g.textAlign = 'right'; g.fillText(cm(Math.round(st.hi)), W - Rm, H - 8);
      // the trace: per pixel column, first/min/max/last; a gap lifts the pen
      g.save(); g.beginPath(); g.rect(l, TOP - 2, pw, ph + 4); g.clip();
      g.strokeStyle = c('--ink'); g.lineWidth = 1.1; g.lineJoin = 'round'; g.beginPath();
      const span = st.hi - st.lo, perPx = span / pw;
      if (perPx > 1) {
        let col = -1, f = 0, a = 0, b = 0, z = 0, has = false, pen = false;
        const flush = () => { if (!has) return; const x = l + col + 0.5; if (pen) g.lineTo(x, Y(f)); else g.moveTo(x, Y(f)); g.lineTo(x, Y(a)); g.lineTo(x, Y(b)); g.lineTo(x, Y(z)); pen = true; };
        for (let t = Math.max(0, Math.floor(st.lo)); t <= Math.min(T, Math.ceil(st.hi)); t++) {
          const k = Math.floor(X(t) - l), x = R.v[t];
          if (k !== col) { flush(); col = k; has = false; }
          if (!Number.isFinite(x)) { flush(); has = false; pen = false; continue; }
          if (!has) { f = a = b = z = x; has = true; } else { if (x < a) a = x; if (x > b) b = x; z = x; }
        }
        flush();
      } else {
        let pen = false;
        for (let t = Math.max(0, Math.floor(st.lo) - 1); t <= Math.min(T, Math.ceil(st.hi) + 1); t++) { const x = R.v[t]; if (!Number.isFinite(x)) { pen = false; continue; } if (pen) g.lineTo(X(t), Y(x)); else g.moveTo(X(t), Y(x)); pen = true; }
      }
      g.stroke();
      if (perPx < 0.2) { g.fillStyle = c('--ink'); for (let t = Math.max(0, Math.floor(st.lo)); t <= Math.min(T, Math.ceil(st.hi)); t++) { const x = R.v[t]; if (Number.isFinite(x)) { g.beginPath(); g.arc(X(t), Y(x), 2.2, 0, 7); g.fill(); } } }
      g.restore();
      // the named measurement windows for this address, as marks under the axis
      (opts.marks || []).forEach(([a, b, lab]) => { if (b < st.lo || a > st.hi) return; const x0 = Math.max(l, X(a)), x1 = Math.min(W - Rm, X(b)); g.fillStyle = c('--amber'); g.fillRect(x0, TOP + ph + 5, Math.max(3, x1 - x0), 3); void lab; });
      // brush
      if (st.drag && Math.abs(st.drag.x1 - st.drag.x0) > 4) { const a = Math.min(st.drag.x0, st.drag.x1), b = Math.max(st.drag.x0, st.drag.x1); g.fillStyle = c('--brush'); g.fillRect(a, TOP, b - a, ph); }
      // cursor: the placed one, or the hover
      const t = st.hover ?? st.cur;
      if (t != null && t >= st.lo && t <= st.hi) {
        const x = Math.round(X(t)) + 0.5, v = R.v[t];
        g.strokeStyle = c('--ink-2'); g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x, TOP); g.lineTo(x, TOP + ph); g.stroke(); g.setLineDash([]);
        if (Number.isFinite(v)) { g.fillStyle = v >= 0 ? c('--pos') : c('--neg'); g.beginPath(); g.arc(x, Y(v), 4, 0, 7); g.fill(); g.strokeStyle = c('--paper'); g.lineWidth = 1.5; g.stroke(); }
      }
      // sign labels in the margin
      g.fillStyle = c('--pos'); g.textAlign = 'left'; g.font = `600 10.5px "BC Text", system-ui, sans-serif`;
      if (Y(0) - TOP > 22) g.fillText('above zero', l + 6, TOP + 13);
      g.fillStyle = c('--neg'); if (TOP + ph - Y(0) > 22) g.fillText('below zero', l + 6, TOP + ph - 6);
      readout();
    }
    function readout() {
      const t = st.hover ?? st.cur;
      if (t == null) { read.innerHTML = `<span class="hist-k">Hover or tap for exact values · drag across the plot to zoom</span>`; return; }
      const v = R.v[t], gp = gapAt(t);
      read.innerHTML = `update <b>${cm(t)}</b> · ${Number.isFinite(v) ? `<b class="${v >= 0 ? 'pos' : 'neg'}">${fmtV(v)}</b>` : `<span class="na">no displayed value · gap ${cm(gp[0])}${gp[1] > gp[0] ? `–${cm(gp[1])}` : ''}</span>`}`;
    }
    const changed = () => { full.hidden = st.lo <= 0 && st.hi >= T; draw(); opts.onView && opts.onView(st.lo <= 0 && st.hi >= T ? null : [Math.round(st.lo), Math.round(st.hi)], st.cur); };
    const xOf = (e) => { const b = cv.getBoundingClientRect(); return ((e.clientX - b.left) / b.width) * W; };
    const inPlot = (x) => x >= L() - 4 && x <= W - Rm + 4;
    cv.addEventListener('pointermove', (e) => {
      const x = xOf(e);
      if (st.drag) { st.drag.x1 = Math.max(L(), Math.min(W - Rm, x)); if (Math.abs(st.drag.x1 - st.drag.x0) > 6) st.drag.moved = true; draw(); return; }
      if (e.pointerType === 'mouse') { st.hover = inPlot(x) ? Math.max(0, Math.min(T, tAt(x))) : null; draw(); }
    });
    cv.addEventListener('pointerleave', () => { if (st.hover != null) { st.hover = null; draw(); } });
    cv.addEventListener('pointerdown', (e) => { const x = xOf(e); if (!inPlot(x)) return; st.drag = { x0: x, x1: x, moved: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointercancel', () => { st.drag = null; draw(); });
    cv.addEventListener('pointerup', (e) => {
      const d = st.drag; st.drag = null; if (!d) return;
      if (d.moved) { let a = tAt(Math.min(d.x0, d.x1)), b = tAt(Math.max(d.x0, d.x1)); if (b - a < 20) { const m = (a + b) / 2; a = m - 10; b = m + 10; } st.lo = Math.max(0, a); st.hi = Math.min(T, b); changed(); }
      else { st.cur = Math.max(0, Math.min(T, tAt(xOf(e)))); if (e.pointerType !== 'mouse') st.hover = null; changed(); }
    });
    cv.addEventListener('dblclick', () => { st.lo = 0; st.hi = T; changed(); });
    cv.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 20 : 1, k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowLeft') { st.cur = Math.max(0, Math.min(T, (st.cur ?? Math.round((st.lo + st.hi) / 2)) + (k === 'ArrowRight' ? step : -step))); if (st.cur < st.lo || st.cur > st.hi) { const w = st.hi - st.lo; st.lo = Math.max(0, Math.min(T - w, st.cur - w / 2)); st.hi = st.lo + w; } changed(); e.preventDefault(); e.stopPropagation(); }
      else if (k === 'Home' || k === 'End') { st.cur = k === 'Home' ? Math.round(st.lo) : Math.round(st.hi); changed(); e.preventDefault(); e.stopPropagation(); }
      else if (k === '+' || k === '=' || k === '-') { const c0 = st.cur ?? (st.lo + st.hi) / 2, w = Math.max(20, Math.min(T, (st.hi - st.lo) * (k === '-' ? 2 : 0.5))); st.lo = Math.max(0, Math.min(T - w, c0 - w / 2)); st.hi = st.lo + w; changed(); e.preventDefault(); }
      else if (k === '0') { st.lo = 0; st.hi = T; changed(); e.preventDefault(); }
    });
    cv.setAttribute('aria-label', `${opts.label || 'Neuron'} history: ${STAT}, optimizer states 0 to 29,052. ${cm(R.n)} of 29,053 states have a displayed value, in ${R.gaps.length + 1 > 1 ? `${cm(R.gaps.length)} gaps` : 'no gaps'}. Range ${fmtV(R.mn)} to ${fmtV(R.mx)}. Left and right move the cursor; plus and minus zoom; 0 returns to the whole run.`);
    onWidth(wrap, () => draw());
    full.hidden = st.lo <= 0 && st.hi >= T;
    draw();
    return { el, canvas: cv, set: (t) => { st.cur = t; changed(); }, view: (a, b) => { st.lo = a; st.hi = b; changed(); } };
  }
  return { coverage, row, plot, STAT, N, T, fmtV };
})();

// ---- js/lens.js
// ---------- the lens: what one neuron card can honestly show ----------
// Every card: the address, where it sits, a narrow run timeline and its layer's census.
// Four measured examples get their own graphs; the other released series use a shared
// time view. Values are drawn at their true states. A gap stays open, a failed request
// says so and can be retried, and nothing is interpolated, pooled or filled.
const T_END = 29052;
const EXAMPLES = [
  { a: 'B14U639', t: 'Site 29: activation and rank', s: 'updates 40–60' },
  { a: 'B9U105', t: 'Two copying neurons', s: 'with B11U1399' },
  { a: 'B15U1367', t: 'Orientation and deletion cost', s: '22,320–22,340' },
  { a: 'B7U439', t: 'Excursions over 30 inputs', s: 'twenty-update windows' },
];
const SCHED_LAB = { endpoint: 'Final checkpoint', public_dates_on_reference: 'Public dates on Reference', weights: 'Weight checkpoints', eligible: 'Optimizer states' };
const TASKS = ['Lexical contrast 1', 'Lexical contrast 2', 'Lexical contrast 3', 'Lexical contrast 4', 'Copying'];
const THIRDS = ['0–9,683', '9,684–19,367', '19,368–29,052'];
const NO_SERIES = 'No named finding in the article uses this address.';
// private copying panels for local review only, served by the review adapter; never bundled
const CUES = (() => { let p = null; return () => p || (p = BC_PUBLIC ? Promise.resolve({}) : fetch('', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((d) => d || {})); })();

// released series for one address, from the database. A rejected request is evicted, so a retry asks again.
const MEAS = (() => {
  const cache = new Map();
  const load = async (a) => {
    const ser = await DB.q('SELECT sid, kind, label, unit, section, lo, hi, traj FROM series WHERE addr = ? ORDER BY traj DESC, sid', [a]);
    return Promise.all(ser.map(async (s) => ({ ...s, pts: await DB.q('SELECT t, t2, v, v2, tag FROM obs WHERE addr = ? AND sid = ? ORDER BY t', [a, s.sid]) })));
  };
  return { get(a) { if (!cache.has(a)) { const p = load(a); cache.set(a, p); p.catch(() => cache.delete(a)); } return cache.get(a); } };
})();

const LENS = (() => {
  const st = { measure: null, cursor: null, brush: null, want: null, wantR: null, legacy: null };
  const q0 = new URLSearchParams(location.search);
  // links from the earlier preview carried pinned comparisons; open the first address instead
  if (q0.get('xp')) {
    st.legacy = q0.get('xp').split(',').find((a) => /^B([0-9]|1[0-5])U\d{1,4}$/.test(a)) || null;
    q0.delete('xp'); history.replaceState(history.state, '', `${location.pathname}${q0.size ? `?${q0}` : ''}${location.hash}`);
  }
  if (q0.get('xm')) st.measure = q0.get('xm');
  if (/^\d+-\d+$/.test(q0.get('xr') || '')) st.wantR = q0.get('xr').split('-').map(Number);
  const url = () => { const p = new URLSearchParams(location.search); st.measure ? p.set('xm', st.measure) : p.delete('xm'); history.replaceState(history.state, '', `${location.pathname}?${p}${location.hash}`); };
  let seq = 0;

  // ---- small parts ----
  const fmt = (v, unit) => Math.abs(v) >= 10 ? cm(Math.round(v)) : (Math.abs(v) < 1e-12 ? '0' : (v < 0 ? MINUS : unit === 'signed' ? '+' : '') + Math.abs(v).toPrecision(3).replace(/\.?0+$/, (m) => (m.includes('.') ? '' : m)));
  const tick = (v) => (Math.abs(v) < 1e-12 ? '0' : Math.abs(v) >= 10 ? cm(Math.round(v)) : (v < 0 ? MINUS : '+') + Math.abs(v).toFixed(Math.abs(v) < 0.01 ? 4 : Math.abs(v) < 0.1 ? 3 : 2));
  const failBox = (msg, retry) => h('div', { class: 'lfail', role: 'alert' }, h('p', { text: msg }), h('button', { class: 'btn', type: 'button', text: 'Retry', onclick: retry }));
  const loading = (t) => h('p', { class: 'lload', text: t });
  const section = (k, t, ...kids) => h('section', { class: 'lsec' }, h('h5', { class: 'lsec-h' }, h('span', { class: 'lsec-k', text: k }), t ? ` ${t}` : ''), ...kids);
  const near = (ts, t, d) => { let best = null; for (const x of ts) if (d < 0 ? x < t : x > t) { if (best == null || (d < 0 ? x > best : x < best)) best = x; } return best; };
  // a cursor readout with jumps to the measured neighbours; a gap keeps the plot and says so
  function stepper(ts, get, set, describe) {
    const out = h('div', { class: 'lnav' });
    const paint = () => {
      const t = get(), hit = ts.includes(t), pv = near(ts, t, -1), nx = near(ts, t, 1);
      out.replaceChildren(h('span', { class: 'lnow', html: `update <b>${cm(t)}</b> · ${hit ? describe(t) : '<span class="na">No displayed value at this update</span>'}` }),
        h('button', { class: 'btn', type: 'button', text: '← previous', 'aria-label': 'Previous displayed value', disabled: pv == null, onclick: () => set(pv) }),
        h('button', { class: 'btn', type: 'button', text: 'next →', 'aria-label': 'Next displayed value', disabled: nx == null, onclick: () => set(nx) }));
    };
    return { el: out, paint };
  }
  // keyboard and touch on a plot: arrows step between displayed values; a tap places the cursor
  function drive(svg, W, L, R, X0, X1, ts, get, set, snap = false) {
    svg.setAttribute('tabindex', '0'); svg.classList.add('ldrive');
    svg.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const n = near(ts, get(), d); if (n != null) set(n); e.preventDefault(); });
    svg.addEventListener('pointerdown', (e) => {
      const b = svg.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W; if (x < L - 8 || x > W - R + 8) return;
      let t = Math.round(X0 + ((x - L) / (W - L - R)) * (X1 - X0)); t = Math.max(X0, Math.min(X1, t));
      if (snap) t = ts.reduce((a, c) => (Math.abs(c - t) < Math.abs(a - t) ? c : a), ts[0]);
      set(t);
    });
  }
  const axisT = (svg, X, lo, hi, y, n = 2) => { const ts = n === 2 ? [lo, hi] : Array.from({ length: n }, (_, i) => Math.round(lo + ((hi - lo) * i) / (n - 1))); ts.forEach((t, i) => svg.append(h('text', { x: X(t), y, 'text-anchor': i === 0 ? 'start' : i === ts.length - 1 ? 'end' : 'middle', class: 'lax', text: cm(t) }))); };

  // ---- the narrow run timeline: recorded everywhere, displayed where a series exists ----
  function runline(spans) {
    const W = 600, Ht = 30, L = 2, R = 2, X = (t) => L + (t / T_END) * (W - L - R);
    const svg = svgEl(W, Ht, `Training run, updates 0 to 29,052. Recorded at every state.${spans.length ? ` Displayed series cover ${spans.map(([a, b]) => (a === b ? cm(a) : `${cm(a)}–${cm(b)}`)).join(', ')}.` : ' No individual series is displayed.'}`);
    svg.setAttribute('preserveAspectRatio', 'none'); svg.classList.add('lrun');
    svg.append(h('rect', { x: L, y: 8, width: W - L - R, height: 6, rx: 3, class: 'lrun-rec' }));
    spans.forEach(([a, b]) => svg.append(h('rect', { x: X(a) - 1.5, y: 4, width: Math.max(3, X(b) - X(a) + 3), height: 14, rx: 1.5, class: 'lrun-on' })));
    return svg;
  }

  // ---- the layer: how many neurons crossed their threshold, and when episodes started ----
  async function layer(box, b, live) {
    box.replaceChildren(loading(`Loading layer ${b}…`));
    let cen, eps;
    try {
      cen = await DB.q(`SELECT c.schedule, c.dates, c.ever_above, e.eligible FROM block_census AS c JOIN block_eligible AS e USING (block)
        WHERE c.block = ? AND c.schedule IN ('endpoint','public_dates_on_reference','weights','eligible') ORDER BY c.dates`, [b]);
      eps = await DB.q('SELECT task, third, starts FROM block_episodes WHERE block = ? ORDER BY task, third', [b]);
    } catch (e) { if (live()) box.replaceChildren(failBox(`Couldn’t load the layer history (${e.message}).`, () => layer(box, b, live))); return; }
    if (!live()) return;
    const n = cen[0]?.eligible;
    const bars = h('div', { class: 'lcen', role: 'list' }, cen.map((r) => h('div', { class: 'lcen-r', role: 'listitem' },
      h('span', { class: 'lcen-l' }, h('b', { text: SCHED_LAB[r.schedule] || r.schedule }), h('i', { text: `${cm(r.dates)} ${r.dates === 1 ? 'date' : 'dates'}` })),
      h('span', { class: 'lcen-b', 'aria-hidden': 'true' }, h('span', { class: 'lcen-f', style: `width:${(100 * r.ever_above) / n}%` })),
      h('span', { class: 'lcen-v', text: `${cm(r.ever_above)} of ${cm(n)}` }))));
    const mx = Math.max(1, ...eps.map((r) => r.starts));
    const grid = h('div', { class: 'leps', role: 'table', 'aria-label': `Episode starts in layer ${b} by task and third of training` },
      h('div', { class: 'leps-r leps-hd', role: 'row' }, h('span', { role: 'columnheader', text: 'Task' }), THIRDS.map((t) => h('span', { role: 'columnheader', text: t }))),
      TASKS.map((name, k) => h('div', { class: 'leps-r', role: 'row' }, h('span', { class: 'leps-l', role: 'rowheader', text: name }), [0, 1, 2].map((th) => {
        const r = eps.find((x) => x.task === k && x.third === th);
        return h('span', { class: 'leps-c', role: 'cell' }, r ? [h('span', { class: 'leps-b', 'aria-hidden': 'true' }, h('span', { style: `width:${(100 * r.starts) / mx}%` })), h('span', { class: 'leps-v', text: cm(r.starts) })] : h('span', { class: 'na', text: 'not displayed' }));
      }))));
    box.replaceChildren(
      section(`Layer ${b}`, 'how many neurons crossed their threshold?', bars,
        h('p', { class: 'lnote', text: `Counts for the whole layer, by observation schedule, out of ${cm(n)} eligible neurons. A layer comparison, not a value for this neuron.` })),
      section('Episode starts in this layer', 'by task and third of training', grid,
        h('p', { class: 'lnote', text: 'Episode counts, grouped by the third in which each episode began, on eligible support. A neuron can start episodes in several thirds, so these are not counts of distinct neurons.' })));
  }

  // ---- B14U639: linked activation and rank strips, every update 40–60 ----
  async function site29(box, live) {
    const { data } = await DATA.series('site-29'); if (!live()) return;
    const ts = data.map((r) => r.t), lo = ts[0], hi = ts[ts.length - 1];
    if (st.cursor == null || !ts.includes(st.cursor)) st.cursor = ts.includes(46) ? 46 : lo;
    const plot = h('div', { class: 'plot' });
    const step = stepper(ts, () => st.cursor, (t) => { st.cursor = t; draw(); }, (t) => { const r = data.find((x) => x.t === t); return `activation <b>${sg(r.activation, 5)}</b> · rank <b>${r.rank}</b> of 240${r.rank === 1 ? ' · strongest response' : ` · strongest: site ${r.maxSite}, ${sg(r.maxSigned, 5)}`}`; });
    const draw = () => {
      const W = Math.max(300, plot.clientWidth || 640), L = 64, R = 14, A = 126, Rk = 110, gap = 30, Ht = A + gap + Rk + 30;
      const X = (t) => L + ((t - lo) / (hi - lo)) * (W - L - R), cw = (W - L - R) / (hi - lo);
      const vals = data.map((r) => r.activation), m = Math.max(...vals.map(Math.abs)) * 1.12, Ya = (v) => 22 + (A - 30) / 2 - (v / m) * ((A - 30) / 2);
      const Yr = (k) => A + gap + 20 + ((k - 1) / 239) * (Rk - 26);
      const svg = svgEl(W, Ht, `B14U639, site 29, updates ${lo} to ${hi}. Top: signed activation at every update. Bottom: rank among 240 sites, rank 1 at the top.`);
      svg.append(h('text', { x: L, y: 10, class: 'llane', text: 'signed activation' }), h('text', { x: L, y: A + gap + 4, class: 'llane', text: 'rank among 240 sites · 1st at top' }));
      svg.append(h('line', { class: 'zero', x1: L, x2: W - R, y1: Ya(0), y2: Ya(0) }));
      [m / 1.12, -m / 1.12].forEach((v) => svg.append(h('text', { x: L - 8, y: Ya(v) + 4, 'text-anchor': 'end', class: 'lax', text: tick(v) })));
      [1, 120, 240].forEach((k) => { svg.append(h('line', { x1: L, x2: W - R, y1: Yr(k), y2: Yr(k), class: 'lgrid' }), h('text', { x: L - 8, y: Yr(k) + 4, 'text-anchor': 'end', class: 'lax', text: k === 1 ? '1st' : cm(k) })); });
      const c = X(st.cursor);
      svg.append(h('rect', { x: c - cw / 2, y: 2, width: cw, height: Ht - 26, class: 'lcol' }));
      data.forEach((r) => {
        const x = X(r.t), col = r.activation > 0 ? 'var(--pos)' : r.activation < 0 ? 'var(--neg)' : 'var(--ink-3)', on = r.t === st.cursor, tl = `update ${r.t}: activation ${sg(r.activation, 5)}, rank ${r.rank} of 240`;
        svg.append(h('line', { x1: x, x2: x, y1: Ya(0), y2: Ya(r.activation), stroke: col, 'stroke-width': on ? 2.4 : 1.4, opacity: on ? 1 : 0.55 }));
        svg.append(h('circle', { cx: x, cy: Ya(r.activation), r: on ? 5.2 : 3.6, fill: col }, h('title', { text: tl })));
        svg.append(h('circle', { cx: x, cy: Yr(r.rank), r: on ? 5.2 : 3.6, fill: r.rank === 1 ? 'var(--amber)' : 'var(--ink)', opacity: on || r.rank === 1 ? 1 : 0.7 }, h('title', { text: tl })));
      });
      const cur = data.find((r) => r.t === st.cursor);
      svg.append(h('line', { class: 'cur', x1: c, x2: c, y1: 2, y2: Ht - 24 }));
      const lab = cur.rank === 1 ? '1st' : `${ord(cur.rank)} · site ${cur.maxSite} leads`, lx = Math.min(Math.max(c + 8, L), W - R - 6);
      svg.append(h('text', { x: c > W * 0.62 ? c - 8 : lx, y: Yr(cur.rank) - 9, 'text-anchor': c > W * 0.62 ? 'end' : 'start', class: 'lcall', text: lab }));
      axisT(svg, X, lo, hi, Ht - 6, W > 520 ? 5 : 3);
      drive(svg, W, L, R, lo, hi, ts, () => st.cursor, (t) => { st.cursor = t; draw(); });
      plot.replaceChildren(svg); step.paint();
    };
    box.replaceChildren(section('Finding', 'Site 29 · signed activation and rank at every update', plot, step.el,
      h('p', { class: 'lnote', html: `${data.length} consecutive states, ${lo}–${hi}. Amber marks first place. Rank and activation are separate measurements of the same input. <a href="#s-11">§11</a>` })));
    onWidth(plot, draw);
  }

  // ---- B9U105 and B11U1399: cue response and deletion damage, both panels, ten sampled dates ----
  async function copying(box, live, a) {
    const { data } = await DATA.series('copy-visits'); if (!live()) return;
    const N = ['B9U105', 'B11U1399'].sort((x) => (x === a ? -1 : 1));
    const ts = [...new Set(N.flatMap((n) => data[n].visits.map((v) => v.t)))].sort((x, y) => x - y);
    if (st.cursor == null || !ts.includes(st.cursor)) st.cursor = ts[ts.length - 1];
    const status = (v) => (!v.competent ? 'competence test failed' : v.passed ? 'passes' : 'does not pass');
    const all = (k) => N.flatMap((n) => data[n].visits.flatMap((v) => v[k]));
    const dom = { cueByPanel: (() => { const v = all('cueByPanel'); return [Math.min(0, ...v), Math.max(0, ...v)]; })(), damageByPanel: (() => { const v = all('damageByPanel'); return [Math.min(0, ...v), Math.max(0, ...v)]; })() };
    const cols = N.map((n) => ({ n, plot: h('div', { class: 'plot' }) }));
    const step = stepper(ts, () => st.cursor, (t) => { st.cursor = t; draw(); step.paint(); }, (t) => N.map((n) => { const v = data[n].visits.find((x) => x.t === t); return v ? `<b>${n}</b> damage A ${sg(v.damageByPanel[0], 4)}, B ${sg(v.damageByPanel[1], 4)} logits · ${status(v)}` : `<b>${n}</b> <span class="na">no displayed value</span>`; }).join('<br>'));
    const draw = () => cols.forEach(({ n, plot }) => {
      const W = Math.max(260, plot.clientWidth || 320), L = 62, R = 10, LH = 92, gap = 34, SH = 18, Ht = 24 + LH + gap + LH + 14 + SH + 22;
      const X = (t) => L + (t / T_END) * (W - L - R), vis = data[n].visits;
      const svg = svgEl(W, Ht, `${n}: signed cue response and deletion damage in logits on panels A and B at ${vis.length} sampled dates, with pass status.`);
      const lanes = [['cueByPanel', 'signed cue response', 24], ['damageByPanel', 'deletion damage · logits', 24 + LH + gap]];
      lanes.forEach(([k, name, y0]) => {
        const [mn, mx] = dom[k], pad = (mx - mn) * 0.08, Y = (v) => y0 + LH - ((v - mn + pad) / (mx - mn + 2 * pad)) * LH;
        svg.append(h('text', { x: L, y: y0 - 8, class: 'llane', text: name }), h('line', { class: 'zero', x1: L, x2: W - R, y1: Y(0), y2: Y(0) }));
        [mx, mn].filter((v) => Math.abs(v) > 1e-12 && Math.abs(Y(v) - Y(0)) > 13).forEach((v) => svg.append(h('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'lax', text: tick(v) })));
        svg.append(h('text', { x: L - 8, y: Y(0) + 4, 'text-anchor': 'end', class: 'lax', text: '0' }));
        vis.forEach((v) => [0, 1].forEach((p) => {
          const val = v[k][p], x = X(v.t) + (p ? 3.2 : -3.2), y = Y(val), col = k === 'cueByPanel' ? (val > 0 ? 'var(--pos)' : val < 0 ? 'var(--neg)' : 'var(--ink-3)') : 'var(--amber)';
          const tl = `${n}, update ${cm(v.t)}, panel ${p ? 'B' : 'A'}: ${sg(val, 5)}${k === 'damageByPanel' ? ' logits' : ''} · ${status(v)}`;
          svg.append(p ? h('rect', { x: x - 3.3, y: y - 3.3, width: 6.6, height: 6.6, fill: col }, h('title', { text: tl })) : h('circle', { cx: x, cy: y, r: 3.7, fill: col }, h('title', { text: tl })));
        }));
      });
      // pass status at each sampled date
      const sy = 24 + 2 * LH + gap + 14;
      svg.append(h('text', { x: 0, y: sy + 12, class: 'llane', text: 'status' }));
      vis.forEach((v) => { const x = X(v.t), c = sy + SH / 2; svg.append(!v.competent ? h('path', { d: `M${x - 4},${c - 4}L${x + 4},${c + 4}M${x + 4},${c - 4}L${x - 4},${c + 4}`, stroke: 'var(--ink-3)', 'stroke-width': 1.6 }, h('title', { text: `update ${cm(v.t)}: competence test failed` })) : h('circle', { cx: x, cy: c, r: 4.5, fill: v.passed ? 'var(--ink)' : 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.5 }, h('title', { text: `update ${cm(v.t)}: ${status(v)}` }))); });
      const c = X(st.cursor), hit = vis.some((v) => v.t === st.cursor);
      svg.append(h('line', { class: 'cur', x1: c, x2: c, y1: 8, y2: Ht - 20, 'stroke-dasharray': hit ? null : '3 3' }));
      axisT(svg, X, 0, T_END, Ht - 4);
      drive(svg, W, L, R, 0, T_END, ts, () => st.cursor, (t) => { st.cursor = t; draw(); step.paint(); }, true);
      plot.replaceChildren(svg);
    });
    const key = h('p', { class: 'lkey' }, h('span', { html: '<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="3.7" fill="currentColor"/></svg> panel A' }), h('span', { html: '<svg width="10" height="10" viewBox="0 0 10 10"><rect x="1.7" y="1.7" width="6.6" height="6.6" fill="currentColor"/></svg> panel B' }),
      h('span', { html: '<svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="currentColor"/></svg> passes' }), h('span', { html: '<svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg> does not pass' }), h('span', { html: '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 2L10 10M10 2L2 10" stroke="currentColor" stroke-width="1.6"/></svg> competence test failed' }));
    box.replaceChildren(section('Finding', 'Two copying neurons · cue response and deletion damage', key,
      h('div', { class: 'lpair' }, cols.map(({ n, plot }) => h('div', {}, h('p', { class: 'lpair-n', text: n }), plot))), step.el,
      h('p', { class: 'lnote', html: `Both panels shown separately, on a common scale per row. ${ts.length} sampled dates on the real update axis; nothing is drawn between visits. <a href="#s-13">§13</a>` })));
    cols.forEach(({ plot }) => onWidth(plot, () => { draw(); step.paint(); }));
  }

  // ---- B15U1367: determinant III and deletion cost, 22,320–22,340 ----
  async function film(box, live) {
    const { data } = await DATA.series('b15u1367'); if (!live()) return;
    const t0 = data.t0, det = data.det[2], cost = data.cost3, ts = det.map((_, i) => t0 + i), lo = ts[0], hi = ts[ts.length - 1];
    const cross = (vs) => { for (let i = 1; i < vs.length; i++) if (Math.sign(vs[i]) !== Math.sign(vs[i - 1]) && vs[i] !== 0) return t0 + i; return null; };
    const cD = cross(det), cC = cross(cost);
    if (st.cursor == null || !ts.includes(st.cursor)) st.cursor = cD ?? lo;
    const plot = h('div', { class: 'plot' });
    const step = stepper(ts, () => st.cursor, (t) => { st.cursor = t; draw(); }, (t) => `determinant III <b>${sg(det[t - t0], 4)}</b> · deletion cost <b>${sg(cost[t - t0], 4)}</b> nats`);
    const draw = () => {
      const W = Math.max(300, plot.clientWidth || 640), L = 64, R = 14, LH = 104, gap = 40, Ht = 24 + LH + gap + LH + 28;
      const X = (t) => L + ((t - lo) / (hi - lo)) * (W - L - R), cw = (W - L - R) / (hi - lo);
      const svg = svgEl(W, Ht, `B15U1367 from ${cm(lo)} to ${cm(hi)}. Top: determinant for starting type III. Bottom: deletion cost in nats. Separate axes.`);
      svg.append(h('rect', { x: X(st.cursor) - cw / 2, y: 4, width: cw, height: Ht - 26, class: 'lcol' }));
      [[det, 'determinant, starting type III', 24, cD, 'determinant'], [cost, 'deletion cost · nats', 24 + LH + gap, cC, 'nats']].forEach(([vs, name, y0, cx, u]) => {
        const m = Math.max(...vs.map(Math.abs)) * 1.12, Y = (v) => y0 + LH / 2 - (v / m) * (LH / 2);
        svg.append(h('text', { x: L, y: y0 - 10, class: 'llane', text: name }), h('line', { class: 'zero', x1: L, x2: W - R, y1: Y(0), y2: Y(0) }));
        [m / 1.12, -m / 1.12].forEach((v) => svg.append(h('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'lax', text: tick(v) })));
        if (cx != null) svg.append(h('line', { x1: X(cx), x2: X(cx), y1: y0, y2: y0 + LH, class: 'lcross' }), h('text', { x: X(cx) + 6, y: y0 + 11, class: 'lcall', text: `sign changes at ${cm(cx)}` }));
        vs.forEach((v, i) => { const x = X(t0 + i), on = t0 + i === st.cursor, col = v > 0 ? 'var(--pos)' : v < 0 ? 'var(--neg)' : 'var(--ink-3)';
          svg.append(h('line', { x1: x, x2: x, y1: Y(0), y2: Y(v), stroke: col, 'stroke-width': on ? 2.4 : 1.4, opacity: on ? 1 : 0.55 }), h('circle', { cx: x, cy: Y(v), r: on ? 5 : 3.5, fill: col }, h('title', { text: `update ${cm(t0 + i)}: ${sg(v, 5)}${u === 'nats' ? ' nats' : ''}` }))); });
      });
      svg.append(h('line', { class: 'cur', x1: X(st.cursor), x2: X(st.cursor), y1: 4, y2: Ht - 22 }));
      axisT(svg, X, lo, hi, Ht - 6, W > 520 ? 5 : 3);
      drive(svg, W, L, R, lo, hi, ts, () => st.cursor, (t) => { st.cursor = t; draw(); });
      plot.replaceChildren(svg); step.paint();
    };
    box.replaceChildren(section('Finding', 'Orientation and deletion cost, starting type III', plot, step.el,
      h('p', { class: 'lnote', html: `Every update ${cm(lo)}–${cm(hi)}. A negative determinant means the orientation reverses; a negative cost means deletion helps. The two measurements change sign at different updates and keep their own axes and units. <a href="#s-18">§18</a>` })));
    onWidth(plot, draw);
  }

  // ---- B7U439: windows over 30 inputs ----
  async function excursions(box, live) {
    const { data } = await DATA.series('b7u439'); if (!live()) return;
    const ts = data.map((r) => r[0]), span = 40 * 20;
    if (st.cursor == null || !ts.includes(st.cursor)) st.cursor = ts.find((t) => t >= 22320) ?? ts[0];
    const ov = h('div', { class: 'plot' }), plot = h('div', { class: 'plot' });
    const win = () => { const lo = Math.max(0, Math.min(ts[ts.length - 1] + 20 - span, st.cursor - span / 2)); return [lo, lo + span]; };
    const step = stepper(ts, () => st.cursor, (t) => { st.cursor = t; draw(); }, (t) => { const r = data.find((x) => x[0] === t); return `window ${cm(t)}–${cm(t + 20)} · <b>${r[1]}</b> of 30 inputs had an excursion · <b>${r[2]}</b> disappeared before the next save`; });
    const bars = (svg, X, Y, lo, hi, w) => data.forEach(([t, n, gone]) => { if (t < lo || t + 20 > hi) return; const x = X(t), bw = Math.max(0.6, X(t + 20) - x - w);
      if (n) svg.append(h('rect', { x, y: Y(n), width: bw, height: Y(0) - Y(n), class: 'lbar-n' }, h('title', { text: `${cm(t)}–${cm(t + 20)}: ${n} of 30 inputs, ${gone} gone by the next save` })));
      if (gone) svg.append(h('rect', { x, y: Y(gone), width: bw, height: Y(0) - Y(gone), class: 'lbar-g' })); });
    const draw = () => {
      const W = Math.max(300, plot.clientWidth || 640), L = 64, R = 14;
      // overview: the whole run, with the window shown below
      const OH = 54, so = svgEl(W, OH + 20, 'All 1,146 complete twenty-update windows. Bar height: inputs with an excursion; dark part: excursions gone by the next save.');
      const Xo = (t) => L + (t / T_END) * (W - L - R), mx = 30, Yo = (v) => 4 + OH - (v / mx) * OH;
      so.append(h("text", { x: 0, y: 30, class: "llane", text: "whole run" })); bars(so, Xo, Yo, 0, T_END + 20, 0);
      const [lo, hi] = win(); so.append(h('rect', { x: Xo(lo), y: 1, width: Math.max(3, Xo(hi) - Xo(lo)), height: OH + 6, class: 'lbrush' }));
      axisT(so, Xo, 0, T_END, OH + 18);
      drive(so, W, L, R, 0, T_END, ts, () => st.cursor, (t) => { st.cursor = t - (t % 20); if (!ts.includes(st.cursor)) st.cursor = near(ts, t + 1, -1) ?? ts[0]; draw(); });
      ov.replaceChildren(so);
      // detail: forty windows around the cursor
      const DH = 130, Ht = DH + 44, X = (t) => L + ((t - lo) / (hi - lo)) * (W - L - R), Y = (v) => 18 + DH - (v / mx) * DH;
      const svg = svgEl(W, Ht, `Windows ${cm(lo)} to ${cm(hi)}: inputs with an excursion out of 30, and how many disappeared before the next save.`);
      [0, 10, 20, 30].forEach((v) => svg.append(h('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'lgrid' }), h('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'lax', text: String(v) })));
      svg.append(h('text', { x: L, y: 8, class: 'llane', text: 'inputs, of 30 · forty windows around the cursor' }));
      bars(svg, X, Y, lo, hi, 1.5);
      const cx = X(st.cursor), cw = X(st.cursor + 20) - cx;
      svg.append(h('rect', { x: cx - 1, y: 14, width: cw + 0.5, height: DH + 8, class: 'lcol' }), h('line', { class: 'cur', x1: cx + cw / 2 - 0.75, x2: cx + cw / 2 - 0.75, y1: 14, y2: DH + 22 }));
      axisT(svg, X, lo, hi, Ht - 6, W > 520 ? 5 : 3);
      drive(svg, W, L, R, lo, hi, ts, () => st.cursor, (t) => { const k = near(ts, t + 1, -1); st.cursor = k ?? ts[0]; draw(); });
      plot.replaceChildren(svg); step.paint();
    };
    box.replaceChildren(section('Finding', 'Deletion-cost excursions in each twenty-update window', ov, plot, step.el,
      h('p', { class: 'lkey' }, h('span', {}, h('i', { class: 'lsw lbar-n' }), 'inputs with an excursion'), h('span', {}, h('i', { class: 'lsw lbar-g' }), 'disappeared before the next save')),
      h('p', { class: 'lnote', html: `${cm(data.length)} complete windows on thirty fixed inputs. Each bar counts inputs in one window, not a loss per update. <a href="#s-13">§13</a>` })));
    onWidth(plot, draw);
  }

  // ---- any other released series: a whole-run overview and a brushed detail ----
  function timeView(m, W, cursor, brush, onCursor, onBrush) {
    const pts = m.pts, L = 64, R = 14, OV = 26, gap = 18, DH = 132, Ht = OV + gap + DH + 26, pos = m.sid.startsWith('lex') || m.sid === 'writer';
    const svg = svgEl(W, Ht, `${m.label}: ${pts.length} displayed ${pts.length === 1 ? 'value' : 'values'} from ${cm(pts[0].t)} to ${cm(pts[pts.length - 1].t)}.`);
    const Xo = (t) => L + (t / T_END) * (W - L - R);
    svg.append(h('rect', { class: 'hole', x: L, y: 4, width: W - L - R, height: OV - 8, opacity: 0.6 }));
    pts.forEach((p) => svg.append(h('rect', { x: Xo(p.t) - 1, y: 4, width: 2, height: OV - 8, fill: 'var(--ink-3)' })));
    const [lo, hi] = brush;
    svg.append(h('rect', { class: 'lbrush', x: Xo(lo), y: 1, width: Math.max(3, Xo(hi) - Xo(lo)), height: OV - 2, rx: 3 }));
    svg.append(h('text', { x: L - 8, y: OV - 9, 'text-anchor': 'end', class: 'lax', text: 'run' }));
    const top = OV + gap, X = (t) => L + ((t - lo) / Math.max(1, hi - lo)) * (W - L - R), inWin = pts.filter((p) => p.t >= lo && p.t <= hi);
    const vals = pts.map((p) => p.v); let mn = pos ? 0 : Math.min(0, ...vals), mx = Math.max(0, ...vals); if (mx === mn) mx = mn + 1;
    const pad = (mx - mn) * 0.1, Y = (v) => top + DH - ((v - mn + pad) / (mx - mn + 2 * pad)) * DH;
    svg.append(h('rect', { class: 'hole', x: L, y: top, width: W - L - R, height: DH, opacity: 0.35 }));
    inWin.forEach((p) => svg.append(h('rect', { x: X(p.t) - 3, y: top, width: 6, height: DH, fill: 'var(--paper)' })));
    svg.append(h('line', { class: 'zero', x1: L, x2: W - R, y1: Y(0), y2: Y(0) }));
    [...new Set([mn, mx])].forEach((v) => svg.append(h('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'lax', text: pos ? String(+v.toFixed(3)) : tick(v) })));
    inWin.forEach((p) => {
      const lex = m.sid.startsWith('lex'), col = lex ? 'var(--rep)' : pos ? 'var(--ink)' : p.v > 0 ? 'var(--pos)' : p.v < 0 ? 'var(--neg)' : 'var(--ink-3)';
      const hollow = lex && !p.v2;
      svg.append(h('circle', { cx: X(p.t), cy: Y(p.v), r: p.t === cursor ? 5.6 : 4.4, fill: hollow ? 'var(--paper)' : col, stroke: col, 'stroke-width': 1.6 }, h('title', { text: `update ${cm(p.t)}: ${describe(m, p)}` })));
    });
    if (cursor != null && cursor >= lo && cursor <= hi) {
      const hit = pts.some((p) => p.t === cursor);
      svg.append(h('line', { class: 'cur', x1: X(cursor), x2: X(cursor), y1: top - 4, y2: top + DH + 4, 'stroke-dasharray': hit ? null : '3 3' }));
    }
    axisT(svg, X, lo, hi, Ht - 6);
    svg.setAttribute('tabindex', '0'); svg.classList.add('ldrive');
    svg.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const n = near(pts.map((p) => p.t), cursor, d); if (n != null) onCursor(n); e.preventDefault(); });
    svg.addEventListener('pointerdown', (e) => {
      const b = svg.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W, y = ((e.clientY - b.top) / b.height) * Ht;
      if (y < OV + 4) { const t = Math.round(((x - L) / (W - L - R)) * T_END), w = hi - lo, a = Math.max(0, Math.min(T_END - w, t - w / 2)); onBrush([a, a + w]); }
      else onCursor(Math.max(lo, Math.min(hi, Math.round(lo + ((x - L) / (W - L - R)) * (hi - lo)))));
    });
    return svg;
  }
  const describe = (m, p) => m.sid.startsWith('lex') ? (() => { const [sgn, word] = String(p.tag || '').split(' · '); return `|r| ${(+p.v).toFixed(4)} · current token “${word}”, ${sgn === '+' ? 'positive' : 'negative'} · ${p.v2 ? 'passes' : 'fails'} the controls`; })() : m.sid === 'slopes' ? `slope ${sg(p.v, 4)} · local response ${sg(p.v2, 4)}` : m.sid === 'writer' ? `writer norm ${(+p.v).toFixed(4)} · share in the three coordinates ${(+p.v2).toFixed(4)}` : `${sg(p.v, 4)} ${m.unit}`;
  function generic(box, ms, a, live, S = st) {
    let m = ms.find((x) => x.sid === S.measure) || ms.find((x) => x.traj === 'Reference') || ms[0];
    const chips = ms.length > 1 ? h('div', { class: 'lchips', role: 'tablist', 'aria-label': 'Displayed series' }, ms.map((x) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(x === m), class: `lchip ${x.kind}`, text: x.label.replace(/^Strongest current-token detector · /, 'Detector · ').replace(/^Observational slope and local response along the writer$/, 'Slope and local response'), onclick: () => { S.measure = x.sid; S.brush = null; url(); generic(box, ms, a, live, S); } }))) : null;
    const meta = h('p', { class: 'lmeta', html: `<b>${m.label}</b> · ${m.unit} · ${m.pts.length} displayed ${m.pts.length === 1 ? 'value' : 'values'}${m.traj !== 'Reference' ? ` · <b>${m.traj}</b> trajectory, a different training run` : ''} · <a href="#${m.section}">§${m.section.slice(2)}</a>` });
    const ts = m.pts.map((p) => p.t), plot = h('div', { class: 'plot' });
    if (S.wantR) { S.brush = { a, m: m.sid, r: S.wantR }; S.wantR = null; }
    if (!S.brush || S.brush.a !== a || S.brush.m !== m.sid) { const f = [ts[0], ts[ts.length - 1]], pad = Math.max(10, Math.round((f[1] - f[0]) * 0.04)); S.brush = { a, m: m.sid, r: f[0] === f[1] ? [Math.max(0, f[0] - 500), Math.min(T_END, f[0] + 500)] : [Math.max(0, f[0] - pad), Math.min(T_END, f[1] + pad)] }; }
    if (S.cursor == null || S.cursor < S.brush.r[0] || S.cursor > S.brush.r[1]) S.cursor = ts[ts.length - 1];
    const fit = (t) => { const [lo, hi] = S.brush.r, w = hi - lo; if (t < lo || t > hi) { const s = Math.max(0, Math.min(T_END - w, t - w / 2)); S.brush.r = [s, s + w]; } };
    const step = stepper(ts, () => S.cursor, (t) => { S.cursor = t; fit(t); draw(); }, (t) => describe(m, m.pts.find((p) => p.t === t)));
    const whole = h('button', { class: 'btn', type: 'button', text: 'Whole run', onclick: () => { S.brush.r = [0, T_END]; draw(); } });
    const draw = () => { plot.replaceChildren(timeView(m, Math.max(300, plot.clientWidth || 640), S.cursor, S.brush.r, (t) => { S.cursor = t; draw(); }, (r) => { S.brush.r = r; draw(); })); step.paint(); step.el.append(whole); };
    box.replaceChildren(section('Finding', ms.length > 1 ? `${ms.length} displayed series` : 'one displayed series', chips, meta, plot, step.el,
      h('p', { class: 'lnote', text: 'Hatching marks updates with no displayed value. A gap is not a zero.' })));
    onWidth(plot, draw);
  }

  // ---- the individual history: every address, every state, on demand ----
  const H0 = (() => { const v = q0.get('xv'), t = q0.get('xt'); return { addr: q0.get('xn'), view: /^\d+-\d+$/.test(v || '') ? v.split('-').map(Number) : null, cur: /^\d+$/.test(t || '') && +t <= 29052 ? +t : null }; })();
  const keepH = (v, cur) => { H0.view = v; H0.cur = cur; const p = new URLSearchParams(location.search); v ? p.set('xv', v.join('-')) : p.delete('xv'); cur != null ? p.set('xt', cur) : p.delete('xt'); history_.replaceState(history_.state, '', `${location.pathname}${p.size ? `?${p}` : ''}${location.hash}`); };
  let hctl = null;
  async function history(box, a, live) {
    hctl?.abort(); const ctl = new AbortController(); hctl = ctl;
    if (H0.addr !== a) { H0.addr = a; if (H0.pending != null) { H0.cur = H0.pending; H0.pending = null; H0.view = null; } else { H0.view = null; H0.cur = null; } keepH(H0.view, H0.cur); }
    box.replaceChildren(section('History', 'every optimizer state', loading(`Loading ${a}…`)));
    let R;
    try { R = await HIST.row(a, ctl.signal); }
    catch (e) { if (ctl.signal.aborted || !live()) return; box.replaceChildren(section('History', 'every optimizer state', failBox(`Couldn’t load this neuron’s history (${e.message}). Individual histories come from the local review adapter.`, () => history(box, a, live)))); return; }
    if (!live() || ctl.signal.aborted) return;
    if (R.status === 'unpublished') {
      box.replaceChildren(section('History', 'not in this release', h('div', { class: 'hist-none', role: 'note' },
        h('p', {}, h('b', { text: a }), ' was recorded at all 29,053 states along with every other neuron. This edition publishes the complete history of B14U639 only.'),
        h('p', { class: 'lnote', text: 'No trace is drawn, and none is estimated. Its released series and its layer’s context below still apply.' }))));
      return;
    }
    if (R.status === 'excluded') {
      box.replaceChildren(section('History', 'outside the display atlas', h('div', { class: 'hist-none', role: 'note' },
        h('p', {}, h('b', { text: a }), ' is outside the current display atlas. It was recorded at all 29,053 states along with every other neuron; showing its individual history needs separate clearance.'),
        h('p', { class: 'lnote', text: 'No trace is drawn, and none is estimated. Its layer’s context below still applies.' }))));
      return;
    }
    const host = h('div');
    box.replaceChildren(section('History', 'every optimizer state',
      h('p', { class: 'hist-stat' }, h('b', { text: HIST.STAT }), ` · optimizer states 0–29,052 · ${BC_PUBLIC ? 'published history' : 'local display atlas'}`),
      host,
      h('p', { class: 'hist-meta', text: `${cm(R.n)} of 29,053 states displayed · ${cm(R.gaps.length)} ${R.gaps.length === 1 ? 'gap' : 'gaps'} · range ${HIST.fmtV(R.mn)} to ${HIST.fmtV(R.mx)}` }),
      h('p', { class: 'lnote', text: 'Hatched states have no displayed value; the line breaks there and nothing is interpolated. Drag to zoom; double-click or “Whole run” returns. Each pixel column keeps its minimum and maximum.' })));
    HIST.plot(host, R, { label: a, view: H0.view, cursor: H0.cur, onView: keepH });
  }
  const history_ = window.history;

  // ---- the card ----
  async function render(card, a, api) {
    const tok = ++seq, live = () => tok === seq && api.sel() === a;
    if (st.addr !== a) { st.cursor = null; st.brush = null; if (st.addr && !st.keepM) st.measure = null; st.addr = a; } st.keepM = false;
    if (st.want != null) { st.cursor = st.want; H0.pending = st.want; st.want = null; }
    const p = parseAddr(a);
    const copy = h('button', { class: 'btn', type: 'button', text: 'Copy link', onclick: async () => { const u = new URL(location.href); u.searchParams.delete('xp'); u.hash = 'explorer'; try { await navigator.clipboard.writeText(u.href); copy.textContent = 'Copied'; } catch (_) { copy.textContent = u.href; } setTimeout(() => (copy.textContent = 'Copy link'), 1800); } });
    const exNav = h('nav', { class: 'lex', 'aria-label': 'Measured examples', id: 'measured-examples', tabindex: '-1' }, h('p', { class: 'lex-h', text: 'Measured examples' }),
      h('div', { class: 'lex-g' }, EXAMPLES.map((x) => h('button', { type: 'button', class: `lex-b${x.a === a || (x.a === 'B9U105' && a === 'B11U1399') ? ' on' : ''}`, 'aria-current': x.a === a ? 'true' : null, onclick: () => api.open(x.a) }, h('b', { text: x.a }), h('span', { text: x.t }), h('i', { text: x.s })))));
    const toEx = h('button', { class: 'btn lex-go', type: 'button', text: 'Explore measured examples ↓', onclick: () => { exNav.scrollIntoView({ block: 'nearest', behavior: REDUCE ? 'auto' : 'smooth' }); exNav.querySelector('.lex-b')?.focus({ preventScroll: true }); } });
    const head = h('div', { class: 'xcard-h' }, h('h4', { text: a }), h('span', { class: 'xcard-s', text: `layer ${p[0]} · neuron ${p[1]}` }), h('span', { class: 'lgrow' }), copy);
    const where = h('p', { class: 'lcrumb' }, 'Reference · ', h('button', { type: 'button', text: `layer ${p[0]}`, onclick: () => api.toBlock() }), ` feedforward · SwiGLU product ${p[1]} of 1,536`);
    if (st.legacy && st.legacy !== a) st.legacy = null;
    const legacy = st.legacy ? h('p', { class: 'lnote lnote-legacy', text: 'Pinned comparisons are not part of this edition. The link opened its first address.' }) : null;
    const hist = h('div', { class: 'lhist' });
    const meas = h('div', { class: 'lmeas' }, loading('Loading named findings…')), lay = h('div', { class: 'llayer' });
    card.replaceChildren(...[head, where, legacy, hist, meas, lay, exNav].filter(Boolean));
    history(hist, a, live).then(() => api.drawn && api.drawn());
    layer(lay, p[0], live);
    const dedicated = { B14U639: () => site29(meas, live), B9U105: () => copying(meas, live, a), B11U1399: () => copying(meas, live, a), B15U1367: () => film(meas, live), B7U439: () => excursions(meas, live) }[a];
    const fill = async () => {
      meas.replaceChildren(loading('Loading displayed series…'));
      let ms;
      try { ms = await MEAS.get(a); const cue = (await CUES())[a]; if (cue && !ms.some((x) => x.sid.startsWith('cue'))) ms = ms.concat([1, 2].map((i) => ({ sid: `cue${i}`, kind: 'activation', label: `Copying cue · panel ${i === 1 ? 'A' : 'B'} · local review`, unit: 'mean signed activation, intact − broken key · twenty-update visits', section: 's-13', lo: cue[0][0], hi: cue[cue.length - 1][0], traj: 'Reference', pts: cue.map((r) => ({ t: r[0], v: r[i] })).filter((p) => Number.isFinite(p.v)) }))); } catch (e) { if (live()) meas.replaceChildren(failBox(`Couldn’t load the series (${e.message}).`, fill)); return; }
      if (!live()) return;
      if (!ms.length) { meas.replaceChildren(h('p', { class: 'xcard-p lnone', text: NO_SERIES }), toEx); return; }
      try { if (dedicated) await dedicated(); else generic(meas, ms, a, live); }
      catch (e) { if (live()) meas.replaceChildren(failBox(`Couldn’t load the series (${e.message}).`, fill)); return; }
      if (!live()) return;
      if (dedicated) { const rest = ms.filter((s) => s.traj === 'Reference' && !['site29', 'copy', 'detI', 'detII', 'detIII', 'cost', 'deletion'].includes(s.sid)); if (rest.length) { const more = h('div'); meas.append(more); generic(more, rest, a, live, { cursor: null, brush: null, measure: null }); more.querySelector('.lsec-k').textContent = 'Also displayed'; } }
    };
    fill();
  }
  return { render, st };
})();

// ---- js/explorer.js
// ---------- the transformer explorer ----------
// The model's structure draws at once; measurements come from the read-only
// database (DB) in a worker. Every neuron was recorded at every state; the ones
// with released series in this preview are coloured by what was measured.
const MODEL = { blocks: 16, heads: 12, neurons: 1536, T: 29052, name: 'DataDecide Dolma 1.7 60M · Reference' };
const KIND = { activation: ['Activation', 'pos'], correlation: ['Detector correlation', 'rep'], intervention: ['Intervention', 'amber'], geometric: ['Geometry', 'read'], reference: ['Case study', 'plate-ink'] };
const SCHED = (() => { const w = [], r = []; for (let t = 0; t <= 29040; t += 20) w.push(t); w.push(29052); for (let t = 0; t <= 29040; t += 240) r.push(t); r.push(29052); return { weights: w, restarts: r }; })();
const HEADS = { B9H0: 'Copying head · §14', B14H10: 'Agreement exchange · §14', B13H7: 'Agreement exchange · §14' };
const parseAddr = (a) => { const m = /^B(\d+)U(\d+)$/.exec(a || ''); return m ? [+m[1], +m[2]] : null; };
const rr4 = (g, x, y, w, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const ramp = (s) => { const A = [52, 60, 74], B = [240, 166, 74], C = [255, 92, 58]; const [p, q, k] = s < 0.6 ? [A, B, s / 0.6] : [B, C, (s - 0.6) / 0.4]; return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(',')})`; };
const ease = (x) => 1 - Math.pow(1 - x, 3);
const ratioS = (r) => Math.min(1, Math.log10(Math.max(1, r)) / 2.1);

// geometry shared by the hero and the explorer
function layout(W, opt = {}) {
  const L = 16, R = 16, gap = W < 700 ? 4 : 10, bw = (W - L - R - gap * 15) / 16, cols = 16, ds = Math.max(1.6, (bw - 10) / cols), fw = cols * ds, fh = 96 * ds;
  const top = opt.top ?? 36, fieldY = top + 24;
  const bx = (b) => L + b * (bw + gap);
  const cell = (b, u) => [bx(b) + (bw - fw) / 2 + (u % cols) * ds, fieldY + Math.floor(u / cols) * ds];
  return { L, bw, gap, ds, fw, fh, top, fieldY, bx, cell, H: fieldY + fh + (opt.foot ?? 46) };
}
function paintModel(g, W, st, c, lay, opt = {}) {
  const { bw, ds, fh, top, fieldY, bx, cell } = lay;
  g.fillStyle = c('--plate'); g.fillRect(0, 0, W, lay.H);
  for (let b = 0; b < 16; b++) {
    const k = opt.phase == null ? 1 : Math.max(0, Math.min(1, opt.phase * 18 - b));
    if (k <= 0) continue;
    const x = bx(b), on = st.hover === b;
    g.globalAlpha = k;
    g.fillStyle = on ? c('--plate-panel-on') : c('--plate-panel'); rr4(g, x, top - 22, bw, fh + 66, 8); g.fill();
    for (let i = 0; i < 12; i++) { const hx = x + 6 + (i + 0.5) * ((bw - 12) / 12); g.beginPath(); g.arc(hx, top - 8, HEADS[`B${b}H${i}`] ? 2.4 : 1.5, 0, 7); g.fillStyle = HEADS[`B${b}H${i}`] ? c('--amber') : c('--plate-sub'); g.fill(); }
    const row = st.cov ? st.cov.rows[b] : null;
    g.fillStyle = c('--plate-dot');
    for (let u = 0; u < 1536; u++) { if (row && row[u] === '0') continue; const [px, py] = cell(b, u); g.fillRect(px, py, Math.max(1, ds - 0.9), Math.max(1, ds - 0.9)); }
    if (row) { g.strokeStyle = c('--plate-sub'); g.lineWidth = 0.8; for (let u = 0; u < 1536; u++) { if (row[u] !== '0') continue; const [px, py] = cell(b, u); g.strokeRect(px + 0.4, py + 0.4, Math.max(1, ds - 1.7), Math.max(1, ds - 1.7)); } }
    g.fillStyle = on ? c('--plate-ink') : c('--plate-sub'); g.font = `600 ${W < 700 ? 9 : 11}px "BC Text", sans-serif`; g.textAlign = 'center';
    g.fillText(W < 700 ? `${b}` : `Layer ${b}`, x + bw / 2, fieldY + fh + 20);
    g.globalAlpha = 1;
  }
  (st.studied || []).forEach(({ addr, kind }) => {
    const p = parseAddr(addr); if (!p) return; const k = opt.phase == null ? 1 : Math.max(0, Math.min(1, opt.phase * 18 - p[0])); if (k <= 0) return;
    const [x, y] = cell(...p); const col = c(`--${KIND[kind][1]}`);
    g.globalAlpha = k * 0.28; g.beginPath(); g.arc(x + ds / 2, y + ds / 2, 6, 0, 7); g.fillStyle = col; g.fill();
    g.globalAlpha = k; g.beginPath(); g.arc(x + ds / 2, y + ds / 2, 2.4, 0, 7); g.fill();
    if (st.sel === addr) { g.beginPath(); g.arc(x + ds / 2, y + ds / 2, 8, 0, 7); g.strokeStyle = c('--plate-ink'); g.lineWidth = 1.5; g.stroke(); }
    g.globalAlpha = 1;
  });
}
function canvasFor(cv, W, H) { const dpr = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } cv.style.width = `${W}px`; cv.style.height = `${H}px`; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return g; }
const cssOf = (el) => { const s = getComputedStyle(el); return (v) => s.getPropertyValue(v).trim(); };


FIG.explorer = async (m) => {
  const q = new URLSearchParams(location.search);
  const lg = parseAddr(LENS.st.legacy);
  const fromURL = () => { const p = new URLSearchParams(location.search), n = parseAddr(p.get('xn')) ? p.get('xn') : null, b = p.get('xb'); return { sel: n, block: n ? parseAddr(n)[0] : b != null && /^\d+$/.test(b) && +b < 16 ? +b : null }; };
  const u0 = fromURL();
  const st = { view: u0.block != null || lg ? 'block' : 'model', block: u0.block ?? (lg ? lg[0] : 14), sel: u0.sel || LENS.st.legacy || null, hover: null, hoverN: null, studied: [], cov: null };
  const deep = !!(q.get('xn') || lg);
  const cv = h('canvas', { class: 'xcv', tabindex: 0, role: 'application', 'aria-label': 'Transformer explorer. Left and right choose a layer, Enter opens it. Inside a layer the arrow keys move between its 1,536 neurons and open each history; Escape closes the neuron, then the layer.' });
  const tip = h('div', { class: 'xtip', hidden: true });
  const wire = h('svg', { class: 'xwire', 'aria-hidden': 'true' });
  const crumbs = h('div', { class: 'xcrumb' });
  const facts = h('div', { class: 'xfacts', 'aria-live': 'polite' });
  const card = h('div', { class: 'xcard', 'aria-live': 'polite' });
  const search = h('input', { class: 'laddr', type: 'search', inputmode: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'Address, e.g. B6U967', 'aria-label': 'Go to a neuron address' });
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const v = search.value.trim().toUpperCase().replace(/\s+/g, ''), p = /^B([0-9]|1[0-5])U(\d{1,4})$/.exec(v);
    if (p && +p[2] < 1536) { search.setCustomValidity(''); select(`B${+p[1]}U${+p[2]}`); search.blur(); }
    else { search.setCustomValidity('Use B, a layer 0–15, U, a neuron 0–1535'); search.reportValidity(); }
  });
  search.addEventListener('input', () => search.setCustomValidity(''));
  const covNote = h('span', { class: 'xcov' });
  const legendEl = h('div', { class: 'legend xleg' });
  const sec = h('section', { class: 'xp', 'aria-label': 'Transformer explorer' },
    h('div', { class: 'xp-h' }, h('div', {}, h('p', { class: 'xp-k', text: 'Explorer' }), h('h3', { class: 'xp-t', text: MODEL.name })), h('p', { class: 'xp-s', text: '16 layers · 12 heads and 1,536 SwiGLU neurons per layer · open any neuron for its history' })),
    h('div', { class: 'ctrl xctrl' }, crumbs, h('span', { class: 'lgrow' }), search), h('div', { class: 'xstage' }, cv, tip), facts, wire, card, legendEl);
  m.append(sec);
  let W = 1000, lay = null, anim = false;
  const writeURL = (push) => {
    const p = new URLSearchParams(location.search);
    if (st.sel) p.set('xn', st.sel); else p.delete('xn');
    if (st.view === 'block' && !st.sel) p.set('xb', st.block); else p.delete('xb');
    if (!st.sel) { p.delete('xt'); p.delete('xv'); }
    const url = `${location.pathname}${p.size ? `?${p}` : ''}#explorer`;
    if (url === `${location.pathname}${location.search}${location.hash}`) return;
    (push ? history.pushState : history.replaceState).call(history, { bcx: 1 }, '', url);
  };
  const grid = () => { const cols = W < 480 ? 24 : W < 760 ? 32 : 48, cs = Math.min(17, (W - 24) / cols), x0 = (W - cols * cs) / 2, y0 = 88; return { cols, cs, x0, y0, H: y0 + (1536 / cols) * cs + 16, at: (u) => [x0 + (u % cols) * cs, y0 + Math.floor(u / cols) * cs] }; };
  const excluded = (b, u) => !!st.cov && st.cov.rows[b][u] === '0';
  function draw(t = 1) {
    const c = cssOf(cv);
    lay = layout(W);
    if (st.view === 'model' && !anim) { const g = canvasFor(cv, W, lay.H); paintModel(g, W, st, c, lay); return; }
    const G = grid(), Hh = Math.max(G.H, anim ? lay.H : 0), g = canvasFor(cv, W, Hh);
    g.fillStyle = c('--plate'); g.fillRect(0, 0, W, Hh);
    const e = ease(t), b = st.block, studied = new Map(st.studied.filter((s) => parseAddr(s.addr)[0] === b).map((s) => [parseAddr(s.addr)[1], s.kind]));
    if (t < 1) { g.globalAlpha = 1 - e; paintModel(g, W, st, c, lay); g.globalAlpha = 1; g.fillStyle = c('--plate'); g.globalAlpha = e * 0.92; g.fillRect(0, 0, W, Hh); g.globalAlpha = 1; }
    const LW = G.cols * G.cs, lw = LW / 16;
    for (let k = 0; k < 16; k++) { const x = G.x0 + k * lw; g.globalAlpha = e * (k === b ? 1 : 0.55); g.fillStyle = k === b ? c('--plate-ink') : c('--plate-sub'); g.fillRect(x + 1.5, 6, lw - 3, k === b ? 8 : 5); if (k === b || W > 700) { g.font = `${k === b ? 600 : 400} 9.5px "BC Text", sans-serif`; g.textAlign = 'center'; g.fillText(String(k), x + lw / 2, 27); } }
    g.globalAlpha = 1;
    for (let i = 0; i < 12; i++) { const hx = G.x0 + (i + 0.5) * (LW / 12), on = HEADS[`B${b}H${i}`]; g.globalAlpha = e; g.beginPath(); g.arc(hx, 48, on ? 7 : 5, 0, 7); g.fillStyle = on ? c('--amber') : c('--plate-sub'); g.fill(); g.fillStyle = c('--plate-sub'); g.font = '10px "BC Text", sans-serif'; g.textAlign = 'center'; g.fillText(`H${i}`, hx, 70); }
    g.globalAlpha = 1;
    for (let u = 0; u < 1536; u++) {
      const [ax, ay] = lay.cell(b, u), [bx2, by2] = G.at(u), d = Math.min(1, Math.max(0, e * 1.25 - (u / 1536) * 0.25)), x = ax + (bx2 - ax) * d, y = ay + (by2 - ay) * d, s = lay.ds + (G.cs - lay.ds) * d;
      const k = studied.get(u), ex = excluded(b, u);
      if (ex) { g.strokeStyle = c('--plate-sub'); g.lineWidth = 1; g.strokeRect(x + 1.5, y + 1.5, Math.max(1, s - 3), Math.max(1, s - 3)); }
      else { g.fillStyle = k ? c(`--${KIND[k][1]}`) : c('--plate-dot'); g.fillRect(x + 1, y + 1, Math.max(1, s - 2), Math.max(1, s - 2)); }
      const a = `B${b}U${u}`;
      if (t === 1 && st.hoverN === a && st.sel !== a) { g.strokeStyle = c('--plate-ink'); g.lineWidth = 1.5; g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1); }
    }
    const sp = parseAddr(st.sel);
    if (sp && sp[0] === b) { const [x, y] = G.at(sp[1]); g.globalAlpha = Math.max(0, e * 1.4 - 0.4); if (!excluded(...sp)) { g.fillStyle = c('--amber'); g.fillRect(x + 1, y + 1, G.cs - 2, G.cs - 2); } g.strokeStyle = c('--plate-ink'); g.lineWidth = 1.4; g.strokeRect(x - 3.5, y - 3.5, G.cs + 7, G.cs + 7); g.globalAlpha = 1; }
  }
  function openBlock(b, push = true) {
    const same = st.view === 'block' && st.block === b;
    st.block = b; st.view = 'block'; st.hover = null; if (push) writeURL(true); crumbsUp(); blockFacts();
    if (same || REDUCE) { draw(1); return; }
    const t0 = performance.now(); anim = true;
    const step = (now) => { const p = Math.min(1, (now - t0) / 650); draw(p); if (p < 1) requestAnimationFrame(step); else { anim = false; draw(1); } };
    requestAnimationFrame(step);
  }
  function toModel(push = true) { st.view = 'model'; st.sel = null; st.hover = null; draw(); crumbsUp(); facts.replaceChildren(); showCard(); if (push) writeURL(true); }
  function crumbsUp() {
    crumbs.replaceChildren(...[h('button', { class: 'xc', type: 'button', text: 'Model', onclick: () => toModel() }),
      st.view === 'block' ? h('span', { text: ` / Layer ${st.block}` }) : null,
      st.sel ? h('span', { text: ` / ${st.sel}` }) : null,
      h('span', { class: 'xhint', text: st.view === 'model' ? '  · choose a layer' : st.sel ? '' : '  · each cell is one neuron, in physical order' })].filter(Boolean));
  }
  async function blockFacts() {
    const b = st.block;
    try {
      const rows = await DB.q('SELECT schedule, ever_above, winner_changes, peak_sign_flips FROM block_census WHERE block = ?', [b]);
      const by = Object.fromEntries(rows.map((r) => [r.schedule, r]));
      const [el] = await DB.q('SELECT eligible FROM block_eligible WHERE block = ?', [b]);
      const [ep] = await DB.q('SELECT SUM(starts) AS s FROM block_episodes WHERE block = ?', [b]);
      if (st.block !== b || st.view !== 'block') return;
      const fact = (v, t) => h('div', { class: 'xf' }, h('b', { text: v }), h('span', { text: t }));
      const out = [fact(`${cm(by.eligible.ever_above)} of ${cm(el.eligible)}`, 'eligible neurons crossed their threshold at some state'), fact(cm(by.weights.ever_above), 'found at the available weight saves'), fact(cm(by.endpoint.ever_above), 'found in the final model alone'), fact(cm(ep.s), 'response episodes began in this layer')];
      if (st.cov) { const n = [...st.cov.rows[b]].filter((x) => x === '1').length; out.unshift(fact(`${cm(n)} of 1,536`, 'neurons with an individual history in the display atlas')); }
      facts.replaceChildren(...out);
    } catch (err) { facts.replaceChildren(h('p', { class: 'na', text: `Layer statistics could not be loaded (${err.message}).` })); }
  }
  const hit = (e) => {
    const r = cv.getBoundingClientRect(), sx = W / r.width, x = (e.clientX - r.left) * sx, y = (e.clientY - r.top) * sx;
    if (st.view === 'model') {
      for (const s of st.studied) { const p = parseAddr(s.addr); if (!p) continue; const [cx, cy] = lay.cell(...p); if ((x - cx) ** 2 + (y - cy) ** 2 < 70) return { addr: s.addr, b: p[0] }; }
      const b = Math.floor((x - lay.L + lay.gap / 2) / (lay.bw + lay.gap));
      return b >= 0 && b < 16 && y >= lay.top - 22 && y <= lay.fieldY + lay.fh + 44 ? { b } : null;
    }
    const G = grid();
    if (y < 34) { const k = Math.floor((x - G.x0) / ((G.cols * G.cs) / 16)); return k >= 0 && k < 16 ? { b: k, loc: true } : null; }
    const col = Math.floor((x - G.x0) / G.cs), row = Math.floor((y - G.y0) / G.cs);
    if (col >= 0 && col < G.cols && row >= 0 && row < 1536 / G.cols) return { addr: `B${st.block}U${row * G.cols + col}` };
    return null;
  };
  cv.addEventListener('pointermove', (e) => {
    if (anim || e.pointerType !== 'mouse') return;
    const g = hit(e); cv.style.cursor = g ? 'pointer' : 'default';
    if (!g) { tip.hidden = true; if (st.hover != null || st.hoverN) { st.hover = null; st.hoverN = null; draw(); } return; }
    const r = cv.getBoundingClientRect(); tip.hidden = false; tip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 230)}px`; tip.style.top = `${e.clientY - r.top + 12}px`;
    const s = st.studied.filter((x) => x.addr === g.addr), p = parseAddr(g.addr);
    const cover = p && st.cov ? (excluded(...p) ? 'outside the display atlas' : 'individual history available') : '';
    tip.innerHTML = g.loc ? `<b>Layer ${g.b}</b><br>open this layer` : g.addr ? `<b>${g.addr}</b>${cover ? `<br>${cover}` : ''}${s.length ? `<br>${s.map((x) => `<span style="color:var(--${KIND[x.kind][1]})">${KIND[x.kind][0]}</span> · ${x.label}`).join('<br>')}` : ''}` : `<b>Layer ${g.b}</b><br>12 heads · 1,536 neurons · click to open`;
    if (st.view === 'model' && st.hover !== g.b) { st.hover = g.b; draw(); }
    if (st.view === 'block' && !g.loc && st.hoverN !== g.addr) { st.hoverN = g.addr; draw(); }
  });
  cv.addEventListener('pointerleave', () => { tip.hidden = true; });
  cv.addEventListener('click', (e) => { if (anim) return; const g = hit(e); if (!g) return; tip.hidden = true; if (g.loc) { if (g.b !== st.block) { st.sel = null; showCard(); openBlock(g.b); } return; } if (g.addr) select(g.addr); else if (st.view === 'model') openBlock(g.b); });
  cv.addEventListener('keydown', (e) => {
    if (st.view === 'model') { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { st.hover = st.block = (st.block + (e.key === 'ArrowRight' ? 1 : 15)) % 16; draw(); e.preventDefault(); } else if (e.key === 'Enter' || e.key === ' ') { openBlock(st.block); e.preventDefault(); } return; }
    const G = grid(), cu = parseAddr(st.sel), u = cu && cu[0] === st.block ? cu[1] : -1;
    const mv = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: G.cols, ArrowUp: -G.cols }[e.key];
    if (mv) { const n = u < 0 ? 0 : Math.max(0, Math.min(1535, u + mv)); if (n !== u) select(`B${st.block}U${n}`, null, { replace: u >= 0, keep: true }); e.preventDefault(); }
    else if (e.key === 'PageDown' || e.key === 'PageUp') { const b = (st.block + (e.key === 'PageDown' ? 1 : 15)) % 16; if (u >= 0) select(`B${b}U${u}`, null, { keep: true }); else openBlock(b); e.preventDefault(); }
    else if (e.key === 'Enter' && st.sel) { card.querySelector('.hist-cv')?.focus(); e.preventDefault(); }
  });
  // Escape steps back out from anywhere in the explorer: neuron, then layer
  sec.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.target === search) return;
    if (st.sel) { st.sel = null; draw(); crumbsUp(); showCard(); writeURL(true); cv.focus({ preventScroll: true }); e.preventDefault(); }
    else if (st.view === 'block') { toModel(); cv.focus({ preventScroll: true }); e.preventDefault(); }
  });
  addEventListener('popstate', () => {
    const u = fromURL();
    if (u.sel === st.sel && (u.block ?? null) === (st.view === 'block' ? st.block : null)) return;
    st.sel = u.sel;
    if (u.block != null) openBlock(u.block, false); else { st.view = 'model'; draw(); facts.replaceChildren(); }
    crumbsUp(); showCard();
  });
  const api = {
    sel: () => st.sel, studied: () => st.studied, cov: () => st.cov,
    open: (x) => select(x), toBlock: () => { const p = parseAddr(st.sel); if (p) { if (st.view !== 'block' || st.block !== p[0]) openBlock(p[0]); cv.focus({ preventScroll: true }); cv.scrollIntoView({ block: 'nearest', behavior: REDUCE ? 'auto' : 'smooth' }); } },
    drawn: () => thread(),
  };
  function select(a, t, o = {}) {
    const p = parseAddr(a); if (!p || p[0] > 15 || p[1] > 1535) return;
    const was = st.sel;
    st.sel = a; if (t != null) LENS.st.want = t;
    if (st.view !== 'block' || st.block !== p[0]) openBlock(p[0], false); else draw();
    crumbsUp(); if (was !== a) showCard(); writeURL(!o.replace);
    if (o.keep) cv.focus({ preventScroll: true });
  }
  async function showCard() {
    const a = st.sel;
    const back = BCQ.origin ? h('button', { class: 'btn xback', type: 'button', text: `↩ ${BCQ.origin.label}`, onclick: () => BCQ.back() }) : deep ? h('a', { class: 'btn xback', href: '#article', text: '↑ Read the article from the start' }) : null;
    if (!a) { card.replaceChildren(...[back, h('p', { class: 'xcard-p', text: st.view === 'block' ? `Choose any of layer ${st.block}’s 1,536 neurons to open its history.` : 'Choose a layer, then a neuron, or type an address such as B6U967.' })].filter(Boolean)); wire.replaceChildren(); return; }
    const p = parseAddr(a);
    const nb = h('div', { class: 'xnb' }, back, h('button', { class: 'btn', type: 'button', 'aria-label': 'Previous neuron', text: `← U${Math.max(0, p[1] - 1)}`, disabled: p[1] === 0, onclick: () => select(`B${p[0]}U${p[1] - 1}`, null, { replace: true }) }), h('button', { class: 'btn', type: 'button', 'aria-label': 'Next neuron', text: `U${Math.min(1535, p[1] + 1)} →`, disabled: p[1] === 1535, onclick: () => select(`B${p[0]}U${p[1] + 1}`, null, { replace: true }) }), mini(p));
    const inner = h('div', { class: 'xcard-in' });
    card.replaceChildren(nb, inner);
    await LENS.render(inner, a, api);
  }
  function mini(p) {
    const svg = svgEl(132, 44, `Layer ${p[0]} of 16, neuron ${p[1]}`); svg.classList.add('xmini');
    for (let k = 0; k < 16; k++) svg.append(h('rect', { x: 2 + k * 8, y: k === p[0] ? 4 : 10, width: 6, height: k === p[0] ? 36 : 24, rx: 1.5, fill: k === p[0] ? 'var(--amber)' : 'var(--ink-4)', opacity: k === p[0] ? 1 : 0.5 }));
    svg.append(h('rect', { x: 2 + p[0] * 8 + 1, y: 4 + Math.floor(p[1] / 48) * (36 / 32), width: 4, height: 1.6, fill: 'var(--paper)' }));
    return svg;
  }
  // the hairline: from the selected cell down into its history
  function thread() {
    const sp = parseAddr(st.sel); if (!sp || st.view !== 'block') { wire.replaceChildren(); return; }
    requestAnimationFrame(() => {
      const plot = card.querySelector('.hist-cv') || card.querySelector('.hist-none'); if (!plot || anim) return;
      const G = grid(), sr = sec.getBoundingClientRect(), cr = cv.getBoundingClientRect(), k = cr.width / W, [x, y] = G.at(sp[1]);
      const ax = cr.left - sr.left + (x + G.cs / 2) * k, ay = cr.top - sr.top + (y + G.cs + 3) * k, pr = plot.getBoundingClientRect();
      const bx = pr.left - sr.left + 14, by = pr.top - sr.top;
      wire.setAttribute('viewBox', `0 0 ${sr.width} ${sr.height}`); wire.style.width = `${sr.width}px`; wire.style.height = `${sr.height}px`;
      const d = `M${ax},${ay} C${ax},${(ay + by) / 2} ${bx},${(ay + by) / 2} ${bx},${by}`;
      wire.replaceChildren(h('path', { d, class: 'xw-p' }), h('circle', { cx: bx, cy: by, r: 3.5, class: 'xw-d' }));
      if (!REDUCE) { wire.classList.remove('go'); void wire.getBoundingClientRect(); wire.classList.add('go'); }
    });
  }
  function legendUp() {
    const items = [h('span', {}, h('i', { style: 'background:var(--plate-dot)' }), st.cov ? `individual history · ${cm(st.cov.available)} neurons` : 'recorded at every state')];
    if (st.cov) items.push(h('span', {}, h('i', { class: 'hollow' }), `outside the display atlas · ${cm(24576 - st.cov.available)}`));
    items.push(...Object.values(KIND).map(([t, c]) => h('span', {}, h('i', { class: 'dot', style: `background:var(--${c})` }), `${t} series released`)));
    legendEl.replaceChildren(...items, covNote);
  }
  onWidth(m, (w) => { W = Math.min(w - 44, 1196); draw(); thread(); });
  crumbsUp(); legendUp(); draw(); showCard();
  HIST.coverage().then((c) => { if (!c) return; st.cov = c; covNote.textContent = ''; legendUp(); draw(); if (st.view === 'block') blockFacts(); })
    .catch((e) => { covNote.textContent = `Display-atlas coverage unavailable (${e.message}).`; });
  try {
    const kinds = await DB.q("SELECT addr, kind, MIN(label) AS label FROM series WHERE traj = 'Reference' GROUP BY addr, kind");
    const refs = await DB.q("SELECT addr, sections FROM neuron WHERE addr NOT IN (SELECT addr FROM series WHERE traj = 'Reference')");
    st.studied = kinds.map((r) => ({ addr: r.addr, kind: r.kind, label: r.label })).concat(refs.map((r) => ({ addr: r.addr, kind: 'reference', label: r.sections ? `discussed in §${r.sections.split(',').join(', §')}` : 'discussed in the article' })));
    if (st.view === 'block') { blockFacts(); draw(1); crumbsUp(); }
  } catch (e) { facts.replaceChildren(h('p', { class: 'na', text: `The database could not be loaded (${e.message}).` })); }
  window.BCX = { open: (a, t) => select(a, t) };
  BCQ.drain();
};

// ---- js/methods.js
// ---------- §5 · one forward pass, four measurements (a schematic) ----------
// The path through one token carries the notation from the text: x, z = RMSNorm(x), the
// products a, the writer D and h = x + Da. Each method attaches where it observes. No
// method is ranked; the original table stays in the source view.
const M4 = [
  { k: 'native', n: 'Native neuron', fit: 'None', act: ['Read one signed product from ', ['i', 'a'], '.'], out: 'Signed response at a fixed address' },
  { k: 'sae', n: 'Sparse autoencoder', fit: 'Train on a collection of activations.', act: ['Encode ', ['i', 'h'], ' in the learned dictionary.'], out: 'Strengths of the active features' },
  { k: 'jac', n: 'Jacobian lens', fit: 'Average derivatives over a corpus.', act: ['Map ', ['i', 'h'], ' forward, then project to logits.'], out: 'Predicted preference between answers' },
  { k: 'patch', n: 'Activation patching', fit: 'None. Choose a donor prompt.', act: ['Swap the activation and rerun the rest.'], out: 'Change in the model’s actual prediction' },
];
FIG.methods = (m) => {
  const art = h('div', { class: 'bc5-art' });
  const rich = (parts) => parts.map((p) => (Array.isArray(p) ? h(p[0], { text: p[1] }) : p));
  const badge = (i, k) => h('span', { class: `bc5-badge bc5-${k}`, 'aria-hidden': 'true', text: String(i + 1) });
  const rows = h('div', { class: 'bc5-rows', role: 'table', 'aria-label': 'Four methods: separate fit, action at each observation, and what each returns' },
    h('div', { class: 'bc5-row bc5-hd', role: 'row' }, ['Method', 'Separate fit', 'At each observation', 'What you learn'].map((t) => h('span', { role: 'columnheader', text: t }))),
    M4.map((r, i) => h('div', { class: `bc5-row bc5-r-${r.k}`, role: 'row' },
      h('b', { class: 'bc5-name', role: 'rowheader' }, badge(i, r.k), r.n),
      h('span', { class: 'bc5-cell', role: 'cell' }, h('span', { class: 'bc5-lab', text: 'Fit · ' }), r.fit),
      h('span', { class: 'bc5-cell', role: 'cell' }, h('span', { class: 'bc5-lab', text: 'Action · ' }), ...rich(r.act)),
      h('span', { class: 'bc5-cell bc5-out', role: 'cell' }, h('span', { class: 'bc5-lab', text: 'Result · ' }), r.out))));
  m.append(h('div', { class: 'inst bc5-mc' }, head('Schematic', 'One forward pass, four measurements', 'one token, one layer · no ranking of methods'), art, rows));

  const T = (x, y, t, o = {}) => h('text', { x, y, ...o }, ...(Array.isArray(t) ? t.map((s) => (Array.isArray(s) ? h('tspan', { 'font-style': 'italic', text: s[1] }) : h('tspan', { text: s }))) : [h('tspan', { text: t })]));
  const node = (x, y, w, hh, label, cls = '') => [h('rect', { x: x - w / 2, y: y - hh / 2, width: w, height: hh, rx: 6, class: `bc5-node ${cls}` }), T(x, y + 5, label, { class: 'bc5-nt', 'text-anchor': 'middle' })];
  const arrow = (x1, y1, x2, y2, cls = 'bc5-wire') => { const a = Math.atan2(y2 - y1, x2 - x1), s = 6; return [h('line', { x1, y1, x2, y2, class: cls }), h('path', { d: `M${x2},${y2}L${x2 - s * Math.cos(a - 0.45)},${y2 - s * Math.sin(a - 0.45)}L${x2 - s * Math.cos(a + 0.45)},${y2 - s * Math.sin(a + 0.45)}z`, class: `${cls}-h` })]; };
  const tap = (x, y, i, k) => [h('circle', { cx: x, cy: y, r: 11, class: `bc5-tap bc5-${k}` }), T(x, y + 4.5, String(i + 1), { class: 'bc5-tapn', 'text-anchor': 'middle' })];

  // wide: left to right along the residual stream
  function wide(W) {
    const Ht = 300, y = 150, s = Math.min(1, W / 980), X = (v) => v * (W / 980);
    const xs = { x: X(40), norm: X(140), swi: X(275), a: X(372), D: X(450), plus: X(540), h: X(630), rest: X(770), out: X(905) };
    const svg = svgEl(W, Ht, 'Schematic. The residual x is normalized to z; the SwiGLU layer forms the products a; the writer D maps them back; the residual addition gives h = x + Da; the remaining layers produce logits. 1, a native neuron reads one product of a. 2, a sparse autoencoder encodes h. 3, a Jacobian lens maps h forward to vocabulary logits. 4, activation patching replaces a value with one from a donor prompt and reruns the rest.');
    svg.classList.add('bc5-svg');
    // skip connection, x to the addition
    svg.append(h('path', { d: `M${xs.x + 14},${y} L${xs.x + 26},${y} Q${xs.x + 40},${y} ${xs.x + 40},${y - 22} L${xs.x + 40},${y - 52} Q${xs.x + 40},${y - 64} ${xs.x + 54},${y - 64} L${xs.plus - 14},${y - 64} Q${xs.plus},${y - 64} ${xs.plus},${y - 50} L${xs.plus},${y - 16}`, class: 'bc5-wire bc5-skip' }));
    svg.append(...arrow(xs.plus, y - 30, xs.plus, y - 15));
    svg.append(T((xs.x + xs.plus) / 2, y - 72, 'residual', { class: 'bc5-small', 'text-anchor': 'middle' }));
    // the main path
    svg.append(...arrow(xs.x + 14, y, xs.norm - 44, y), ...arrow(xs.norm + 44, y, xs.swi - 66, y), ...arrow(xs.swi + 66, y, xs.D - 24, y), ...arrow(xs.D + 24, y, xs.plus - 15, y), ...arrow(xs.plus + 15, y, xs.rest - 66, y), ...arrow(xs.rest + 66, y, xs.out - 36, y));
    svg.append(T(xs.x, y + 6, [['i', 'x']], { class: 'bc5-sym', 'text-anchor': 'middle' }));
    svg.append(...node(xs.norm, y, 88, 40, 'RMSNorm'), T((xs.norm + 44 + xs.swi - 66) / 2, y - 10, [['i', 'z']], { class: 'bc5-sym-s', 'text-anchor': 'middle' }));
    svg.append(...node(xs.swi, y, 132, 48, 'SwiGLU products', 'bc5-main'), T(xs.swi, y + 44, '1,536 per layer', { class: 'bc5-small', 'text-anchor': 'middle' }));
    svg.append(...node(xs.D, y, 46, 40, [['i', 'D']]), T(xs.D, y + 40, 'writer', { class: 'bc5-small', 'text-anchor': 'middle' }));
    svg.append(h('circle', { cx: xs.plus, cy: y, r: 15, class: 'bc5-node' }), T(xs.plus, y + 6, '+', { class: 'bc5-sym', 'text-anchor': 'middle' }));
    svg.append(...node(xs.rest, y, 132, 40, 'remaining layers'), ...node(xs.out, y, 72, 40, 'logits'));
    svg.append(T(xs.a, y - 12, [['i', 'a']], { class: 'bc5-sym-s', 'text-anchor': 'middle' }), h('circle', { cx: xs.a, cy: y, r: 4.5, class: 'bc5-pt' }));
    svg.append(T(xs.h + 12, y + 26, [['i', 'h'], ' = ', ['i', 'x'], ' + ', ['i', 'Da']], { class: 'bc5-sym-s' }), T(xs.h, y - 14, [['i', 'h']], { class: 'bc5-sym-s', 'text-anchor': 'end', dx: -8 }), h('circle', { cx: xs.h, cy: y, r: 4.5, class: 'bc5-pt' }));
    // 1 · native neuron, at a
    svg.append(h('line', { x1: xs.a, y1: y - 26, x2: xs.a, y2: y - 98, class: 'bc5-lead bc5-native' }), ...tap(xs.a, y - 110, 0, 'native'), T(xs.a + 18, y - 106, 'read one product', { class: 'bc5-tl' }), T(xs.a + 18, y - 90, [['i', 'a'], '', ['i', 'ᵢ'], ' · already computed'], { class: 'bc5-small' }));
    // 2 · sparse autoencoder, at h
    svg.append(h('line', { x1: xs.h, y1: y - 6, x2: xs.h, y2: y - 98, class: 'bc5-lead bc5-sae' }), ...tap(xs.h, y - 110, 1, 'sae'), T(xs.h + 18, y - 106, 'encode h', { class: 'bc5-tl' }), T(xs.h + 18, y - 90, 'learned dictionary → features', { class: 'bc5-small' }));
    // 3 · Jacobian lens, at h, forward to vocabulary
    svg.append(h('path', { d: `M${xs.h},${y + 6} L${xs.h},${y + 86}`, class: 'bc5-lead bc5-jac' }), ...tap(xs.h, y + 98, 2, 'jac'));
    svg.append(T(xs.h + 18, y + 94, 'linear map, fitted on a corpus', { class: 'bc5-tl' }), T(xs.h + 18, y + 110, '→ vocabulary logits', { class: 'bc5-small' }));
    // 4 · activation patching: a donor value replaces a, then the suffix runs again
    svg.append(...tap(xs.a, y + 98, 3, 'patch'), ...arrow(xs.a, y + 86, xs.a, y + 10, 'bc5-wire bc5-patchw'));
    svg.append(T(xs.a - 18, y + 94, 'donor prompt', { class: 'bc5-tl', 'text-anchor': 'end' }), T(xs.a - 18, y + 110, 'replaces the value', { class: 'bc5-small', 'text-anchor': 'end' }));
    svg.append(h('path', { d: `M${xs.D - 22},${y + 32} Q${xs.D - 22},${y + 66} ${xs.D + 4},${y + 66} L${xs.out - 22},${y + 66} Q${xs.out},${y + 66} ${xs.out},${y + 26}`, class: 'bc5-rerun' }), ...arrow(xs.out, y + 34, xs.out, y + 22, 'bc5-wire bc5-patchw'));
    svg.append(T((xs.rest + xs.out) / 2 + 10, y + 82, 'the rest runs again', { class: 'bc5-small bc5-pc', 'text-anchor': 'middle' }));
    void s; return svg;
  }
  // narrow: top to bottom, taps beside the path
  function narrow(W) {
    const cx = 70, Ht = 640, svg = svgEl(W, Ht, 'Schematic, top to bottom. x is normalized to z; SwiGLU forms the products a; the writer D maps them back; the residual addition gives h = x + Da; the remaining layers produce logits. 1, a native neuron reads one product of a. 2, a sparse autoencoder encodes h. 3, a Jacobian lens maps h forward to vocabulary logits. 4, activation patching replaces a value with one from a donor prompt and reruns the rest.');
    svg.classList.add('bc5-svg');
    const y = { x: 22, norm: 78, swi: 160, a: 222, D: 282, plus: 350, h: 398, rest: 486, out: 578 };
    svg.append(T(cx, y.x + 6, [['i', 'x']], { class: 'bc5-sym', 'text-anchor': 'middle' }));
    svg.append(h('path', { d: `M${cx - 12},${y.x} L${22},${y.x} L${22},${y.plus} L${cx - 16},${y.plus}`, class: 'bc5-wire bc5-skip' }), ...arrow(cx - 30, y.plus, cx - 16, y.plus));
    svg.append(...arrow(cx, y.x + 12, cx, y.norm - 20), ...arrow(cx, y.norm + 20, cx, y.swi - 24), ...arrow(cx, y.swi + 24, cx, y.D - 20), ...arrow(cx, y.D + 20, cx, y.plus - 15), ...arrow(cx, y.plus + 15, cx, y.rest - 20), ...arrow(cx, y.rest + 20, cx, y.out - 20));
    svg.append(...node(cx, y.norm, 92, 36, 'RMSNorm'), ...node(cx, y.swi, 100, 44, 'SwiGLU', 'bc5-main'), ...node(cx, y.D, 44, 36, [['i', 'D']]));
    svg.append(h('circle', { cx, cy: y.plus, r: 15, class: 'bc5-node' }), T(cx, y.plus + 6, '+', { class: 'bc5-sym', 'text-anchor': 'middle' }), ...node(cx, y.rest, 100, 36, 'remaining'), ...node(cx, y.out, 72, 36, 'logits'));
    svg.append(T(cx - 12, (y.norm + y.swi) / 2 + 4, [['i', 'z']], { class: 'bc5-sym-s', 'text-anchor': 'end' }), h('circle', { cx, cy: y.a, r: 4.5, class: 'bc5-pt' }), T(cx - 12, y.a + 5, [['i', 'a']], { class: 'bc5-sym-s', 'text-anchor': 'end' }));
    svg.append(h('circle', { cx, cy: y.h, r: 4.5, class: 'bc5-pt' }), T(cx - 12, y.h + 5, [['i', 'h']], { class: 'bc5-sym-s', 'text-anchor': 'end' }));
    const tx = cx + 64, lab = (yy, i, k, a, b) => [h('line', { x1: cx + 6, y1: yy, x2: tx - 12, y2: yy, class: `bc5-lead bc5-${k}` }), ...tap(tx, yy, i, k), T(tx + 18, yy - 2, a, { class: 'bc5-tl' }), T(tx + 18, yy + 15, b, { class: 'bc5-small' })];
    svg.append(...lab(y.a - 12, 0, 'native', 'read one product', 'already computed'), ...lab(y.a + 30, 3, 'patch', 'donor value replaces it', 'then the rest runs again'));
    svg.append(...lab(y.h - 14, 1, 'sae', 'encode h', 'learned dictionary → features'), ...lab(y.h + 28, 2, 'jac', 'map h forward', 'fitted on a corpus → logits'));
    svg.append(h('path', { d: `M${cx + 34},${y.D - 14} L${cx + 34},${y.out}`, class: 'bc5-rerun' }), T(cx + 44, y.out - 4, 'the rest runs again', { class: 'bc5-small bc5-pc' }));
    svg.append(T(cx + 62, y.plus + 5, [['i', 'h'], ' = ', ['i', 'x'], ' + ', ['i', 'Da']], { class: 'bc5-sym-s' }));
    return svg;
  }
  onWidth(art, (w) => art.replaceChildren(w >= 620 ? wide(Math.min(w, 1000)) : narrow(w)));
};

// ---------- §13 · the transfer table as counts: which search carried over? ----------
FIG.transfer = (m) => {
  const tw = m.closest('figure')?.querySelector('.source table') || m.previousElementSibling?.querySelector?.('table');
  if (!tw) return failed(m, new Error('table not found'));
  const rows = [...tw.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim()));
  const hdr = [...tw.querySelectorAll('thead th')].map((c) => c.textContent.trim());
  const frac = (s) => { const r = /(\d+)\s*\/\s*(\d+)/.exec(s); return r ? [+r[1], +r[2]] : null; };
  const data = rows.map((r) => ({ name: r[0], a: frac(r[1]), b: frac(r[2]), tot: frac(r[3]) }));
  // the six-standard-error counts, read from the paragraph that states them
  const sec = document.getElementById('s-13'); let p6 = null;
  for (let e = sec; e && !(e.tagName === 'H2' && e !== sec); e = e.nextElementSibling) if (/six standard errors/.test(e.textContent)) { p6 = e; break; }
  const six = p6 && /left (\d+) eligible comparisons\. The corresponding counts were (\d+), (\d+) and (\d+)/.exec(p6.textContent.replace(/\s+/g, ' '));
  const role = ['transfer the address', 'control', 'search again'];
  const waffle = (n, d, cls, label) => h('span', { class: `tr-w ${cls}`, role: 'img', 'aria-label': label }, Array.from({ length: d }, (_, i) => h('i', { class: i < n ? 'on' : '' })));
  const body = h('div', { class: 'tr-g' },
    h('div', { class: 'tr-r tr-hd' }, h('span', { text: 'Selection in the public model' }), h('span', { text: hdr[1] || 'Eight-token key' }), h('span', { text: hdr[2] || 'Three-token key' }), h('span', { text: 'Total' })),
    data.map((r, i) => h('div', { class: `tr-r tr-${i}` },
      h('span', { class: 'tr-n' }, h('b', { text: r.name }), h('i', { text: role[i] || '' })),
      h('span', { class: 'tr-c' }, waffle(r.a[0], r.a[1], `tr-k${i}`, `${r.a[0]} of ${r.a[1]} passed`), h('span', { class: 'tr-v', text: `${r.a[0]}/${r.a[1]}` })),
      h('span', { class: 'tr-c' }, waffle(r.b[0], r.b[1], `tr-k${i}`, `${r.b[0]} of ${r.b[1]} passed`), h('span', { class: 'tr-v', text: `${r.b[0]}/${r.b[1]}` })),
      h('span', { class: 'tr-t' }, h('b', { text: `${r.tot[0]}` }), `/${r.tot[1]}`))));
  const sixBox = six ? h('div', { class: 'tr-six' }, h('p', { class: 'lab', text: `Requiring both mean effects to clear their thresholds by six standard errors · ${six[1]} eligible comparisons` }),
    h('div', { class: 'tr-six-g' }, data.map((r, i) => h('div', { class: 'tr-six-r' }, h('span', { class: 'tr-six-n', text: r.name }), waffle(+six[2 + i], +six[1], `tr-k${i}`, `${six[2 + i]} of ${six[1]}`), h('span', { class: 'tr-v', text: `${six[2 + i]}/${six[1]}` }))))) : null;
  m.append(h('div', { class: 'inst' }, head('Measured', 'Did the copying search transfer, or the address?', 'Reference to the public Ai2 model · one square per comparison'),
    h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'tr-sw on' }), 'passed'), h('span', {}, h('i', { class: 'tr-sw' }), 'did not pass')), body, sixBox,
    h('p', { class: 'note', text: 'The 27 comparisons are task–layer cases where the Reference candidate passed and the public model answered accurately. Counts of passing comparisons, not a share of all copying neurons.' })));
};

// ---------- §18 · single deletions that reverse the sign, at the same 6,994 inputs ----------
FIG.singles = (m) => {
  const tw = m.closest('figure')?.querySelector('.source table'); if (!tw) return failed(m, new Error('table not found'));
  const rows = [...tw.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim())).map(([t, n]) => ({ t, n: +n.replace(/,/g, '') }));
  const sec = document.getElementById('s-18'); let tot = null;
  for (let e = sec?.nextElementSibling; e && e.tagName !== 'H2'; e = e.nextElementSibling) { const r = /the same ([\d,]+) starting-token IDs/.exec(e.textContent); if (r) { tot = +r[1].replace(/,/g, ''); break; } }
  const plot = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Inputs where one deletion could reverse the sign', `block 5 · the same ${tot ? cm(tot) : ''} starting-token IDs at every age · log scale`), plot,
    h('p', { class: 'note', text: 'Starting-token counts on a logarithmic axis. Each bar is one sampled age; the same IDs throughout.' })));
  onWidth(plot, (W) => {
    const L = 76, R = 120, rh = 34, Ht = rows.length * rh + 30, mx = tot || Math.max(...rows.map((r) => r.n)), X = (v) => L + (Math.log10(Math.max(1, v)) / Math.log10(mx)) * (W - L - R);
    const svg = svgEl(W, Ht, rows.map((r) => `update ${r.t}: ${cm(r.n)} of ${tot ? cm(tot) : ''}`).join('; '));
    [1, 10, 100, 1000, mx].forEach((v) => svg.append(h('line', { x1: X(v), x2: X(v), y1: 4, y2: Ht - 24, class: 'lgrid' }), h('text', { x: X(v), y: Ht - 8, 'text-anchor': 'middle', class: 'lax', text: v === mx && tot ? `${cm(v)} (all)` : cm(v) })));
    rows.forEach((r, i) => { const y = 8 + i * rh; svg.append(h('text', { x: L - 10, y: y + 15, 'text-anchor': 'end', text: r.t }), h('rect', { x: L, y: y + 4, width: Math.max(2, X(r.n) - L), height: 16, rx: 2, fill: 'var(--read)', opacity: 0.8 }), h('text', { class: 'v', x: X(r.n) + 8, y: y + 16, text: cm(r.n) })); });
    plot.replaceChildren(svg);
  });
};

// ---- js/cinema.js
// ---------- the opening: the model takes shape, then one neuron's whole development plays out ----------
// Illustration: the Reference architecture as the article describes it (§5, §10). A token
// embedding, 16 blocks on a residual stream of width 384, each with 12 attention heads and a
// SwiGLU layer of 1,536 neurons, then RMSNorm and the vocabulary projection.
// Data, drawn on the illustration and labelled as measured where it is drawn:
//   · B14U639's history at every optimizer state 0–29,052 (the local review adapter's row:
//     weighted mean signed SwiGLU activation at 64 fixed natural-language positions);
//     nonfinite states are gaps: the pen lifts and nothing is interpolated;
//   · the learning rate at every update (learning-rate.json);
//   · B14U639's signed activation at site 29 at every update 40–60 (site-29.json).
const CINEMA = (() => {
  const COLS = 32, ROWS = 48, PZ = 30, FOCUS = { b: 14, u: 639 }, BLOCKS = 16, HEADS = 12, WIDTH = 384, T = 29052;
  const fu = { c: FOCUS.u % COLS, r: Math.floor(FOCUS.u / COLS) };
  const XS = -COLS / 2 - 10;
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const seg = (q, a, b) => Math.max(0, Math.min(1, (q - a) / (b - a)));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  // the plate's palette: the article's palette at its dark-theme values
  const IV = 'rgba(239,228,207,', AM = 'rgba(240,176,74,', WH = 'rgba(243,245,248,', SUB = 'rgba(160,168,182,', POS = 'rgba(255,107,94,', NEG = 'rgba(111,161,255,';
  const LANES = Array.from({ length: WIDTH }, (_, i) => [XS + ((i % 16) - 7.5) * 0.32, (Math.floor(i / 16) - 11.5) * 0.32]);
  const zAttn = (b) => b * PZ, zMlp = (b) => b * PZ + PZ * 0.55, Z0 = -PZ * 0.8, Z1 = (BLOCKS - 1) * PZ + PZ * 1.4;
  // phases of the opening, as fractions of its length
  const PH = { title: [0.035, 0.085], build: [0.095, 0.19], dive: [0.19, 0.33], turn: [0.33, 0.45], trace: [0.46, 0.93] };   // the title lingers, clears, then the model builds; the trajectory is the whole opening
  const WARP = 1.6;   // the cursor lingers where the neuron changes fastest; the axis itself stays linear
  const tAt = (q) => Math.round(T * Math.pow(seg(q, PH.trace[0] + 0.01, PH.trace[1] - 0.02), WARP));
  const qAt = (t) => PH.trace[0] + 0.01 + Math.pow(Math.max(0, Math.min(1, t / T)), 1 / WARP) * (PH.trace[1] - PH.trace[0] - 0.03);
  const lrFmt = (v) => { const e = Math.floor(Math.log10(v)), m = v / Math.pow(10, e); return `${m.toFixed(2)} × 10${String(e).replace('-', '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])}`; };
  const fmtV = (x) => (x === 0 ? '0' : `${x < 0 ? '−' : '+'}${Math.abs(x).toPrecision(3)}`);
  const S = 0.03, F = (v) => Math.asinh(v / S);   // signed, compressed vertical scale; its ticks are labelled in values
  function mount(panel, { anchors, onLabel, trace = null, lr = null }) {
    const cv = h('canvas', { class: 'cine-cv', 'aria-hidden': 'true' });
    panel.prepend(cv);
    let W = 0, H = 0, dpr = 1, last = -1, g0 = 0, R = null, Rstate = 'loading', hatchP = null;
    cv.addEventListener('remeasure', () => { last = -1; draw(g0); });
    const size = () => { const r = panel.getBoundingClientRect(); W = Math.round(r.width); H = Math.round(r.height); dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`; last = -1; hatchP = null; if (W) requestAnimationFrame(() => draw(g0)); };
    new ResizeObserver(size).observe(panel); size();
    const text = (g, t, x, y, a, { size = 11, color = SUB, align = 'left', weight = 400, font = 'BC Text', halo = false } = {}) => {
      if (a < 0.02) return; g.font = `${weight} ${size}px "${font}", system-ui, sans-serif`; g.textAlign = align;
      if (halo) { g.lineWidth = 4; g.strokeStyle = `rgba(12,14,18,${0.85 * a})`; g.strokeText(t, x, y); }
      g.fillStyle = `${color}${a})`; g.fillText(t, x, y);
    };
    // the frame of the measured history: plot box, learning-rate strip, shared timeline
    const geom = () => {
      const narrow = W < 640, tl = { x0: narrow ? 46 : 78, x1: W - (narrow ? 16 : 40), y: H - (narrow ? 40 : 44) };
      const lrB = tl.y - 10, lrT = tl.y - (narrow ? 30 : 34), dB = lrT - (narrow ? 22 : 26), dT = dB - (narrow ? 84 : 118), top = narrow ? 96 : 104;
      return { narrow, tl, top, bot: dT - (narrow ? 44 : 52), dT, dB, lrT, lrB };
    };
    const scale = (G) => {
      const mn = R ? Math.min(-0.02, R.mn) : -0.9, mx = R ? Math.max(0.02, R.mx) : 0.36, f0 = F(mn) - 0.15, f1 = F(mx) + 0.15;
      return (v) => G.top + ((f1 - F(v)) / (f1 - f0)) * (G.bot - G.top);
    };
    function draw(q) {
      g0 = q; if (!W || Math.abs(q - last) < 0.0002) return; last = q;
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const { narrow } = geom();
      const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#15181e'); bg.addColorStop(1, '#0b0d11'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      const lt = g.createRadialGradient(W * 0.1, H * 0.08, 0, W * 0.1, H * 0.08, Math.max(W, H) * 0.9); lt.addColorStop(0, 'rgba(255,236,210,0.06)'); lt.addColorStop(1, 'rgba(255,236,210,0)'); g.fillStyle = lt; g.fillRect(0, 0, W, H);
      const pB = ease(seg(q, ...PH.dive)), pC = ease(seg(q, ...PH.turn));
      if (q < PH.turn[0]) model(g, q, pB, narrow);
      else { turn(g, pC, narrow); history(g, q); }
    }
    const focal = (narrow) => Math.min(W, H) * (narrow ? 1.3 : 1.12);
    // ---- the whole model assembles; then the camera dives into layer 14 ----
    function model(g, q, pB, narrow) {
      const f = focal(narrow), build = seg(q, ...PH.build);
      const stackT = [XS * 0.4, narrow ? 4 : 2, (Z0 + Z1) / 2], focusP = [fu.c - COLS / 2 + 0.5, fu.r - ROWS / 2 + 0.5, zMlp(FOCUS.b)];
      const drift = Math.sin(q * 6) * 0.03 * (1 - pB);
      const yaw = mix((narrow ? -0.36 : -0.8) + drift, 0, pB), pitch = mix(narrow ? 0.62 : 0.26, 0, pB);
      const Tg = [mix(stackT[0], focusP[0], pB), mix(stackT[1], focusP[1], pB), mix(stackT[2], focusP[2], pB)];
      const dist = mix(narrow ? 430 : 415, 70, ease(pB));
      const fw = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      const C = [Tg[0] - fw[0] * dist, Tg[1] - fw[1] * dist, Tg[2] - fw[2] * dist];
      const cy = Math.cos(-yaw), sy = Math.sin(-yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sx0 = W * mix(narrow ? 0.56 : 0.63, 0.5, pB), sy0 = H * mix(narrow ? 0.5 : 0.46, 0.5, pB);
      const P = (x, y, z) => { const X = x - C[0], Y = y - C[1], Z = z - C[2]; const x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy; const y2 = Y * cp - z1 * sp, z2 = Y * sp + z1 * cp; return [sx0 + (f * x1) / z2, sy0 + (f * y2) / z2, z2]; };
      const vis = (p) => p[2] > 2;
      const others = 1 - sm(0.25, 0.85, pB);
      const labels = (1 - sm(0, 0.35, pB)) * sm(0.6, 1, build);
      const shown = (b) => sm(b / BLOCKS * 0.85, b / BLOCKS * 0.85 + 0.15, build);   // blocks arrive in order, embedding first
      if (others > 0.01) {
        const sa = others * sm(0, 0.25, build);
        g.lineWidth = 0.5; g.strokeStyle = `${IV}${0.07 * sa})`;
        g.beginPath(); for (let i = 0; i < WIDTH; i += 2) { const a = P(LANES[i][0], LANES[i][1], Z0), b = P(LANES[i][0], LANES[i][1], mix(Z0, Z1, sm(0, 1, build))); if (vis(a) && vis(b)) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } } g.stroke();
        const s0 = P(XS, 0, Z0), s1 = P(XS, 0, mix(Z0, Z1, build));
        g.lineWidth = 1.4; g.strokeStyle = `${IV}${0.42 * sa})`; if (vis(s0) && vis(s1)) { g.beginPath(); g.moveTo(s0[0], s0[1]); g.lineTo(s1[0], s1[1]); g.stroke(); }
        [[Z0, 'token embedding', 0], [Z1, 'RMSNorm · vocabulary projection', 1]].forEach(([z, t, k]) => { const al = k ? sm(0.85, 1, build) : sm(0, 0.15, build); const a = P(XS - 2.5, -4, z), b = P(XS + 2.5, 4, z); if (!vis(a) || !vis(b) || al < 0.01) return; g.fillStyle = `${IV}${0.5 * others * al})`; g.fillRect(Math.min(a[0], b[0]) - 3, Math.min(a[1], b[1]) - 3, Math.abs(b[0] - a[0]) + 6, Math.abs(b[1] - a[1]) + 6); if (narrow) return; const lx = k ? Math.min(a[0], b[0]) - 10 : Math.max(a[0], b[0]) + 10, ly = k ? Math.min(a[1], b[1]) - 10 : Math.max(a[1], b[1]) + 18; text(g, t, lx, ly, 0.9 * labels * al, { align: k ? 'right' : 'left' }); });
      }
      const order = [...Array(BLOCKS).keys()].sort((a, b) => P(0, 0, zMlp(b))[2] - P(0, 0, zMlp(a))[2]);
      for (const b of order) {
        const isF = b === FOCUS.b, arrive = shown(b), a = (isF ? 1 : others * sm(40, 160, P(0, 0, zMlp(b))[2])) * arrive;
        if (a < 0.01) continue;
        const za = zAttn(b), zm = zMlp(b);
        if (others > 0.01) [za - PZ * 0.16, zm - PZ * 0.16].forEach((z) => { const p = P(XS, 0, z); if (!vis(p)) return; const r = Math.max(1.2, 120 / p[2]); g.strokeStyle = `${IV}${0.55 * others * arrive})`; g.lineWidth = 0.8; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.stroke(); });
        const ae = (isF ? others : a);
        if (ae > 0.01) for (let k = 0; k < HEADS; k++) {
          const hx = -COLS / 2 + (k + 0.5) * (COLS / HEADS), hp = P(hx, -ROWS / 2 - 5, za), sp1 = P(XS, 0, za - PZ * 0.1), sp2 = P(XS, 0, za + PZ * 0.12);
          if (!vis(hp) || !vis(sp1) || !vis(sp2)) continue;
          g.strokeStyle = `${IV}${0.07 * ae})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(sp1[0], sp1[1]); g.lineTo(hp[0], hp[1]); g.lineTo(sp2[0], sp2[1]); g.stroke();
          g.fillStyle = `${IV}${0.55 * ae})`; g.beginPath(); g.arc(hp[0], hp[1], Math.max(0.8, 220 / hp[2]), 0, 7); g.fill();
        }
        const c4 = [[-COLS / 2 - 0.8, -ROWS / 2 - 0.8], [COLS / 2 + 0.8, -ROWS / 2 - 0.8], [COLS / 2 + 0.8, ROWS / 2 + 0.8], [-COLS / 2 - 0.8, ROWS / 2 + 0.8]].map(([x, y]) => P(x, y, zm));
        if (c4.some((p) => !vis(p))) continue;
        g.beginPath(); c4.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
        g.fillStyle = `${IV}${0.03 * a * others})`; g.fill(); g.strokeStyle = `${IV}${0.18 * a * others})`; g.lineWidth = 0.7; g.stroke();
        const r0 = P(XS, 0, zm - PZ * 0.1), w0 = P(XS, 0, zm + PZ * 0.14), lt = P(-COLS / 2 - 0.8, -ROWS / 2, zm), lb = P(-COLS / 2 - 0.8, ROWS / 2, zm);
        if (others > 0.01 && vis(r0) && vis(w0)) { g.strokeStyle = `${IV}${0.12 * a * others})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(r0[0], r0[1]); g.lineTo(lt[0], lt[1]); g.moveTo(r0[0], r0[1]); g.lineTo(lb[0], lb[1]); g.moveTo(lt[0], (lt[1] + lb[1]) / 2); g.lineTo(w0[0], w0[1]); g.stroke(); }
        const unit = f / P(0, 0, zm)[2], dens = Math.max(0.14, Math.min(1, unit / 5)), s = Math.max(0.7, unit * 0.42);
        g.fillStyle = `${IV}${a * dens * (isF ? mix(0.85, 0.5, sm(0.4, 0.9, pB)) : 0.85)})`;
        g.beginPath();
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const p = P(c - COLS / 2 + 0.5, r - ROWS / 2 + 0.5, zm); g.rect(p[0] - s / 2, p[1] - s / 2, s, s); }
        g.fill();
        if (isF) {
          const p = P(focusP[0], focusP[1], zm), on = sm(0.35, 0.75, pB);
          g.fillStyle = `${AM}${Math.max(0.6 * arrive, on)})`; g.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
          // the subject is marked from the first frame it exists
          const pulse = arrive * (1 - on) * sm(0.5, 1, build); if (pulse > 0.02) { g.strokeStyle = `${AM}${0.7 * pulse})`; g.lineWidth = 1; g.beginPath(); g.arc(p[0], p[1], 5 + 2 * Math.sin(q * 60), 0, 7); g.stroke(); }
          if (on > 0.02) {
            const rw = on * (1 - sm(0.8, 1, pB));
            g.strokeStyle = `${AM}${0.6 * rw})`; g.lineWidth = 1; g.beginPath(); if (vis(r0)) { g.moveTo(r0[0], r0[1]); g.lineTo(p[0], p[1]); } if (vis(w0)) { g.moveTo(p[0], p[1]); g.lineTo(w0[0], w0[1]); } g.stroke();
            text(g, 'reads: gate · up', (r0[0] + p[0]) / 2, (r0[1] + p[1]) / 2 - 8, 0.85 * rw * sm(0.45, 0.65, pB), { align: 'center' });
            g.strokeStyle = `${WH}${on * (1 - sm(0.88, 1, pB))})`; g.lineWidth = 1.2; g.strokeRect(p[0] - s * 1.6, p[1] - s * 1.6, s * 3.2, s * 3.2);
            onLabel({ x: p[0] + 14, y: p[1] - 22, a: on, t: 'B14U639' });
          } else onLabel(null);
        }
        if (labels > 0.02 && b === 0 && !narrow) { const ph = P(COLS / 2 + 1, -ROWS / 2 - 5, za), pm = P(COLS / 2 + 1, ROWS / 2, zm); text(g, 'SwiGLU · 1,536 neurons', pm[0] + 10, pm[1] + 16, 0.85 * labels); text(g, 'attention · 12 heads', ph[0] - 6, ph[1] - 12, 0.85 * labels, { align: 'right' }); }
      }
      if (labels > 0.02) { const p = P(XS, 0, (Z0 + Z1) / 2), t = `residual stream · width ${WIDTH} · 16 blocks`; if (!narrow) { if (p[0] - 14 > 230) text(g, t, p[0] - 14, p[1] + 28, 0.85 * labels, { align: 'right' }); else text(g, t, Math.max(14, p[0] + 14), p[1] + 28, 0.85 * labels); } }
      const ia = sm(0.3, 0.6, build) * (1 - sm(0.2, 0.5, pB)); if (ia > 0.02) text(g, 'illustration · the Reference model’s structure', narrow ? 18 : 28, narrow ? 28 : 34, 0.75 * ia, { size: narrow ? 10.5 : 11.5 });
      text(g, 'layer 14 · 12 heads · 1,536 SwiGLU neurons', 28, H - 22, 0.85 * sm(0.55, 0.75, pB) * (1 - sm(0.9, 1, pB)), { size: 12 });
    }
    // ---- one neuron's row, drawn from its measured values; min and max kept in every pixel column ----
    function path(g, lo, hi, xOf, Y, t0, t1) {
      const a = Math.max(Math.ceil(lo), t0, 0), b = Math.min(Math.floor(hi), t1, T); if (b < a) return;
      const perPx = (hi - lo) / Math.max(1, Math.abs(xOf(hi) - xOf(lo)));
      g.beginPath();
      if (perPx > 1) {
        let col = null, f = 0, mn = 0, mx = 0, z = 0, has = false, pen = false;
        const flush = () => { if (!has) return; const x = col + 0.5; if (pen) g.lineTo(x, Y(f)); else g.moveTo(x, Y(f)); g.lineTo(x, Y(mn)); g.lineTo(x, Y(mx)); g.lineTo(x, Y(z)); pen = true; };
        for (let t = a; t <= b; t++) {
          const k = Math.floor(xOf(t)), v = R.v[t];
          if (k !== col) { flush(); col = k; has = false; }
          if (!Number.isFinite(v)) { flush(); has = false; pen = false; continue; }
          if (!has) { f = mn = mx = z = v; has = true; } else { if (v < mn) mn = v; if (v > mx) mx = v; z = v; }
        }
        flush();
      } else { let pen = false; for (let t = a; t <= b; t++) { const v = R.v[t]; if (!Number.isFinite(v)) { pen = false; continue; } if (pen) g.lineTo(xOf(t), Y(v)); else g.moveTo(xOf(t), Y(v)); pen = true; } }
    }
    // the min–max ribbon: every pixel column spans the lowest and highest value it covers
    function band(g, lo, hi, xOf, Y, t0, t1) {
      const a = Math.max(Math.ceil(lo), t0, 0), b = Math.min(Math.floor(hi), t1, T); if (b < a) return false;
      const cols = []; let col = null, mn = 0, mx = 0, has = false;
      const push = () => { if (has) cols.push([col, mn, mx]); else if (col != null) cols.push(null); };
      for (let t = a; t <= b; t++) { const k = Math.floor(xOf(t)), v = R.v[t]; if (k !== col) { push(); col = k; has = false; } if (!Number.isFinite(v)) { if (has) { cols.push([col, mn, mx]); has = false; } cols.push(null); continue; } if (!has) { mn = mx = v; has = true; } else { if (v < mn) mn = v; if (v > mx) mx = v; } }
      push();
      g.beginPath();
      let run = [];
      const flush = () => { if (!run.length) return; run.forEach(([x, , m], i) => (i ? g.lineTo(x + 0.5, Y(m) - 0.4) : g.moveTo(x + 0.5, Y(m) - 0.4))); for (let i = run.length - 1; i >= 0; i--) g.lineTo(run[i][0] + 0.5, Y(run[i][1]) + 0.4); g.closePath(); run = []; };
      for (const c of cols) { if (!c) flush(); else run.push(c); } flush();
      return true;
    }
    const perPx = (lo, hi, xOf) => (hi - lo) / Math.max(1, Math.abs(xOf(hi) - xOf(lo)));
    function gaps(g, lo, hi, xOf, y0, y1, a) {
      if (!R || a < 0.02) return;
      if (!hatchP) { const k = document.createElement('canvas'); k.width = k.height = 6; const x = k.getContext('2d'); x.strokeStyle = 'rgba(160,168,182,0.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 6); x.lineTo(6, 0); x.stroke(); hatchP = g.createPattern(k, 'repeat'); }
      g.save(); g.globalAlpha = a; g.fillStyle = hatchP;
      for (const [s, e] of R.gaps) { if (e < lo || s > hi) continue; const x0 = xOf(Math.max(lo, s - 0.5)), x1 = xOf(Math.min(hi, e + 0.5)); g.fillRect(x0, y0, Math.max(1, x1 - x0), y1 - y0); }
      g.restore();
    }
    const glowStroke = (g, col, a, w = 1.15) => { g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = `${col}${0.13 * a})`; g.lineWidth = w + 4; g.stroke(); g.strokeStyle = `${col}${0.95 * a})`; g.lineWidth = w; g.stroke(); };
    // ---- the layer turns a quarter turn; each row of neurons extends into its history ----
    function turn(g, c, narrow) {
      const G = geom(), f = focal(narrow), s0 = f / 70, th = c * Math.PI / 2, cs = Math.cos(th), sn = Math.sin(th);
      const yS = (r) => H / 2 + s0 * (r - fu.r), yE = (r) => mix(G.top - 10, G.bot + 10, (r + 0.5) / ROWS);
      const Y = scale(G), y0F = Y(0);
      const X0 = mix(W / 2, G.tl.x0, c), sT = (G.tl.x1 - G.tl.x0) / T, Tc = T * c;
      const s = s0 * 0.42 * (1 - c * 0.75), dimRows = 1 - 0.75 * sm(0.75, 1, c) - 0.25 * sm(PH.turn[1], PH.trace[0] + 0.06, g0);
      for (let r = 0; r < ROWS; r++) {
        if (r === fu.r) continue;
        const y = mix(yS(r), yE(r), c);
        if (y < -20 || y > H + 20) continue;
        const xa = X0 + s0 * (0 - fu.c) * cs, xb = X0 + s0 * (COLS - 1 - fu.c) * cs + sT * Tc * sn;
        g.strokeStyle = `${IV}${0.11 * sm(0.2, 0.9, c) * dimRows})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(Math.min(xa, X0), y); g.lineTo(xb, y); g.stroke();
        for (let k = 0; k < COLS; k++) {
          const u = k - fu.c, x0 = X0 + s0 * u * cs, x1 = x0 + sT * Tc * sn;
          const la = 0.09 * (1 - (k / COLS) * 0.6) * (1 - c) * sm(0, 0.2, c); if (x1 - x0 > 1 && la > 0.004) { g.strokeStyle = `${IV}${la})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
          const da = 0.5 * (1 - c); if (da > 0.01) { g.fillStyle = `${IV}${da})`; g.fillRect(x0 - s / 2, y - s / 2, s, s); }
        }
      }
      // B14U639's own row: not a straight thread but its measured values, growing with the turn
      const yR = mix(yS(fu.r), y0F, c), x0 = X0, xOf = (t) => x0 + sT * t * sn, rise = sm(0.25, 1, c);
      if (R) {
        const Yt = (v) => mix(yR, Y(v), rise);
        if (band(g, 0, T, xOf, Yt, 0, Math.round(Tc))) { g.fillStyle = `${AM}${c > 0.98 ? 0.75 - 0.6 * sm(PH.trace[0], PH.trace[0] + 0.05, g0) : 0.75})`; g.fill(); }
      } else { g.strokeStyle = `${AM}0.95)`; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x0, yR); g.lineTo(Math.max(x0 + 1, xOf(Tc)), yR); g.stroke(); }
      g.fillStyle = `${AM}${1 - c})`; g.fillRect(x0 - s / 2, yR - s / 2, s, s);
      onLabel({ x: x0 + 14, y: yR - 22, a: 1 - sm(0, 0.5, c), t: 'B14U639' });
      const a = sm(0.3, 0.8, c) * (1 - sm(PH.turn[1] - 0.012, PH.trace[0] + 0.004, g0));
      text(g, 'illustration · every row of the layer opens into its history; one of them is measured here', W - 28, H - 22, 0.8 * a, { size: 12, align: 'right' });
    }
    // ---- every update near the cursor, magnified, on its own linear scale ----
    function detail(g, G, X, Y, t, on) {
      const { tl, narrow } = G, span = narrow ? 200 : 320, a = Math.max(0, Math.min(T - span, t - span * 0.8)), b = a + span;
      const xd = (u) => mix(tl.x0, tl.x1, (u - a) / span);
      let m = 0; for (let u = a; u <= b; u++) { const v = R.v[u]; if (Number.isFinite(v)) m = Math.max(m, Math.abs(v)); } m = Math.max(m * 1.12, 0.004);
      const mid = (G.dT + G.dB) / 2, Yd = (v) => mid - (v / m) * (G.dB - G.dT) / 2;
      // the bracket on the overview, and the lens lines down to the track
      const xa = X(a), xb = X(b);
      g.fillStyle = `${WH}${0.07 * on})`; g.fillRect(xa, G.top - 4, Math.max(2, xb - xa), G.bot - G.top + 8);
      g.strokeStyle = `${WH}${0.28 * on})`; g.lineWidth = 1; g.beginPath(); g.moveTo(xa, G.bot + 18); g.lineTo(tl.x0, G.dT - 4); g.moveTo(xb, G.bot + 18); g.lineTo(tl.x1, G.dT - 4); g.stroke();
      g.fillStyle = `rgba(10,12,16,${0.6 * on})`; g.fillRect(tl.x0, G.dT - 4, tl.x1 - tl.x0, G.dB - G.dT + 8);
      g.fillStyle = `${SUB}${0.4 * on})`; g.fillRect(tl.x0, Math.round(mid), tl.x1 - tl.x0, 1);
      gaps(g, a, b, xd, G.dT - 4, G.dB + 4, 0.8 * on);
      // behind the cursor in full, ahead of it faint
      [[a, t, 0.95], [t, b, 0.25]].forEach(([u0, u1, al]) => {
        g.beginPath(); let pen = false; for (let u = u0; u <= u1; u++) { const v = R.v[u]; if (!Number.isFinite(v)) { pen = false; continue; } if (pen) g.lineTo(xd(u), Yd(v)); else g.moveTo(xd(u), Yd(v)); pen = true; }
        g.lineJoin = 'round'; g.strokeStyle = `${AM}${al * on})`; g.lineWidth = 1.3; g.stroke();
      });
      g.fillStyle = `${AM}${0.9 * on})`; for (let u = a; u <= t; u++) { const v = R.v[u]; if (Number.isFinite(v)) { g.beginPath(); g.arc(xd(u), Yd(v), narrow ? 1.1 : 1.4, 0, 7); g.fill(); } }
      const v = R.v[t]; g.strokeStyle = `${WH}${0.5 * on})`; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(xd(t) + 0.5, G.dT - 4); g.lineTo(xd(t) + 0.5, G.dB + 4); g.stroke(); g.setLineDash([]);
      if (Number.isFinite(v)) { g.fillStyle = `${v >= 0 ? POS : NEG}${on})`; g.beginPath(); g.arc(xd(t), Yd(v), 3.6, 0, 7); g.fill(); }
      text(g, `every update · ${cm(a)}–${cm(b)} · linear scale, ±${fmtV(m).slice(1)}`, tl.x0 + 8, G.dT + 9, 0.8 * on, { size: 10.5, color: WH, halo: true });
      text(g, '0', tl.x0 - 8, mid + 4, 0.7 * on, { size: 10.5, align: 'right' });
    }
    // ---- the measured history: a cursor walks all 29,052 updates, the readings ride with it ----
    function history(g, q) {
      const G = geom(), { narrow, tl } = G, base = sm(PH.trace[0] - 0.01, PH.trace[0] + 0.04, q), on = base;
      if (base < 0.01) return;
      const X = (t) => mix(tl.x0, tl.x1, t / T), Y = scale(G), t = tAt(q);
      // axes and keys
      if (R) {
        const ticks = [-0.5, -0.2, -0.05, 0, 0.05, 0.2].filter((v) => v >= R.mn * 1.05 && v <= R.mx * 1.05 || v === 0);
        ticks.forEach((v) => { const y = Math.round(Y(v)) + 0.5; g.fillStyle = `${SUB}${(v === 0 ? 0.42 : 0.12) * on})`; g.fillRect(tl.x0, y, tl.x1 - tl.x0, 1); text(g, v === 0 ? '0' : fmtV(v).replace(/0+$/, '').replace(/\.$/, ''), tl.x0 - 8, y + 4, 0.75 * on, { size: 10.5, align: 'right' }); });
        text(g, 'above zero', tl.x0 + 8, G.top + 12, 0.85 * on, { size: 10.5, weight: 600, color: POS }); text(g, 'below zero', tl.x0 + 8, G.bot - 6, 0.85 * on, { size: 10.5, weight: 600, color: NEG });
        gaps(g, 0, T, X, G.bot + 8, G.bot + 14, 0.9 * on); text(g, 'gaps', tl.x0 - 8, G.bot + 15, 0.7 * on, { size: 10, align: 'right' });
      }
      const key = narrow ? 'measured · B14U639 · every optimizer state' : 'measured · B14U639 · weighted mean signed SwiGLU activation at 64 fixed natural-language positions · every optimizer state · compressed signed scale';
      text(g, key, narrow ? 18 : 28, narrow ? 64 : 70, 0.85 * on, { size: narrow ? 10 : 11.5, color: AM });
      if (narrow) text(g, 'weighted mean signed SwiGLU activation · 64 fixed positions', 18, 79, 0.75 * on, { size: 10 });
      // the line: drawn ahead of the cursor in shadow, behind it in full
      if (R) {
        if (band(g, 0, T, X, Y, t, T)) { g.fillStyle = `${AM}${0.13 * base})`; g.fill(); }
        if (band(g, 0, T, X, Y, 0, t)) { g.fillStyle = `${AM}${0.78 * base})`; g.fill(); }
        detail(g, G, X, Y, t, on);
      } else text(g, 'B14U639’s measured history is served by the local review adapter, which is not running.', tl.x0, (G.top + G.bot) / 2, 0.85 * on, { size: 12.5, color: WH });
      // learning rate, its own strip, its own unit
      if (lr) {
        let mxl = 0; for (let i = 0; i < lr.length; i += 7) mxl = Math.max(mxl, lr[i]);
        const Yl = (v) => G.lrB - (v / mxl) * (G.lrB - G.lrT), step = Math.max(1, Math.floor(T / (tl.x1 - tl.x0)));
        g.beginPath(); for (let u = 1; u <= T; u += step) { const x = X(u), y = Yl(lr[u - 1]); if (u === 1) g.moveTo(x, y); else g.lineTo(x, y); }
        g.strokeStyle = `${SUB}${0.5 * on})`; g.lineWidth = 1; g.stroke();
        g.save(); g.beginPath(); g.rect(tl.x0, G.lrT - 2, Math.max(0, X(t) - tl.x0), G.lrB - G.lrT + 4); g.clip();
        g.beginPath(); for (let u = 1; u <= T; u += step) { const x = X(u), y = Yl(lr[u - 1]); if (u === 1) g.moveTo(x, y); else g.lineTo(x, y); } g.strokeStyle = `${WH}${0.9 * on})`; g.stroke(); g.restore();
        if (narrow) text(g, 'learning rate', tl.x1, G.lrT - 4, 0.75 * on, { size: 10, align: 'right' }); else text(g, 'learning rate', tl.x0 - 8, G.lrB - 2, 0.75 * on, { size: 10, align: 'right' });
      }
      // the shared timeline: optimizer states 0 to 29,052
      g.fillStyle = `${SUB}${0.3 * on})`; g.fillRect(tl.x0, tl.y, tl.x1 - tl.x0, 1);
      [0, 5000, 10000, 15000, 20000, 25000, T].forEach((u) => { const x = Math.round(X(u)); g.fillRect(x, tl.y, 1, 4); if (!narrow || u === 0 || u === T || u === 15000) text(g, cm(u), x, tl.y + 16, 0.7 * on, { size: 10.5, align: u === 0 ? 'left' : u === T ? 'right' : 'center' }); });
      g.fillStyle = `${WH}${0.9 * on})`; g.fillRect(tl.x0, tl.y - 1, X(t) - tl.x0, 2);
      // the cursor and its readings
      const cx = X(t), v = R ? R.v[t] : NaN, ok = Number.isFinite(v), gp = R && !ok ? R.gaps.find(([s, e]) => t >= s && t <= e) : null;
      g.strokeStyle = `${WH}${0.35 * on})`; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(cx + 0.5, G.top - 6); g.lineTo(cx + 0.5, G.bot + 16); g.moveTo(cx + 0.5, G.lrT - 4); g.lineTo(cx + 0.5, tl.y); g.stroke(); g.setLineDash([]);
      g.fillStyle = `${WH}${on})`; g.beginPath(); g.moveTo(cx, tl.y - 3); g.lineTo(cx - 4.5, tl.y - 10); g.lineTo(cx + 4.5, tl.y - 10); g.closePath(); g.fill();
      let hy = (G.top + G.bot) / 2;
      if (ok) { hy = Y(v); const col = v >= 0 ? POS : NEG; g.fillStyle = `${col}${0.25 * on})`; g.beginPath(); g.arc(cx, hy, 9, 0, 7); g.fill(); g.fillStyle = `${col}${on})`; g.beginPath(); g.arc(cx, hy, 4, 0, 7); g.fill(); g.strokeStyle = `rgba(12,14,18,${on})`; g.lineWidth = 1.5; g.stroke(); }
      const lines = [[`update ${cm(t)}`, WH, 650, narrow ? 13 : 15]];
      if (R) lines.push(ok ? [`${fmtV(v)}  ${v >= 0 ? 'above zero' : 'below zero'}`, v >= 0 ? POS : NEG, 650, narrow ? 12 : 13] : [`no displayed value · gap ${cm(gp[0])}${gp[1] > gp[0] ? `–${cm(gp[1])}` : ''}`, SUB, 500, narrow ? 11 : 12]);
      if (lr && t >= 1) lines.push([`learning rate ${lrFmt(lr[t - 1])}`, SUB, 400, narrow ? 10.5 : 11.5]);
      const lh = narrow ? 17 : 19; g.font = `650 ${narrow ? 13 : 15}px "BC Text", system-ui, sans-serif`;
      const cw = Math.max(...lines.map(([s, , wt, sz]) => { g.font = `${wt} ${sz}px "BC Text", system-ui, sans-serif`; return g.measureText(s).width; })) + 24, ch = lines.length * lh + 14;
      const right = cx + 18 + cw < tl.x1, bx = Math.max(6, Math.min(W - cw - 6, narrow ? cx - cw / 2 : right ? cx + 18 : cx - 18 - cw)), by = narrow ? (hy > (G.top + G.bot) / 2 ? G.top : G.bot - ch) : Math.max(G.top, Math.min(G.bot - ch, hy - ch / 2));
      g.fillStyle = `rgba(14,16,21,${0.86 * on})`; g.strokeStyle = `${SUB}${0.25 * on})`; g.lineWidth = 1; g.beginPath(); g.roundRect ? g.roundRect(bx, by, cw, ch, 9) : g.rect(bx, by, cw, ch); g.fill(); g.stroke();
      g.fillStyle = `${AM}${on})`; g.fillRect(bx, by + 10, 2, ch - 20);
      lines.forEach(([s, col, wt, sz], i) => text(g, s, bx + 13, by + 7 + lh * (i + 0.72), on, { size: sz, weight: wt, color: col }));
    }
    const setRow = (r, state) => { R = r; Rstate = state; last = -1; draw(g0); };
    return { draw, el: cv, geom, setRow, state: () => Rstate, row: () => R };
  }
  return { mount, PH, tAt, qAt, lrFmt, fmtV, T };
})();

// ---- js/opening.js
// ---------- the opening: what happened to the strongest input? ----------
// One neuron (B14U639), one fixed input (site 29), 21 measured states, then the population
// count and its dependence on spacing. Small JSON assets only; no database on this path.
FIG.hero = async (m) => {
  const [{ data: S }, { data: SS }] = await Promise.all([DATA.series('site-29'), DATA.series('same-site')]);
  // what rides along the opening: measured values only, each labelled where it is drawn
  let lr = null;
  try { const { data: LR } = await DATA.series('learning-rate'); if (LR.firstUpdate === 1 && LR.values.length === 29052) lr = LR.values; } catch (_) { lr = null; }
  let row = null;   // B14U639 at every optimizer state, from the local review adapter
  const N = S.length, st20 = SS.find((r) => r.stride === 20);
  // the opening ends on its landing frame; Figure 1 carries the interval itself, so nothing else is pinned here
  const STEPS = [['Two checkpoints', 'At updates 40 and 60, site 29 is first of 240']];
  const kick = h('p', { class: 'op-k', text: 'B14U639 · layer 14, neuron 639 · fixed input site 29 of 240' });
  const title = h('p', { class: 'op-t' });
  const big = h('div', { class: 'op-big', 'aria-live': 'polite' });
  const stage = h('div', { class: 'op-stage' });
  const foot = h('p', { class: 'op-f' });
  const content = h('div', { class: 'op-content' });
  const panel = h('div', { class: 'hero op' });   // the opening is the trajectory alone; Figure 1 carries 40–60
  const find = h('button', { class: 'op-find', type: 'button', html: '<span>Find B14U639 in the model</span><i>→</i>', onclick: () => BCQ.open('B14U639', S[cur === 1 ? 6 : 0].t, { site: 29, from: find }) });
  // the cinematic prelude: live title over the illustration, then the measured graphic
  const head = document.querySelector('header.head');
  const label = h('div', { class: 'cine-label', 'aria-hidden': 'true' });
  const titleLayer = h('div', { class: 'cine-title' }, h('span', { class: 'tag cine-tag', text: 'Illustration' }));
  let cine = null, geo = null; panel.bcAnchors = () => anchors();
  const anchors = () => {
    const pr = panel.getBoundingClientRect(), svg = stage.querySelector('svg'), kr = kick.getBoundingClientRect();
    if (!svg || !geo) return { x40: pr.width * 0.12, x60: pr.width * 0.9, top: pr.height * 0.3, bottom: pr.height * 0.8, labelX: 26, labelY: 40, zero: pr.height * 0.45, unit: pr.height * 1.5 };
    const r = svg.getBoundingClientRect(), k = r.width / geo.W, X = (j) => r.left - pr.left + (geo.L + j * geo.cw + geo.cw / 2) * k;
    return { x40: X(0), x60: X(N - 1), top: r.top - pr.top + geo.top * k, bottom: r.top - pr.top + geo.bottom * k, labelX: kr.left - pr.left, labelY: kr.top - pr.top, zero: r.top - pr.top + geo.zero * k, unit: geo.unit * k };
  };
  const PRE = innerWidth < 640 ? 3.8 : 4.4;
  const stp = steps(m, STEPS.map((s) => s[0]), (i) => show(i), 0, { per: 0.35, ms: 2200, skimStep: 0, prelude: { vh: PRE, draw: (q) => drawIntro(q) } });
  stp.el.classList.add('op-bar'); stp.el.style.display = 'none';
  const replay = h('button', { class: 'follow op-replay', type: 'button', text: '↺ Back to the opening', onclick: () => scrollTo({ top: Math.max(0, scrollY + stp.track.getBoundingClientRect().top), behavior: REDUCE ? 'auto' : 'smooth' }) });
  content.append(h('div', { class: 'op-head' }, h('div', {}, kick, title), big), stage, h('div', { class: 'op-foot' }, stp.el, foot, h('span', { class: 'op-acts' }, replay, find)));
  m.append(panel);
  // ---- the opening follows the reader's scroll; nothing waits on a timer ----
  let introQ = 0, auto = 0;
  function drawIntro(q) {
    introQ = q;
    if (!cine || !live) return;
    cine.draw(q);
    const tq = Math.max(0, Math.min(1, (q - CINEMA.PH.title[0]) / (CINEMA.PH.title[1] - CINEMA.PH.title[0])));
    titleLayer.style.opacity = String(1 - tq); titleLayer.style.transform = `translateY(${-tq * 36}px)`; titleLayer.style.pointerEvents = tq > 0.5 ? 'none' : '';
    content.style.opacity = '0'; panel.classList.add('cine-on');
    const r = stp.track.getBoundingClientRect();
    ctlFloat.hidden = !(q < 0.995 && r.top < 64 && r.bottom > innerHeight);
    { const on = q > CINEMA.PH.trace[0] && q < CINEMA.PH.trace[1] + 0.005; scrub.hidden = !on; if (on && document.activeElement !== scrub) scrub.value = CINEMA.tAt(q); if (on) { const gm = cine.geom(); scrub.style.cssText = `left:${gm.tl.x0 - 8}px;width:${gm.tl.x1 - gm.tl.x0 + 16}px;top:${gm.tl.y - 16}px`; } }
  }
  const toArticle = () => { stopAuto(); const a = document.getElementById('abstract'); if (!a) return stp.toData(); scrollTo({ top: Math.max(0, scrollY + a.getBoundingClientRect().top - 72), behavior: REDUCE ? 'auto' : 'smooth' }); };
  const yOfQ = (q) => { const r = stp.track.getBoundingClientRect(); return Math.max(0, scrollY + r.top - 56) + q * PRE * innerHeight; };
  const said = h('p', { class: 'sr', 'aria-live': 'polite' });
  const describe = () => {
    if (introQ < CINEMA.PH.trace[0] || introQ > CINEMA.PH.trace[1] + 0.01) return '';
    const t = CINEMA.tAt(introQ), v = row?.v?.[t];
    const val = !row ? 'Its history is not available here.' : Number.isFinite(v) ? `B14U639: ${CINEMA.fmtV(v)}, ${v >= 0 ? 'above' : 'below'} zero, as the weighted mean signed SwiGLU activation at 64 fixed natural-language positions.` : 'B14U639 has no displayed value at this state.';
    return `Paused at update ${cm(t)} of 29,052. ${val}${lr && t >= 1 ? ` Learning rate ${CINEMA.lrFmt(lr[t - 1])}.` : ''}`;
  };
  const onInput = (e) => { if (e.target?.closest?.('.cine-scrub, .op-skipf')) return; stopAuto(); };
  const INPUTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  const stopAuto = () => { if (!auto) return; cancelAnimationFrame(auto); auto = 0; INPUTS.forEach((e) => removeEventListener(e, onInput)); said.textContent = describe(); };
  function playIntro() {
    if (auto) return;
    const y0 = yOfQ(0), end = yOfQ(1);
    const from = scrollY < y0 - 4 || scrollY > end - 10 ? y0 : scrollY, k0 = (from - y0) / Math.max(1, end - y0), dur = (innerWidth < 640 ? 20000 : 24000) * (1 - k0), t0 = performance.now();
    if (Math.abs(scrollY - from) > 2) scrollTo({ top: from, behavior: 'auto' });
    said.textContent = '';
    setTimeout(() => INPUTS.forEach((e) => addEventListener(e, onInput, { passive: true })), 50);
    const tick = (now) => { const k = Math.min(1, (now - t0) / Math.max(1, dur)), e = k0 + (1 - k0) * k; scrollTo({ top: y0 + (end - y0) * e, behavior: 'auto' }); if (k < 1) auto = requestAnimationFrame(tick); else { stopAuto(); played = true; } };
    auto = requestAnimationFrame(tick);
  }
  let played = false;
  panel.bcQ = (q) => { stopAuto(); scrollTo({ top: yOfQ(q), behavior: 'auto' }); };   // for review captures
  // the shared timeline is also a scrubber over every optimizer state
  const scrub = h('input', { class: 'cine-scrub', type: 'range', min: 0, max: CINEMA.T, step: 1, value: 0, 'aria-label': 'Optimizer update shown in the opening', hidden: true });
  scrub.addEventListener('input', () => { stopAuto(); scrollTo({ top: yOfQ(CINEMA.qAt(+scrub.value)), behavior: 'auto' }); said.textContent = ''; scrub.setAttribute('aria-valuetext', `update ${cm(+scrub.value)}`); });
  scrub.addEventListener('change', () => { said.textContent = describe(); });
  // one control: skip the opening and land on the abstract and TL;DR
  const skipFloat = h('button', { class: 'cine-pill op-skipf', type: 'button', text: 'Skip to the article ↓', 'aria-label': 'Skip the opening and go to the abstract', onclick: toArticle });
  const ctlFloat = h('div', { class: 'cine-float', hidden: true }, skipFloat);
  document.body.append(ctlFloat);
  // the composed still: reduced motion, skim, print, or a viewport too short to pin
  const still = h('div', { class: 'hero op cine-still', hidden: true });
  m.prepend(still);
  if (head) titleLayer.prepend(head);
  const stillPlot = h('div', { class: 'cine-still-plot' }); still.append(stillPlot);
  const stillCine = CINEMA.mount(stillPlot, { anchors: () => ({ x40: 0, x60: 0, top: 0, bottom: 0, labelX: 0, labelY: 0, zero: 0, unit: 0 }), onLabel: () => {}, lr });
  const STILL_Q = CINEMA.PH.trace[1] - 0.02;   // the composed frame: the whole history drawn, the cursor at 29,052
  still.append(h('p', { class: 'sr', text: 'B14U639, neuron 639 of layer 14, at every optimizer state from 0 to 29,052: its weighted mean signed SwiGLU activation at 64 fixed natural-language positions, on a compressed signed scale, with the learning rate beneath. Gaps are states without a displayed value.' }));
  const onLabel = (l) => { if (!l || l.a < 0.02) { label.style.opacity = '0'; return; } label.textContent = l.t; label.style.opacity = String(l.a); label.style.transform = `translate(${l.x}px, ${l.y}px)`; };
  if (!REDUCE) { cine = CINEMA.mount(panel, { anchors, onLabel, trace: S.map((d) => d.activation), lr }); panel.append(label, said, scrub); }
  HIST.row('B14U639').then((r) => { row = r.status === 'ok' ? r : null; [cine, stillCine].forEach((c) => c && c.setRow(row, row ? 'ok' : r.status)); })
    .catch(() => [cine, stillCine].forEach((c) => c && c.setRow(null, 'failed')));
  let live = null, printing = matchMedia('print').matches;
  addEventListener('beforeprint', () => { printing = true; arrange(); }); addEventListener('afterprint', () => { printing = false; arrange(); });
  const arrange = () => {
    const on = !REDUCE && !printing && stp.track.classList.contains('on');
    if (on === live) return; live = on;
    panel.classList.toggle('cine', on); still.hidden = on; panel.style.display = on ? '' : 'none';
    if (on) { panel.append(titleLayer); titleLayer.style.cssText = ''; requestAnimationFrame(() => TRACKS.forEach((f) => f())); drawIntro(introQ); autoplay(); }
    else { stopAuto(); ctlFloat.hidden = true; still.prepend(titleLayer); titleLayer.style.cssText = ''; content.style.opacity = '1'; panel.classList.remove('cine-on'); label.style.opacity = '0'; requestAnimationFrame(() => stillCine.draw(STILL_Q)); }
  };
  // autoplay once, when the opening is on screen and the reader has not already moved on
  let tried = false;
  function autoplay() {
    if (tried || played) return; tried = true;
    const deep = (location.hash && location.hash !== '#article') || /[?&]x[npb]=/.test(location.search) || scrollY > 40;
    if (deep) return;
    const go = () => { if (live && scrollY <= 40 && !document.hidden) playIntro(); };
    (document.fonts?.ready || Promise.resolve()).then(() => setTimeout(go, 2600));   // linger on the title first
  }
  new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) stopAuto(); })).observe(stp.track);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopAuto(); });
  addEventListener('bc-mode', () => requestAnimationFrame(arrange)); addEventListener('resize', () => requestAnimationFrame(arrange));
  new ResizeObserver(() => requestAnimationFrame(arrange)).observe(m);
  content.style.opacity = REDUCE ? '1' : '0';
  setTimeout(arrange, 0);
  // fonts move nothing: the endpoint rules are re-measured once they load
  document.fonts?.ready.then(() => { if (cine) { cine.el.dispatchEvent(new Event('remeasure')); TRACKS.forEach((f) => f()); } });
  let W = 1100, cur = 0;
  const fmtRank = (r) => (r === 1 ? '1st' : ord(r));
  function chart(i) {
    const narrow = W < 640, L = narrow ? 44 : 150, R = 12, cw = (W - L - R) / N, X = (k) => L + k * cw + cw / 2;
    const A = { y: narrow ? 40 : 34, h: narrow ? 120 : 150 }, Rk = { y: 0, h: narrow ? 100 : 120 }, C = { y: 0, h: 26 }; Rk.y = A.y + A.h + 34; C.y = Rk.y + Rk.h + 26;
    geo = { W, L, cw, top: A.y - 6, bottom: C.y + C.h, zero: A.y + A.h / 2, unit: (A.h / 2) / 0.09 };
    const Ht = C.y + C.h + 28, M = 0.09, Ya = (v) => A.y + A.h / 2 - (v / M) * (A.h / 2), Yr = (r) => Rk.y + (Math.log(r) / Math.log(240)) * Rk.h;
    const svg = svgEl(W, Ht, 'Site 29 of B14U639 at updates 40 to 60: signed activation, rank among 240 fixed sites, and the site in first place.');
    const vis = (k) => i >= 2 || k === 0 || k === N - 1 || (i === 1 && (k === 6 || k === 7));
    const lab = (y, t, s) => { svg.append(h('text', { class: 'op-l', x: narrow ? 0 : 0, y: narrow ? y - 12 : y + 4, text: t })); if (s && !narrow) svg.append(h('text', { class: 'op-ls', x: 0, y: y + 20, text: s })); };
    svg.append(h('line', { class: 'op-zero', x1: L, x2: W - R, y1: Ya(0), y2: Ya(0) }));
    [1, 10, 100, 240].forEach((t) => { svg.append(h('line', { class: 'op-grid', x1: L, x2: W - R, y1: Yr(t), y2: Yr(t) })); svg.append(h('text', { class: 'op-ax', x: L - 8, y: Yr(t) + 4, 'text-anchor': 'end', text: t })); });
    for (let k = 0; k < N; k++) if (!vis(k)) svg.append(h('rect', { class: 'op-hole', x: X(k) - cw / 2 + 2, y: A.y - 6, width: cw - 4, height: C.y + C.h - A.y + 6, rx: 4 }));
    for (let k = 0; k < N; k++) {
      const d = S[k], on = vis(k), hl = (i === 1 && (k === 6 || k === 7)) || (i === 0 && (k === 0 || k === N - 1));
      if (!on) continue;
      const g = h('g', { class: 'op-pt', style: `animation-delay:${i === 2 ? k * 28 : 0}ms` });
      const bw = Math.min(cw * 0.56, 22), col = d.activation > 0 ? 'var(--pos)' : 'var(--neg)';
      g.append(h('rect', { x: X(k) - bw / 2, y: Math.min(Ya(0), Ya(d.activation)), width: bw, height: Math.max(2, Math.abs(Ya(d.activation) - Ya(0))), rx: 2, fill: col }));
      g.append(h('circle', { cx: X(k), cy: Yr(d.rank), r: hl ? 7 : 4.6, fill: d.rank === 1 ? 'var(--plate-ink)' : 'var(--plate)', stroke: 'var(--plate-ink)', 'stroke-width': 1.7 }));
      const is29 = d.maxSite === 29, w = Math.min(cw - 4, 36);
      g.append(h('rect', { x: X(k) - w / 2, y: C.y, width: w, height: C.h, rx: 5, fill: is29 ? 'var(--plate-ink)' : 'transparent', stroke: is29 ? 'var(--plate-ink)' : 'var(--plate-sub)' }));
      if (!narrow || is29 || hl) g.append(h('text', { class: 'op-chip', x: X(k), y: C.y + 17, 'text-anchor': 'middle', style: `fill:${is29 ? 'var(--plate)' : 'var(--plate-ink)'};font-size:${narrow ? 8.5 : 11}px`, text: d.maxSite }));
      if (hl) {
        g.append(h('text', { class: 'op-v', x: X(k) + (k === 6 || k === N - 1 ? -12 : 12), y: Yr(d.rank) + 5, 'text-anchor': k === 6 || k === N - 1 ? 'end' : 'start', text: fmtRank(d.rank) }));
        g.append(h('text', { class: 'op-v', x: X(k) + (k === 6 || k === N - 1 ? -14 : 14), y: Ya(d.activation) + (d.activation < 0 ? 18 : -6), 'text-anchor': k === 6 || k === N - 1 ? 'end' : 'start', style: `fill:${col}`, text: sg(d.activation, 5) }));
      }
      svg.append(g);
    }
    if (i < 2) { const x0 = X(0), x1 = X(N - 1), y0 = Ya(S[0].activation), y1 = Ya(S[N - 1].activation); svg.append(h('line', { class: 'op-guide', x1: x0, y1: y0, x2: x1, y2: y1 }), h('text', { class: 'op-ls', x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 10, 'text-anchor': 'middle', text: 'endpoint guide · not a measurement' })); }
    lab(A.y + 4, 'Activation', 'signed · fixed scale'); lab(Rk.y, 'Rank of 240', '1 at the top'); lab(C.y + 4, 'In first place');
    [0, 6, 7, 10, 20].filter((k) => !narrow || k === 0 || k === 20 || k === 6).forEach((k) => svg.append(h('text', { class: i === 1 && (k === 6 || k === 7) ? 'op-ax on' : 'op-ax', x: X(k), y: Ht - 6, 'text-anchor': 'middle', text: S[k].t })));
    return svg;
  }
  function waffle() {
    const cases = st20.cases, keep = st20.continuous, many = st20.multiple_competitors;
    const cols = W < 640 ? 74 : 122, s = Math.min(8, (W - 40) / cols), rows = Math.ceil(cases / cols), Ht = rows * s + 40;
    const svg = svgEl(W, Ht, `${cases} neuron-windows; ${keep} kept the same input first throughout; ${many} had at least two other inputs in first place.`);
    const x0 = (W - cols * s) / 2, g = h('g');
    // order: kept throughout, then the rest, then two or more other inputs in first place
    for (let i = 0; i < cases; i++) {
      const cls = i < keep ? 'op-w keep' : i >= cases - many ? 'op-w many' : 'op-w rest';
      g.append(h('rect', { class: cls, x: x0 + (i % cols) * s, y: Math.floor(i / cols) * s, width: s - 1, height: s - 1, rx: 1, style: `animation-delay:${Math.floor(i / cols) * 14}ms` }));
    }
    svg.append(g);
    return svg;
  }
  function spacing() {
    const rows = SS.slice().sort((a, b) => a.stride - b.stride), L = 60, R = 140, Ht = 300, top = 20, ph = 220, X = (s) => L + (Math.log(s) / Math.log(20)) * (W - L - R) * 0.999 + (s === 2 ? 0 : 0), Y = (p) => top + ph - (p / 25) * ph;
    const svg = svgEl(W, Ht, rows.map((r) => `every ${r.stride} updates: ${r.continuous} of ${r.cases} kept first place`).join('; '));
    const lx = (s) => L + ((Math.log(s) - Math.log(2)) / (Math.log(20) - Math.log(2))) * (W - L - R);
    [0, 10, 20].forEach((p) => { svg.append(h('line', { class: 'op-grid', x1: L, x2: W - R, y1: Y(p), y2: Y(p) })); svg.append(h('text', { class: 'op-ax', x: L - 8, y: Y(p) + 4, 'text-anchor': 'end', text: `${p}%` })); });
    svg.append(h('polyline', { class: 'op-line', points: rows.map((r) => `${lx(r.stride)},${Y((100 * r.continuous) / r.cases)}`).join(' ') }));
    rows.forEach((r) => { const p = (100 * r.continuous) / r.cases; svg.append(h('circle', { cx: lx(r.stride), cy: Y(p), r: 6, fill: 'var(--amber)' })); svg.append(h('text', { class: 'op-v', x: lx(r.stride) + 10, y: Y(p) - 10, text: `${r.continuous} of ${cm(r.cases)}` })); svg.append(h('text', { class: 'op-ax', x: lx(r.stride), y: Ht - 8, 'text-anchor': 'middle', text: `every ${r.stride}` })); });
    void X; return svg;
  }
  function show(i) {
    cur = i; title.textContent = STEPS[i][1];
    const B = (a, b, c) => h('div', { class: 'op-n' }, h('b', { text: a }), h('span', { text: b }), c ? h('em', { text: c }) : null);
    if (i === 0) big.replaceChildren(B('1st', 'at 40'), B('1st', 'at 60'));
    else if (i === 1) big.replaceChildren(B('218th', 'at 46', sg(S[6].activation, 5)), B('33rd', 'at 47', sg(S[7].activation, 5)));
    else if (i === 2) big.replaceChildren(B('21', 'measured states'), B('19', 'between the two checkpoints'));
    else if (i === 3) big.replaceChildren(B(String(st20.continuous), `of ${cm(st20.cases)}`), B(cm(st20.multiple_competitors), 'had two or more other inputs first'));
    else { const s2 = SS.find((r) => r.stride === 2); big.replaceChildren(B(`${s2.continuous}`, `of ${cm(s2.cases)} · every 2 updates`), B(`${st20.continuous}`, `of ${cm(st20.cases)} · every 20`)); }
    foot.textContent = i < 3 ? 'Rank 1 is the largest absolute response among 240 fixed sites. Hatched states are hidden, not missing.' : 'Neuron-windows with the same input first at both ends and opposite endpoint signs. This example was selected for its changing leaders.';
    stage.replaceChildren(i < 3 ? chart(i) : i === 3 ? waffle() : spacing());
    if (i === 3) stage.append(legend([['amber', `kept first place throughout · ${st20.continuous}`], ['plate-sub', `the remaining ${cm(st20.cases - st20.continuous - st20.multiple_competitors)}`], ['plate-dim', `two or more other inputs first · ${cm(st20.multiple_competitors)}`]]));
  }
  onWidth(m, (w) => { W = Math.min(w - 40, 1200); show(cur); });
};

// ---- js/gram.js
// ---------- §20 · the Gram observer, featured ----------
// Every number is read from the manuscript's own table and paragraphs in §20, so the
// figure cannot drift from the text. The diagram above the bars is a schematic.
FIG.gram = (m) => {
  const tbl = document.getElementById('gram-table'), sec = tbl;
  const cells = sec ? [...tbl.querySelectorAll('tbody tr')].map((r) => [...r.cells].map((c) => c.textContent.trim())) : [];
  const num = (s) => parseFloat(String(s).replace(/[^0-9.]/g, ''));
  const direct = cells.find((r) => /^Direct/.test(r[0])), gramR = cells.find((r) => /^Gram/.test(r[0])), speed = cells.find((r) => /Speedup/.test(r[0]));
  const txt = [...document.querySelectorAll('#s-20 ~ p')].slice(0, 14).map((p) => p.textContent).join(' ');
  const near = (re) => { const mm = re.exec(txt); return mm ? mm[1] : null; };
  if (!direct || !gramR || !speed) { m.append(h('p', { class: 'note', text: 'The timing table in §20 carries these values.' })); return; }
  const tD = num(direct[1]), tG = num(gramR[1]), ratio = speed[1];
  const blocks = near(/Across (\w+) block evaluations/), elig = near(/covering ([\d,]+) eligible neurons/), memb = near(/all ([\d,]+) measured top-decile/), moved = near(/changed ([\d,]+) individual rank positions/);
  const plot = h('div', { class: 'plot gram-schem' }), bars = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst gram' },
    h('div', { class: 'gram-h' }, h('div', {}, h('p', { class: 'kick', text: 'Measured · §20' }), h('h3', { class: 'gram-t', text: 'Measuring upstream gradient energy' })),
      h('div', { class: 'gram-big' }, h('b', { text: ratio }), h('span', { text: 'faster for this operation' }))),
    h('p', { class: 'gram-tag' }, h('span', { class: 'tag', text: 'Schematic' }), ' One shared forward and backward computation. The routes split only where they do different work.'),
    plot, bars,
    h('div', { class: 'gram-facts' },
      h('div', {}, h('b', { text: `${memb} of ${memb}` }), h('span', { text: `measured top-decile memberships recovered · ${blocks} block evaluations · ${elig} eligible neurons` })),
      h('div', {}, h('b', { text: moved }), h('span', { text: 'individual rank positions changed at finite precision' })),
      h('div', {}, h('b', { text: 'Shared' }), h('span', { text: 'model forward and backward work · the speedup applies only to the timed observer operation' })))));
  onWidth(plot, (W) => {
    const narrow = W < 620, Ht = narrow ? 360 : 300, cx = W / 2, laneW = narrow ? W * 0.44 : Math.min(300, W * 0.3);
    const svg = svgEl(W, Ht, 'Schematic. A shared forward and backward computation splits into two routes to the squared upstream lengths, then rejoins at the same selected set.');
    const y0 = 22, ySplit = 64, yEnd = Ht - 40, Lx = cx - (narrow ? W * 0.25 : laneW * 0.95), Rx = cx + (narrow ? W * 0.25 : laneW * 0.95);
    svg.append(h('rect', { x: cx - Math.min(220, W * 0.4), y: y0 - 14, width: 2 * Math.min(220, W * 0.4), height: 28, rx: 14, fill: 'var(--wash)', stroke: 'var(--hair)' }), h('text', { class: 't2', x: cx, y: y0 + 4, 'text-anchor': 'middle', text: 'model forward and backward · shared' }));
    // the split
    [[Lx, 'Direct reference calculation'], [Rx, 'Gram-based observer']].forEach(([x, t]) => { svg.append(h('path', { d: `M${cx},${y0 + 14} C${cx},${ySplit} ${x},${y0 + 24} ${x},${ySplit + 10}`, fill: 'none', stroke: 'var(--ink-4)', 'stroke-width': 1.3 })); svg.append(h('text', { class: 't', x, y: ySplit + 28, 'text-anchor': 'middle', text: t })); });
    // left: explicit upstream vectors, each collapsing to a squared length
    const n = narrow ? 9 : 14, sp = (narrow ? W * 0.36 : laneW) / n;
    for (let i = 0; i < n; i++) { const x = Lx - (n - 1) * sp / 2 + i * sp, L = 26 + ((i * 37) % 23); svg.append(h('line', { x1: x, y1: ySplit + 44, x2: x + 4, y2: ySplit + 44 + L, stroke: 'var(--ink-2)', 'stroke-width': 1.1 }), h('line', { x1: x + 2, y1: ySplit + 50 + L, x2: x + 2, y2: yEnd - 30, stroke: 'var(--hair)', 'stroke-dasharray': '2 3' }), h('circle', { cx: x + 2, cy: yEnd - 24, r: 2 + (L - 26) / 10, fill: 'var(--ink)' })); }
    svg.append(h('text', { x: Lx, y: ySplit + 44 + 70, 'text-anchor': 'middle', style: 'font-size:11px;paint-order:stroke;stroke:var(--page);stroke-width:4px', text: narrow ? 'every upstream vector cᵢ' : 'every neuron’s complete upstream vector cᵢ' }));
    // right: inner products, a Gram matrix, the same squared lengths
    const g = narrow ? 6 : 8, cs = Math.min(8, (laneW * 0.5) / g), gx = Rx - g * cs / 2, gy = ySplit + 44;
    for (let r = 0; r < g; r++) for (let c = 0; c < g; c++) svg.append(h('rect', { x: gx + c * cs, y: gy + r * cs, width: cs - 1.5, height: cs - 1.5, rx: 1, fill: r === c ? 'var(--ink)' : 'var(--ink-4)', opacity: r === c ? 1 : 0.35 + 0.25 * (((r + c) * 7) % 3) / 2 }));
    svg.append(h('text', { x: Rx, y: gy + g * cs + 18, 'text-anchor': 'middle', style: 'font-size:11px', text: narrow ? 'inner products' : 'inner products, never the full vectors' }));
    for (let i = 0; i < n; i++) { const x = Rx - (n - 1) * sp / 2 + i * sp, L = 26 + ((i * 37) % 23); svg.append(h('circle', { cx: x + 2, cy: yEnd - 24, r: 2 + (L - 26) / 10, fill: 'var(--ink)' })); }
    [Lx, Rx].forEach((x) => svg.append(h('text', { x, y: yEnd - 6, 'text-anchor': 'middle', style: 'font-size:11px', text: '‖cᵢ‖² for each neuron' })));
    // rejoin
    svg.append(h('path', { d: `M${Lx},${yEnd + 2} C${Lx},${Ht - 8} ${cx},${yEnd} ${cx},${Ht - 6}`, fill: 'none', stroke: 'var(--ink-4)', 'stroke-width': 1.3 }), h('path', { d: `M${Rx},${yEnd + 2} C${Rx},${Ht - 8} ${cx},${yEnd} ${cx},${Ht - 6}`, fill: 'none', stroke: 'var(--ink-4)', 'stroke-width': 1.3 }));
    plot.replaceChildren(svg);
  });
  onWidth(bars, (W) => {
    const narrow = W < 620, L = narrow ? 0 : 230, R = 90, Ht = narrow ? 150 : 104, X = (v) => L + (v / tD) * (W - L - R);
    const svg = svgEl(W, Ht, `Execution time, linear from zero: direct reference ${direct[1]}, Gram-based observer ${gramR[1]}.`);
    svg.append(h('text', { class: 'lab', x: narrow ? 0 : L, y: 12, style: 'font-size:10.5px;letter-spacing:.1em;fill:var(--ink-3)', text: narrow ? 'EXECUTION TIME, FROM ZERO' : 'THEN THE ROUTES REJOIN AT THE SAME SELECTED SET · EXECUTION TIME, FROM ZERO' }));
    [[direct, tD, 'var(--ink-3)'], [gramR, tG, 'var(--ink)']].forEach(([r, v, c], i) => {
      const y = narrow ? 34 + i * 58 : 30 + i * 36;
      svg.append(h('text', { class: 't2', x: 0, y: narrow ? y : y + 15, text: r[0] }));
      const by = narrow ? y + 8 : y;
      svg.append(h('rect', { x: X(0), y: by, width: Math.max(2, X(v) - X(0)), height: 22, rx: 3, fill: c }), h('text', { class: 'v gram-v', x: X(v) + 8, y: by + 16, text: r[1] }));
    });
    svg.append(h('line', { class: 'base', x1: X(0), x2: X(0), y1: 24, y2: Ht - 4 }));
    bars.replaceChildren(svg);
  });
};

// ---- js/figs-e.js
// ---------- companions for the expanded edition ----------
// §1 · the measured preview: endpoints first, the interior on request
FIG.preview = async (m) => {
  const { data: S } = await DATA.series('site-29');
  let all = false;
  const plot = h('div', { class: 'plot' });
  const btn = h('button', { class: 'cta-b small', type: 'button', html: '<span>Show the 19 intermediate measurements</span><i>→</i>' });
  btn.onclick = () => { all = !all; btn.innerHTML = all ? '<span>Hide the intermediate measurements</span><i>←</i>' : '<span>Show the 19 intermediate measurements</span><i>→</i>'; draw(); };
  const stp = steps(m, ['The two checkpoints', 'Every update between them'], (i) => { all = !!i; btn.innerHTML = all ? '<span>Hide the intermediate measurements</span><i>←</i>' : '<span>Show the 19 intermediate measurements</span><i>→</i>'; if (plot.isConnected) draw(); });
  m.append(h('div', { class: 'inst' }, head('Measured', 'The same input ranked first at both checkpoints', 'B14U639 · site 29 of 240 fixed positions'), stp.el,
    plot, h('div', { class: 'ctrl', style: 'margin-top:12px' }, btn, h('a', { class: 'follow', href: '#s-11', text: 'The full comparison is in §11' })),
    h('p', { class: 'note', text: 'At updates 40 and 60, site 29 elicited B14U639’s largest absolute activation among 240 fixed positions. At the two updates bracketing its change of sign, the same input ranked 218th and 33rd.' })));
  let W = 900;
  function draw() {
    const N = S.length, L = W < 600 ? 40 : 120, R = 10, cw = (W - L - R) / N, X = (k) => L + k * cw + cw / 2;
    const A = { y: 26, h: 110 }, Rk = { y: 178, h: 96 }, Ht = Rk.y + Rk.h + 30, M = 0.09, Ya = (v) => A.y + A.h / 2 - (v / M) * (A.h / 2), Yr = (r) => Rk.y + (Math.log(r) / Math.log(240)) * Rk.h;
    const svg = svgEl(W, Ht, 'B14U639 site 29: signed activation and rank at updates 40 and 60' + (all ? ', and every update between.' : '; the intermediate measurements are hidden.'));
    const lab = (y, t) => svg.append(h('text', { class: 't', x: 0, y: W < 600 ? y - 10 : y + 4, text: t }));
    lab(A.y, 'Activation'); lab(Rk.y, 'Rank of 240');
    svg.append(h('line', { class: 'zero', x1: L, x2: W - R, y1: Ya(0), y2: Ya(0) }));
    [1, 10, 100, 240].forEach((t) => { svg.append(h('line', { class: t === 1 ? 'base' : 'grid', x1: L, x2: W - R, y1: Yr(t), y2: Yr(t) })); svg.append(h('text', { x: L - 8, y: Yr(t) + 4, 'text-anchor': 'end', text: t })); });
    if (!all) { svg.append(h('rect', { class: 'hole', x: X(1) - cw / 2 + 2, y: A.y - 8, width: X(N - 2) - X(1) + cw - 4, height: Rk.y + Rk.h - A.y + 10, rx: 6 })); svg.append(h('text', { class: 't2', x: (X(1) + X(N - 2)) / 2, y: (A.y + Rk.y + Rk.h) / 2, 'text-anchor': 'middle', style: 'paint-order:stroke;stroke:var(--wash);stroke-width:6px', text: 'intermediate measurements hidden' })); }
    S.forEach((d, k) => {
      if (!all && k > 0 && k < N - 1) return;
      const bw = Math.min(cw * 0.55, 16), col = d.activation > 0 ? 'var(--pos)' : 'var(--neg)';
      svg.append(h('rect', { x: X(k) - bw / 2, y: Math.min(Ya(0), Ya(d.activation)), width: bw, height: Math.max(1.5, Math.abs(Ya(d.activation) - Ya(0))), rx: 2, fill: col }));
      svg.append(h('circle', { cx: X(k), cy: Yr(d.rank), r: k === 6 || k === 7 ? 6 : 4.4, fill: d.rank === 1 ? 'var(--ink)' : 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.6 }));
    });
    if (all) { [[6, '218th'], [7, '33rd']].forEach(([k, t]) => svg.append(h('text', { class: 'v', x: X(k) + (k === 6 ? -9 : 9), y: Yr(S[k].rank) + 4, 'text-anchor': k === 6 ? 'end' : 'start', text: t }))); svg.append(h('text', { class: 'v', x: (X(6) + X(7)) / 2, y: Ya(0) - 30, 'text-anchor': 'middle', text: '46 → 47' })); }
    else [[0, '1st'], [N - 1, '1st']].forEach(([k, t]) => svg.append(h('text', { class: 'v', x: X(k), y: Yr(1) - 10, 'text-anchor': 'middle', text: t })));
    (W < 600 ? [0, 10, 20] : [0, 2, 4, 6, 7, 10, 12, 14, 16, 18, 20]).forEach((k) => svg.append(h('text', { x: X(k), y: Ht - 6, 'text-anchor': 'middle', class: k === 6 || k === 7 ? 't2' : '', text: S[k].t })));
    plot.replaceChildren(svg);
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// §10 · what was recorded during 29,052 updates
FIG.fullrun = async (m) => {
  const [{ data: O }, { data: LR }] = await Promise.all([DATA.series('opener'), DATA.series('learning-rate')]);
  let coord = 2, cur = 24660;
  const plot = h('div', { class: 'plot' });
  const sC = seg('Residual coordinate', O.residual.map((r, i) => [i, String(r.coordinate ?? r.channel ?? ['315', '343', '270'][i])]), coord, (v) => { coord = v; draw(); });
  const ro = h('p', { class: 'note', 'aria-live': 'polite' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'What was recorded during 29,052 updates?', 'each row has its own observation schedule'), h('div', { class: 'ctrl' }, sC), plot, ro,
    h('p', { class: 'note', text: 'The learning rate is available for every update. The colors show the relative size of one residual coordinate at the first position, measured at 1,248 saved states. The counts below show how often removing B7U439 changed its effect on a prediction within a twenty-update interval.' })));
  let W = 1000;
  function draw() {
    const L = W < 640 ? 0 : 150, R = 6, X = (t) => L + (t / 29052) * (W - L - R), rows = 16, rh = W < 640 ? 7 : 9;
    const top = { lr: 18, sch: 66, res: 104, del: 104 + rows * rh + 30 }, Ht = top.del + 70;
    const res = O.residual[coord], T = res.t;
    const svg = svgEl(W, Ht, 'Learning rate at every update; weight and restart checkpoints; residual coordinate ratio after each block at 1,248 saved states; B7U439 deletion-cost excursions per twenty-update window.');
    const lab = (y, t, s) => { if (L) { svg.append(h('text', { class: 't2', x: 0, y, text: t })); if (s) svg.append(h('text', { x: 0, y: y + 13, style: 'font-size:10.5px', text: s })); } else svg.append(h('text', { class: 't2', x: 0, y: y - 4, text: t })); };
    // learning rate
    lab(top.lr + 14, 'Learning rate', 'training setting');
    const v = LR.values, mx = Math.max(...v); let d = ''; const n = Math.min(W - L, v.length); for (let k = 0; k < n; k++) { const i = Math.floor((k / n) * v.length); d += `${k ? 'L' : 'M'}${L + (k / n) * (W - L - R)},${top.lr + 36 - (v[i] / mx) * 34}`; }
    svg.append(h('path', { d, fill: 'none', stroke: 'var(--ink-2)', 'stroke-width': 1.3 }));
    // schedules
    lab(top.sch + 8, 'Checkpoints', 'weights · full optimizer');
    svg.append(h('rect', { x: X(0), y: top.sch, width: X(29052) - X(0), height: 8, fill: 'var(--ink-4)', opacity: 0.5 }));
    SCHED.restarts.forEach((t) => svg.append(h('rect', { x: X(t) - 0.6, y: top.sch + 12, width: 1.2, height: 10, fill: 'var(--ink)' })));
    // residual ratio by block at actual visits
    lab(top.res + 10, `Coordinate ${sC.querySelectorAll('button')[coord].textContent}`, 'ratio after each block');
    svg.append(h('rect', { class: 'hole', x: X(0), y: top.res, width: X(29052) - X(0), height: rows * rh }));
    for (let b = 0; b < rows; b++) {
      const r = res.ratioByBlock[b], y = top.res + b * rh;
      const cols = {}; T.forEach((t, j) => { if (r[j] == null) return; const c = Math.floor(X(t)); cols[c] = Math.max(cols[c] ?? 0, r[j]); });
      Object.entries(cols).forEach(([c, x]) => { const s = Math.min(1, Math.log10(Math.max(1, x)) / 2.2); svg.append(h('rect', { x: +c, y, width: 1.2, height: rh - 1, fill: x >= 100 ? 'var(--pos)' : `rgba(201,133,18,${0.08 + 0.85 * s})` })); });
      if (L && b % 3 === 0) svg.append(h('text', { x: L - 6, y: y + rh - 1, 'text-anchor': 'end', style: 'font-size:9.5px', text: b }));
    }
    // deletion windows
    lab(top.del + 10, 'B7U439', 'excursions per window');
    const W7 = O.deletion.windows, m7 = Math.max(...W7.map((w) => w[1]));
    svg.append(h('rect', { class: 'hole', x: X(0), y: top.del, width: X(29052) - X(0), height: 36 }));
    W7.forEach(([t, p, mi]) => { svg.append(h('rect', { x: X(t), y: top.del, width: Math.max(1, X(t + 20) - X(t)), height: 36, fill: 'var(--paper)' })); svg.append(h('rect', { x: X(t), y: top.del + 36 - (p / m7) * 36, width: Math.max(1, X(t + 20) - X(t)), height: (p / m7) * 36, fill: 'var(--neg)', opacity: 0.35 })); if (mi) svg.append(h('rect', { x: X(t), y: top.del + 36 - (mi / m7) * 36, width: Math.max(1, X(t + 20) - X(t)), height: (mi / m7) * 36, fill: 'var(--neg)' })); });
    [0, 10000, 20000, 29052].forEach((t, i) => svg.append(h('text', { x: X(t), y: Ht - 6, 'text-anchor': i ? (i === 3 ? 'end' : 'middle') : 'start', text: cm(t) })));
    svg.append(h('line', { class: 'cur', x1: X(cur), x2: X(cur), y1: top.lr, y2: top.del + 40 }));
    svg.addEventListener('pointermove', (e) => { const b = svg.getBoundingClientRect(); cur = Math.max(0, Math.min(29052, Math.round((((e.clientX - b.left) / b.width) * W - L) / (W - L - R) * 29052))); svg.querySelector('.cur').setAttribute('x1', X(cur)); svg.querySelector('.cur').setAttribute('x2', X(cur)); say(); });
    plot.replaceChildren(svg); say();
  }
  function say() {
    const res = O.residual[coord], j = res.t.indexOf(cur), w = O.deletion.windows.find(([t]) => cur >= t && cur < t + 20);
    ro.innerHTML = `State <b>${cm(cur)}</b> · learning rate ${cur >= 1 ? LR.values[cur - 1].toExponential(3) : '—'} · residual ratio ${j >= 0 ? `${res.ratioByBlock[13][j]?.toFixed(1)}× after block 13` : '<span class="na">no released measurement at this step</span>'} · B7U439 ${w ? `${w[1]} excursions in ${cm(w[0])}–${cm(w[0] + 20)}` : '<span class="na">no released window</span>'}`;
  }
  onWidth(plot, (w) => { W = w; draw(); });
};

// §7 · twelve measurements, three candidate models
FIG.modelchoice = async (m) => {
  const { data: D } = await DATA.series('model-choice');
  const models = [...new Set(D.map((r) => r.model))], ids = [...new Set(D.map((r) => r.id))];
  const box = h('div', { class: 'mc' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Twelve comparisons across three candidate models', 'mean and unadjusted 95% interval, each in its own unit'), box, legend(models.map((x, i) => [['rep', 'read', 'amber'][i], x, true]))));
  ids.forEach((id) => {
    const rows = D.filter((r) => r.id === id), t = rows[0].title, unit = rows[0].unit;
    const cell = h('div', { class: 'mc-c' }, h('p', { class: 'mc-t', text: t }), h('p', { class: 'mc-u', text: unit }));
    const plot = h('div', { class: 'plot' }); cell.append(plot); box.append(cell);
    onWidth(plot, (W) => {
      const ok = rows.filter((r) => r.meanAndInterval), all = ok.flatMap((r) => r.meanAndInterval), lo = Math.min(0, ...all), hi = Math.max(0, ...all), pad = (hi - lo) * 0.08 || 1;
      const X = (v) => 8 + ((v - lo + pad) / (hi - lo + 2 * pad)) * (W - 16), Ht = models.length * 18 + 18;
      const svg = svgEl(W, Ht, `${t}: ` + rows.map((r) => `${r.model} ${r.meanAndInterval ? r.meanAndInterval[0] : r.status}`).join('; '));
      if (lo < 0 && hi > 0) svg.append(h('line', { class: 'zero', x1: X(0), x2: X(0), y1: 2, y2: Ht - 14 }));
      models.forEach((mo, i) => { const r = rows.find((x) => x.model === mo), y = 10 + i * 18, col = `var(--${['rep', 'read', 'amber'][i]})`;
        if (!r || !r.meanAndInterval) { svg.append(h('text', { x: 8, y: y + 4, style: 'font-size:10.5px;font-style:italic', text: r ? (r.status.includes('inapplicable') ? 'architecturally inapplicable' : r.status) : 'not measured' })); return; }
        const [mu, a, b] = r.meanAndInterval; svg.append(h('line', { x1: X(a), x2: X(b), y1: y, y2: y, stroke: col, 'stroke-width': 2 }), h('circle', { cx: X(mu), cy: y, r: 4, fill: col }, h('title', { text: `${mo}: ${mu} [${a}, ${b}]` }))); });
      svg.append(h('text', { x: 8, y: Ht - 2, text: String(+lo.toPrecision(3)) }), h('text', { x: W - 8, y: Ht - 2, 'text-anchor': 'end', text: String(+hi.toPrecision(3)) }));
      plot.replaceChildren(svg);
    });
  });
};

// §8 · 69 phenomena, 105 specifications, 56 historical tests
FIG.phenomena = async (m) => {
  const { data: D } = await DATA.series('phenomena');
  const H = D.historical || [];
  const fams = [...new Set(H.map((x) => x.family))];
  const col = (x) => (x.initial === 'Yes' ? (x.review === 'reopened' ? 'amber' : 'rep') : x.initial === 'Scoped No' ? 'neg' : 'ink-4');
  const grid = h('div', { class: 'ph' });
  fams.forEach((f) => grid.append(h('div', { class: 'ph-f' }, h('p', { class: 'ph-t', text: f }), h('div', { class: 'ph-d' }, H.filter((x) => x.family === f).map((x) => h('span', { class: 'ph-x', tabindex: 0, style: `background:var(--${col(x)})`, title: `${x.id} · ${x.title} · initial: ${x.initial}${x.review ? ` · review: ${x.review}` : ''}` }))))));
  const n = (p) => H.filter(p).length;
  m.append(h('div', { class: 'inst' }, head('Measured', `${H.length} historical assessments on the Ai2 model`, 'one square per question; hover for its title'), grid,
    legend([['rep', `initially qualified · ${n((x) => x.initial === 'Yes')}`], ['amber', `reopened on review · ${n((x) => x.review === 'reopened')}`], ['neg', `scoped negative · ${n((x) => x.initial === 'Scoped No')}`], ['ink-4', `open · ${n((x) => x.initial !== 'Yes' && x.initial !== 'Scoped No')}`]])));
};

// §9 · attention backward repeatability
FIG.parity = async (m) => {
  const { data: D } = await DATA.series('attention-parity');
  const row = (c) => { const box = h('div', { class: 'par-r' }, h('p', { class: 'lab', text: c.mode === 'default' ? 'Default attention backward' : 'Deterministic attention backward' }));
    const g = h('div', { class: 'par-g', role: 'img', 'aria-label': `${c.mode}: query gradients differed in ${c.dQ} of ${c.n} repeats; keys ${c.dK}, values ${c.dV}, forward ${c.forward}.` });
    for (let i = 0; i < c.n; i++) g.append(h('i', { class: i < c.dQ ? 'on' : '' })); box.append(g, h('p', { class: 'note', text: `Query gradients differed in ${c.dQ} of ${c.n}. Forward output, keys and values: ${c.forward}, ${c.dK} and ${c.dV} of ${c.n}.` })); return box; };
  m.append(h('div', { class: 'inst' }, head('Measured', '99 repeats against one baseline, per mode', 'byte disagreement in the query gradient'), h('div', { class: 'split' }, D.comparisons.map(row))));
};

// §12 · what each calendar recovers, and where episodes begin
FIG.recovery = async (m) => {
  const [{ data: R }, { data: B }] = await Promise.all([DATA.series('episode-recovery'), DATA.series('block-episodes')]);
  const lab = { phase20: 'Every 20 updates', phase240: 'Every 240 updates', released: 'Public release dates', restart: 'Restart checkpoints' };
  const rows = R.calendars.filter((c) => lab[c.schedule]).map((c) => [`${lab[c.schedule]} · ${cm(c.visits)} visits`, c.recovered, `${cm(c.recovered)} of 806,046`, 'rep']);
  const heat = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Episodes recovered under the three-visit rule, by calendar', 'the same 806,046 episodes'), hbars(rows, 806046, { lw: 250 }),
    h('div', { style: 'margin-top:26px' }, head('Measured', 'Where episodes start · block by training third', 'counts of episode starts, all five screens'), heat)));
  onWidth(heat, (W) => {
    const by = B.byThird, thirds = [0, 1, 2], L = 70, cw = (W - L) / 16, rh = 26, Ht = 3 * rh + 30;
    const sum = (third, b) => by.filter((x) => x.third === third).reduce((s, x) => s + x.startsByBlock[b], 0);
    const mx = Math.max(...thirds.flatMap((t) => Array.from({ length: 16 }, (_, b) => sum(t, b))));
    const svg = svgEl(W, Ht, 'Episode starts by block and training third.');
    thirds.forEach((t) => { svg.append(h('text', { class: 't2', x: 0, y: 18 + t * rh, text: ['First third', 'Second third', 'Last third'][t] })); for (let b = 0; b < 16; b++) { const v = sum(t, b); svg.append(h('rect', { x: L + b * cw + 1, y: 4 + t * rh, width: cw - 2, height: rh - 4, rx: 3, fill: 'var(--rep)', opacity: 0.12 + 0.88 * (v / mx) }, h('title', { text: `block ${b}, ${['first', 'second', 'last'][t]} third: ${cm(v)} starts` }))); } });
    for (let b = 0; b < 16; b++) svg.append(h('text', { x: L + b * cw + cw / 2, y: Ht - 6, 'text-anchor': 'middle', text: b }));
    heat.replaceChildren(svg);
  });
};

// §13 · two copying neurons that no screen found
FIG.copyneurons = async (m) => {
  const { data: V } = await DATA.series('copy-visits');
  const box = h('div', { class: 'split' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Copying damage at ten sampled states', 'mean of two panels, logits · filled: passes the test'), box,
    h('div', { class: 'ctrl', style: 'margin-top:10px' }, h('button', { class: 'act', type: 'button', html: '<span>Compare both neurons</span><i>→</i>', onclick: (e) => BCQ.open('B9U105', V.B9U105.visits[V.B9U105.visits.length - 1].t, { from: e.currentTarget, back: 'Back to §13' }) }), h('span', { class: 'note', style: 'margin:0', text: 'Cue response and deletion damage for both neurons, on one update axis.' }))));
  ['B9U105', 'B11U1399'].forEach((a) => {
    const r = V[a], plot = h('div', { class: 'plot' }); box.append(h('div', {}, h('p', { class: 'lab', text: a }), plot));
    onWidth(plot, (W) => {
      const vs = r.visits, L = 40, R = 8, lo = vs[0].t, hi = vs[vs.length - 1].t, X = (t) => L + ((t - lo) / (hi - lo)) * (W - L - R), mx = Math.max(...vs.map((x) => Math.max(...x.damageByPanel))), Ht = 140, Y = (v) => 10 + 100 - (v / mx) * 100;
      const svg = svgEl(W, Ht, `${a}: damage at ${vs.length} sampled states.`);
      svg.append(h('line', { class: 'zero', x1: L, x2: W - R, y1: Y(0), y2: Y(0) }), h('text', { x: L - 6, y: Y(mx) + 4, 'text-anchor': 'end', text: mx.toFixed(3) }), h('text', { x: L - 6, y: Y(0) + 4, 'text-anchor': 'end', text: '0' }));
      vs.forEach((x) => { const v = (x.damageByPanel[0] + x.damageByPanel[1]) / 2; svg.append(h('circle', { cx: X(x.t), cy: Y(v), r: 5, fill: x.passed ? 'var(--amber)' : 'var(--paper)', stroke: 'var(--amber)', 'stroke-width': 1.6 }, h('title', { text: `update ${cm(x.t)}: ${x.damageByPanel.map((y) => sg(y, 4)).join(' · ')} logits${x.competent ? '' : ' · competence test failed'}` }))); });
      [lo, hi].forEach((t, i) => svg.append(h('text', { x: X(t), y: Ht - 6, 'text-anchor': i ? 'end' : 'start', text: cm(t) })));
      plot.replaceChildren(svg);
    });
  });
};

// §19 · double reversals by block, against independence
FIG.doublerev = async (m) => {
  const { data: D } = await DATA.series('double-reversals');
  const Ws = [...new Set(D.blocks.map((x) => x.W))];
  let w = Ws[0];
  const plot = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Neurons with both reversals, by block', 'observed against the count expected if the two were independent'), steps(m, Ws.map((x) => `Update ${cm(x)} → ${cm(x + 1)}`), (i) => { w = Ws[i]; if (plot.isConnected) draw(); }, 0, { ms: 900 }).el, plot, legend([['amber', 'observed', true], ['ink-3', 'expected under independence', true]])));
  let W = 900;
  function draw() {
    const rows = D.blocks.filter((x) => x.W === w).sort((a, b) => a.block - b.block), L = 34, R = 8, cw = (W - L - R) / 16, Ht = 190, top = 10, ph = 150;
    const ex = rows.map((r) => { const N = r.bothAgree + r.backgroundOnly + r.carryOnly + r.bothFlip; return N ? ((r.backgroundOnly + r.bothFlip) * (r.carryOnly + r.bothFlip)) / N : null; });
    const mx = Math.max(...rows.map((r) => r.bothFlip), ...ex.filter((x) => x != null)), Y = (v) => top + ph - (v / mx) * ph;
    const svg = svgEl(W, Ht, rows.map((r, i) => `block ${r.block}: ${r.bothFlip} observed, ${ex[i] == null ? 'undefined' : ex[i].toFixed(1)} expected, ${r.unresolved} unresolved`).join('. '));
    svg.append(h('line', { class: 'base', x1: L, x2: W - R, y1: Y(0), y2: Y(0) }), h('text', { x: L - 6, y: Y(mx) + 4, 'text-anchor': 'end', text: Math.round(mx) }));
    rows.forEach((r, i) => { const x = L + i * cw + cw / 2; svg.append(h('rect', { x: x - cw * 0.3, y: Y(r.bothFlip), width: cw * 0.6, height: Y(0) - Y(r.bothFlip), rx: 2, fill: 'var(--amber)' }, h('title', { text: `block ${r.block}: ${r.bothFlip} observed · ${ex[i] == null ? 'undefined' : ex[i].toFixed(1)} expected · ${r.unresolved} unresolved` }))); if (ex[i] != null) svg.append(h('line', { x1: x - cw * 0.42, x2: x + cw * 0.42, y1: Y(ex[i]), y2: Y(ex[i]), stroke: 'var(--ink)', 'stroke-width': 2 })); svg.append(h('text', { x, y: Ht - 6, 'text-anchor': 'middle', text: r.block })); });
    plot.replaceChildren(svg);
  }
  onWidth(plot, (x) => { W = x; draw(); });
};

// §21 · switches at three widths
FIG.margincredit = async (m) => {
  const { data: D } = await DATA.series('margin-credit');
  const rows = (D.at80 || []).map((r) => [r.label, r.changedWinner, `${cm(r.changedWinner)} of ${cm(r.opportunities)}`, 'read', `${cm(r.bothStrong)} cleared both strength tests`]);
  m.append(h('div', { class: 'inst' }, head('Measured', 'Comparisons whose dominant contribution switched, at eighty-update spacing', 'by task'), hbars(rows, Math.max(...rows.map((r) => r[1])) * 1.25, { lw: 200, axis: false })));
};

// §22 · two constructed witnesses, one observed gap
FIG.altpaths = async (m) => {
  const { data: D } = await DATA.series('alternative-paths');
  const lit = D.filter((x) => x.convention === 'literal');
  const rows = lit.flatMap((x, i) => x.constructedGaps.map((g, j) => [`Constructed path ${j + 1}`, g])).concat([[`Observed`, lit[0].observedGap]]);
  m.append(h('div', { class: 'inst' }, head('Constructed', '‖S‖² − ‖W‖² for one interval, updates 6,480–6,500', 'positive favours the scalar; same squared net movement in every path'),
    dbars(rows.map(([l, v]) => [l, v, l === 'Observed' ? 'ink' : null]), 0.0006, (v) => sg(v, 6)), h('p', { class: 'note', text: `Squared net movement ${lit[0].netSquared.toFixed(6)} · constraint residuals below ${Math.max(...lit.map((x) => Math.max(x.chordError, x.radiusError))).toExponential(1)}` })));
};

// §25 · three trainers, their own baselines
FIG.matched = async (m) => {
  const { data: D } = await DATA.series('matched-training');
  const plot = h('div', { class: 'plot' });
  m.append(h('div', { class: 'inst' }, head('Measured', 'Each trainer with and without the observer', 'tokens per second; retention against its own bare rate'), plot, legend([['ink-4', 'bare'], ['ink', 'with the observer']])));
  onWidth(plot, (W) => {
    const narrow = W < 600, L = narrow ? 0 : 170, R = 150, rh = narrow ? 70 : 56, Ht = D.length * rh + 22, mx = Math.max(...D.map((d) => d.rates[0])) * 1.05, X = (v) => L + (v / mx) * (W - L - R);
    const svg = svgEl(W, Ht, D.map((d) => `${d.trainer}: ${Math.round(d.rates[0])} bare, ${Math.round(d.rates[1])} observed, ${(100 * d.retained).toFixed(2)}% retained, ${d.extraMs.toFixed(0)} ms added`).join('. '));
    D.forEach((d, i) => { const y = i * rh + (narrow ? 22 : 8);
      svg.append(h('text', { class: 't2', x: 0, y: narrow ? y - 6 : y + 18, text: d.trainer }));
      svg.append(h('rect', { x: X(0), y, width: X(d.rates[0]) - X(0), height: 16, rx: 3, fill: 'var(--ink-4)' }), h('text', { class: 'v', x: X(d.rates[0]) + 6, y: y + 12, text: cm(Math.round(d.rates[0])) }));
      svg.append(h('rect', { x: X(0), y: y + 20, width: X(d.rates[1]) - X(0), height: 16, rx: 3, fill: 'var(--ink)' }), h('text', { class: 'v', x: X(d.rates[1]) + 6, y: y + 32, text: `${cm(Math.round(d.rates[1]))} · ${(100 * d.retained).toFixed(2)}% · +${d.extraMs.toFixed(0)} ms` })); });
    plot.replaceChildren(svg);
  });
};

// ---- js/systems.js
// ---------- §10 and §24 · one optimizer update through the observer ----------
function systemsFig(m, startView) {
  let view = startView, kind = 'step';
  const plot = h('div', { class: 'plot dg sys-svg' }), list = h('ol', { class: 'sys-list' });
  const stp = steps(m, ['An ordinary update', 'Update 20 · a weight checkpoint', 'Update 240 · a full restart', 'Update 29,052 · the terminal save'], (i) => { kind = ['step', 'w', 'r', 'end'][i]; if (plot.isConnected) draw(); });
  const leg = h('div', { class: 'legend' });
  m.append(h('div', { class: 'inst' }, head('Illustration', 'One H100 NVL, one optimizer update', 'the topology of the drawing in §24'), stp.el, plot, list, leg));
  const due = { w: kind !== 'step', r: kind === 'r' || kind === 'end' };
  let W = 1000;
  function draw() {
    due.w = kind !== 'step'; due.r = kind === 'r' || kind === 'end';
    const sci = view === 'sci', cPre = sci ? 'neg' : 'ink-3', cMech = sci ? 'rep' : 'ink-3', cIO = sci ? 'ink-3' : 'ink';
    leg.replaceChildren(...(sci ? [['neg', 'X pretraining · on the entering weights'], ['rep', 'X mechanistic · on the updated state'], ['ink-3', 'checkpoints, when due']] : [['ink', 'observation record · 51.39 MB per update'], ['ink-3', 'checkpoints, stored separately']]).map(([c, t]) => h('span', {}, h('i', { style: `background:var(--${c})` }), t)));
    // the stacked version for phones: ordinary wrapping text
    list.replaceChildren(...[
      ['ink', 'Training batch enters state t', '96 sequences of 2,048 tokens'], ['ink', 'Transformer forward', ''], [cPre, '→ Activation statistics', 'extrema and sampled products'], ['ink', 'Backward pass', ''], [cPre, '→ Neuronal sensitivities', ''], ['ink', 'AdamW', ''], [cPre, '→ Parameter and moment telemetry', ''],
      ['ink', 'Updated model state t+1', ''], [cMech, '→ Fixed mechanistic evaluation', '240 positions'], [cMech, '→ Selected causal interventions', ''],
      [due.w ? 'ink' : 'ink-4', due.w ? 'Weight checkpoint · saved' : 'Weight checkpoint · not due', 'every 20 updates'], [due.r ? 'ink' : 'ink-4', due.r ? 'Optimizer checkpoint · saved' : 'Optimizer checkpoint · not due', 'every 240 updates and the final state'],
      [cIO, 'GPU observation buffers → asynchronous transfer → local NVMe → verified object storage', '51.39 MB observation record per update'],
    ].map(([c, t, s]) => h('li', { style: `--c:var(--${c})` }, h('b', { text: t }), s ? h('span', { text: s }) : null)));
    const Ht = 512, cx = Math.min(W * 0.28, 260), rx = Math.min(W * 0.66, W - 200), bw = 200, bh = 40;
    const svg = svgEl(W, Ht, 'Batch entering state t, forward, backward, AdamW, state t+1; branches for training observations and fixed evaluation; observation buffers to verified storage; checkpoint lanes.');
    svg.append(h('defs', {}, h('marker', { id: 'sx', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, h('path', { d: 'M0,1L9,5L0,9z', fill: 'var(--ink-3)' }))));
    const box = (x, y, t, s, c, w = bw, on = true) => { svg.append(h('rect', { x: x - w / 2, y, width: w, height: bh, rx: 9, fill: on && c !== 'ink' ? `color-mix(in srgb, var(--${c}) 12%, var(--paper))` : 'var(--paper)', stroke: `var(--${on ? c : 'ink-4'})`, 'stroke-width': on ? 1.5 : 1, 'stroke-dasharray': on ? null : '4 3' })); svg.append(h('text', { class: 'bt', x, y: y + (s ? 17 : 25), 'text-anchor': 'middle', style: on ? '' : 'fill:var(--ink-4)', text: t })); if (s) svg.append(h('text', { x, y: y + 32, 'text-anchor': 'middle', style: 'font-size:11px', text: s })); };
    const ln = (d, c, w = 1.4) => svg.append(h('path', { d, fill: 'none', stroke: `var(--${c})`, 'stroke-width': w, 'marker-end': 'url(#sx)' }));
    const Y = [14, 80, 146, 212, 278];
    ['Batch enters state t', 'Transformer forward', 'Backward pass', 'AdamW', 'State t+1'].forEach((t, i) => { box(cx, Y[i], t, i === 0 ? '96 × 2,048 tokens' : '', 'ink'); if (i) ln(`M${cx},${Y[i - 1] + bh} L${cx},${Y[i] - 2}`, 'ink-3'); });
    [['Activation statistics', 'extrema and sampled products', 1], ['Neuronal sensitivities', '', 2], ['Parameter and moment telemetry', '', 3]].forEach(([t, s, i]) => { box(rx, Y[i], t, s, cPre, 230); ln(`M${cx + bw / 2},${Y[i] + bh / 2} L${rx - 117},${Y[i] + bh / 2}`, cPre, 1.1); });
    box(rx, 278, 'Fixed mechanistic evaluation', '240 positions · initialization enters once', cMech, 230); box(rx, 330, 'Selected causal interventions', '', cMech, 230);
    ln(`M${cx + bw / 2},${298} L${rx - 117},${298}`, cMech); ln(`M${cx + bw / 2 - 20},${318} C${cx + 60},350 ${rx - 160},350 ${rx - 117},350`, cMech, 1.1);
    // checkpoints: separate lanes from the updated state, drawn only when due
    const k1 = 340, k2 = 392;
    box(cx, k1, due.w ? 'Weight checkpoint · saved' : 'Weight checkpoint', kind === 'end' ? 'terminal save · update 29,052' : 'every 20 updates and the final state', 'ink-3', bw + 40, due.w);
    box(cx, k2, due.r ? 'Optimizer checkpoint · saved' : 'Optimizer checkpoint', kind === 'end' ? 'terminal save · update 29,052' : 'every 240 updates and the final state', 'ink-3', bw + 40, due.r);
    ln(`M${cx},${Y[4] + bh} L${cx},${k1 - 2}`, due.w ? 'ink-3' : 'ink-4', 1);

    // observation branches collect into one record, then persist
    const py = 462, steps = ['GPU observation buffers', 'Asynchronous transfer', 'Local NVMe', 'Verified object storage'], sw = (W - 40) / 4, bus = rx + 132, cy = py - 22, bx = 20 + sw / 2;
    [Y[1], Y[2], Y[3], 278, 330].forEach((y) => svg.append(h('path', { d: `M${rx + 115},${y + bh / 2} L${bus},${y + bh / 2}`, fill: 'none', stroke: `var(--${cIO})`, 'stroke-width': 1 })));
    svg.append(h('path', { d: `M${bus},${Y[1] + bh / 2} L${bus},${cy} L${bx},${cy} L${bx},${py - 2}`, fill: 'none', stroke: `var(--${cIO})`, 'stroke-width': 1.4, 'stroke-linejoin': 'round', 'marker-end': 'url(#sx)' }));
    svg.append(h('text', { x: bus - 8, y: cy - 7, 'text-anchor': 'end', style: 'font-size:11px', text: 'one observation record per update · 51.39 MB · checkpoints excluded' }));
    steps.forEach((t, i) => { box(20 + sw * i + sw / 2, py, t, '', cIO, sw - 26); if (i) ln(`M${20 + sw * i - 12},${py + bh / 2} L${20 + sw * i + 12},${py + bh / 2}`, cIO); });
    plot.replaceChildren(svg);
  }
  onWidth(plot, (w) => { W = Math.max(640, Math.min(w, 1040)); draw(); });
  draw();
}
FIG.arch = (m) => systemsFig(m, 'sci');
FIG.systems = (m) => systemsFig(m, 'sys');

boot();
