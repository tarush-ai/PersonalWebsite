// Theme switch, the right-growing section trees, pages that arrive and leave
// from top to bottom, and one cookieless pageview per session.
// Pages read fine without any of it.
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* theme */
  const current = () => root.getAttribute('data-theme') ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const label = () => document.querySelectorAll('.theme-toggle').forEach((b) => {
    const next = current() === 'dark' ? 'light' : 'dark';
    b.setAttribute('aria-label', `Switch to ${next} mode`);
    b.title = `Switch to ${next} mode`;
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.theme-toggle')) return;
    const next = current() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (_) {}
    label();
  });
  label();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', label);

  /* the scrollbar's width, so the painting fills exactly its half */
  const sbw = () => root.style.setProperty('--sbw', `${Math.max(0, innerWidth - root.clientWidth)}px`);
  sbw();
  addEventListener('resize', sbw);

  /* images are not for dragging */
  document.addEventListener('dragstart', (e) => { if (e.target.closest('img, .art')) e.preventDefault(); });

  /* trees. Each group of branches hangs from one trunk: a curve leaves the
     word, runs down a single line, and bends into each item. The tree grows
     to the right, clear of the other words. */
  const NS = 'http://www.w3.org/2000/svg';
  const f1 = (n) => n.toFixed(1);
  const branch = (P, T, y, x2) => {
    const dy = y - P.y;
    if (Math.abs(dy) < 1.5) return `M${f1(P.x)} ${f1(P.y)} L${f1(x2)} ${f1(y)}`;
    const s = Math.sign(dy);
    const r0 = Math.min(9, Math.abs(dy) / 2, Math.max(0, T - P.x));
    const r = Math.min(9, Math.abs(dy) / 2, Math.max(1, (x2 - T) / 2));
    let d = `M${f1(P.x)} ${f1(P.y)}`;
    if (T - P.x > 0.5) d += ` L${f1(T - r0)} ${f1(P.y)} Q${f1(T)} ${f1(P.y)} ${f1(T)} ${f1(P.y + s * r0)}`;
    return d + ` L${f1(T)} ${f1(y - s * r)} Q${f1(T)} ${f1(y)} ${f1(T + r)} ${f1(y)} L${f1(x2)} ${f1(y)}`;
  };
  const draw = (s) => {
    const wrap = s.querySelector('.tree-wrap');
    if (!wrap) return;
    wrap.querySelector('svg.curves')?.remove();
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'curves');
    svg.setAttribute('aria-hidden', 'true');
    const base = wrap.getBoundingClientRect();
    const word = s.querySelector(':scope > a').getBoundingClientRect();
    svg.setAttribute('width', Math.ceil(base.width));
    svg.setAttribute('height', Math.ceil(base.height));
    const rel = (x, y) => ({ x: x - base.left, y: y - base.top });
    // every list of branches, with the point it hangs from
    const groups = [[wrap.querySelector(':scope > .kids'), null]];
    wrap.querySelectorAll('.kids .kids').forEach((ul) => groups.push([ul, ul.closest('li')]));
    groups.forEach(([ul, parent]) => {
      if (!ul) return;
      let P, T;
      if (parent) {
        // from the end of the category's words to a trunk just past the shared column
        const r = parent.querySelector(':scope > .nrow > .lab').getBoundingClientRect();
        const t = parent.querySelector(':scope > .nrow > .lab .node').getBoundingClientRect();
        P = rel(t.right + 8, r.top + r.height / 2); T = r.right - base.left + 22;
      } else {
        P = rel(word.right + 10, word.top + word.height / 2);
        const first = ul.querySelector(':scope > li > .nrow > .lab').getBoundingClientRect();
        T = first.left - base.left - 30;
      }
      ul.querySelectorAll(':scope > li').forEach((li) => {
        const to = li.querySelector(':scope > .nrow > .lab').getBoundingClientRect();
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', branch(P, T, to.top + to.height / 2 - base.top, to.left - base.left - 7));
        path.setAttribute('pathLength', '1');
        path.setAttribute('style', li.getAttribute('style') || '');
        svg.appendChild(path);
      });
    });
    wrap.prepend(svg);
    svg.getBoundingClientRect();
  };
  // home: put the tree to the right of the longest word, centred on its own word
  // Put the tree to the right of the longest word, centred on its own word.
  // Category labels share one width, so every leaf sits in one column. A
  // bridge runs from the end of the word to the tree, so the pointer can
  // travel along the row without leaving it.
  const place = (s) => {
    const wrap = s.querySelector('.tree-wrap'), nav = s.closest('.sitenav'), word = s.querySelector(':scope > a');
    const cats = [...wrap.querySelectorAll(':scope > .kids > li > .nrow > .lab')].filter((l) => l.querySelector('.cat-label'));
    cats.forEach((l) => { l.style.width = ''; });
    const catw = Math.max(0, ...cats.map((l) => l.getBoundingClientRect().width));
    cats.forEach((l) => { l.style.width = `${Math.ceil(catw)}px`; });
    const words = [...nav.querySelectorAll('.stem > a')].map((a) => a.getBoundingClientRect());
    const sr = s.getBoundingClientRect(), nr = nav.getBoundingClientRect();
    const col = Math.max(...words.map((r) => r.right));
    let left = col - sr.left + 26;
    const over = sr.left + left + wrap.offsetWidth - (document.documentElement.clientWidth - 16);
    if (over > 0) left = Math.max(word.offsetWidth + 12, left - over);
    let top = sr.height / 2 - wrap.offsetHeight / 2 + 6;
    top = Math.max(top, nr.top - sr.top - 4);
    wrap.style.left = `${left}px`;
    wrap.style.top = `${top}px`;
    s.style.setProperty('--word', `${word.offsetWidth}px`);
    s.style.setProperty('--bridge', `${Math.max(0, left - word.offsetWidth) + 2}px`);
  };
  addEventListener('resize', () => document.querySelectorAll('svg.curves').forEach((c) => c.remove()));

  const hover = matchMedia('(hover: hover)').matches;
  const stems = [...document.querySelectorAll('.sitenav .stem')];
  if (stems.length && hover) {
    // A tree shows while the pointer is on its word or its branches, and fades
    // the moment it isn't: wherever the pointer goes, the same way it does
    // when moving from one word to another.
    let active = null, under = null, closeTimer = 0;
    const open = (s) => {
      clearTimeout(closeTimer);
      if (active === s && !s.classList.contains('vanish') && !s.classList.contains('fading')) return;
      if (active && active !== s) fade(active);
      place(s); draw(s);
      s.classList.remove('vanish', 'fading');
      requestAnimationFrame(() => s.classList.add('open'));
      active = s;
    };
    const fade = (s) => {
      s.classList.add('fading');
      if (active === s) active = null;
      setTimeout(() => { if (s !== active) s.classList.remove('open', 'vanish', 'fading'); }, 320);
    };
    // the slower dissolve, for when the dragonfly leaves
    const dissolve = (s) => {
      if (active !== s) return;
      s.classList.add('vanish');
      active = null;
      setTimeout(() => { if (s !== active) s.classList.remove('open', 'vanish'); }, 2600);
    };
    stems.filter((s) => s.querySelector('.tree-wrap')).forEach((s) => {
      s.addEventListener('mouseenter', () => { under = s; open(s); });
      s.addEventListener('mouseleave', () => {
        if (under === s) under = null;
        clearTimeout(closeTimer);
        // a breath, so a pointer brushing the edge doesn't flicker it shut
        closeTimer = setTimeout(() => { if (active === s && under !== s && !visiting) fade(s); }, 90);
      });
      // only keyboard focus opens a tree (not focus restored on the way back)
      s.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) open(s); });
      s.addEventListener('focusout', (e) => { if (!s.contains(e.relatedTarget) && active === s && under !== s) fade(s); });
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && active) fade(active); });
    addEventListener('pageshow', () => { stems.forEach((s) => s.classList.remove('open', 'vanish', 'fading')); active = null; under = null; });

    // Fifteen seconds without the pointer resting on anything, the dragonfly
    // leaves the pond and hovers by About so its tree shows; when it flies
    // away, the tree dissolves. A few times per visit at most.
    let idle = 0, visits = 0, visiting = null;
    const later = () => { clearTimeout(idle); if (visits < 3) idle = setTimeout(visit, 15000); };
    const visit = () => {
      const s = stems.find((x) => /about/i.test(x.querySelector(':scope > a').getAttribute('href') || '')) || stems[0];
      const r = s.querySelector(':scope > a').getBoundingClientRect();
      if (active || under || document.hidden || root.classList.contains('pond-away') || r.top < 60 || r.bottom > innerHeight - 60) return later();
      visits++;
      document.dispatchEvent(new CustomEvent('dragonfly-visit', { detail: {
        target: { x: r.right + 26, y: r.top - 4 },
        arrive: () => { if (!active) { visiting = s; open(s); } },
        depart: () => { if (visiting === s && under !== s) dissolve(s); visiting = null; },
        done: () => { visiting = null; later(); },
      } }));
    };
    document.addEventListener('mouseover', (e) => { if (e.target.closest('a, button, .stem')) later(); });
    later();
  }

  /* the pond slides away to the side, and a dragonfly waits to bring it back */
  const setPond = (away) => {
    try { sessionStorage.setItem('pondState', away ? 'away' : 'open'); } catch (_) {}
    if (reduce) { root.classList.toggle('pond-away', away); document.dispatchEvent(new Event('pondchange')); return; }
    root.classList.add('pond-moving');
    setTimeout(() => {
      root.classList.toggle('pond-away', away);
      document.dispatchEvent(new Event('pondchange'));
      setTimeout(() => root.classList.remove('pond-moving'), 700);
    }, 180);
  };
  document.addEventListener('click', (e) => {
    if (e.target.closest('.pond-hide')) setPond(true);
    else if (e.target.closest('.pond-show')) setPond(false);
  });

  /* videos: load when asked for, or at once (muted) when the page leads with one */
  const embed = (v, muted) => {
    const f = document.createElement('iframe');
    const start = v.dataset.start ? `&start=${v.dataset.start}` : '';
    f.src = `https://www.youtube-nocookie.com/embed/${v.dataset.yt}?autoplay=1&rel=0&playsinline=1${muted ? '&mute=1' : ''}${start}`;
    f.title = v.textContent.trim();
    f.className = 'video-frame';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    v.replaceWith(f);
  };
  if (location.protocol !== 'file:') document.querySelectorAll('a.video[data-autoplay]').forEach((v) => embed(v, true));
  document.addEventListener('click', (e) => {
    const v = e.target.closest('a.video[data-yt]');
    if (!v || location.protocol === 'file:' || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    embed(v, false);
  });

  /* a link to a role opens it */
  const openTarget = () => {
    const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el && el.tagName === 'DETAILS') el.open = true;
  };
  openTarget();
  addEventListener('hashchange', openTarget);

  /* pages surface from top to bottom */
  const content = document.querySelector('.content');
  const containers = 'section, header, article, .doc-body, .part, #thinking, .xp-entry, .what, div.paper-card';
  const lists = '.list, ul.links, .favs, .sitenav, .essays, .roles';
  const collect = () => {
    const items = [];
    const walk = (el) => {
      for (const c of el.children) {
        if (c.matches('.topbar')) continue;
        if (c.matches(lists)) { for (const li of c.children) items.push(li); }
        else if (c.matches(containers) && c.children.length) walk(c);
        else items.push(c);
      }
    };
    if (content) walk(content);
    return items;
  };
  const items = reduce ? [] : collect();
  let n = 0;
  items.forEach((el) => {
    const top = el.getBoundingClientRect().top;
    el.setAttribute('data-r', '');
    el.style.setProperty('--r', top < innerHeight * 1.05 ? Math.min(n++, 28) : 0);
  });
  if (items.length) {
    root.classList.add('reveal');
    setTimeout(() => root.classList.remove('reveal'), 3200);
  }
  root.classList.remove('pending');

  /* and leave the same way. Where the browser carries the painting and the
     header across pages itself (cross-document view transitions), navigation
     starts at once and the old page fades in the transition. Elsewhere,
     including pages opened from the file system, the page fades from the top
     down first, then goes. */
  const native = 'CSSViewTransitionRule' in window && location.protocol !== 'file:';
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || native || reduce || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin && location.protocol !== 'file:') return;
    if (url.protocol !== location.protocol) return;
    if (url.pathname === location.pathname) return;
    if (/\.(pdf|md|ots|png|jpe?g|svg)$/i.test(url.pathname) || a.matches('.video')) return;
    e.preventDefault();
    root.classList.remove('reveal');
    let k = 0;
    items.forEach((el) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--r', r.bottom > 0 && r.top < innerHeight ? Math.min(k++, 14) : 0);
    });
    root.classList.add('leaving');
    setTimeout(() => { location.href = url.href; }, 300);
  });
  // coming back through the history: show everything again
  addEventListener('pageshow', (e) => { if (e.persisted) root.classList.remove('leaving', 'reveal'); });

  /* one cookieless pageview per session */
  const ping = () => {
    try {
      if (location.protocol === 'file:' || sessionStorage.getItem('visited')) return;
      sessionStorage.setItem('visited', '1');
      fetch('/api/visitors', { method: 'POST' }).catch(() => {});
    } catch (_) {}
  };
  if (document.prerendering) document.addEventListener('prerenderingchange', ping, { once: true }); else ping();
})();
