// v2: small things that tie the page to its painting, its sky, and help long reads.
(() => {
  const root = document.documentElement;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // every page takes its accent from its artwork's average colour
  const art = document.querySelector('[style*="--tone"].art, .folio[style*="--tone"]');
  if (art) root.style.setProperty('--tone', art.style.getPropertyValue('--tone').trim());

  // the light on the pond follows the visitor's own hour: dawn, day, dusk, night
  const hour = new Date().getHours() + new Date().getMinutes() / 60;
  root.dataset.daypart = hour >= 5 && hour < 8 ? 'dawn' : hour >= 8 && hour < 17 ? 'day' : hour >= 17 && hour < 20.5 ? 'dusk' : 'night';

  /* ---------- articles ---------- */
  const body = document.querySelector('.prose-v2');
  const rail = document.querySelector('.rail');
  if (body) {
    // a seal at the end of the argument, as a printmaker signs a block
    const seal = el('p', 'fin');
    seal.setAttribute('aria-hidden', 'true');
    seal.innerHTML = '<svg viewBox="0 0 40 40" width="34" height="34"><rect x="2" y="2" width="36" height="36" rx="5"/><text x="20" y="27" text-anchor="middle">TG</text></svg>';
    const end = body.querySelector('#works-cited, #timestamp, .works-cited-head');
    if (end) end.before(seal); else body.append(seal);
  }
  if (rail && body) {
    const heads = [...body.querySelectorAll('h2[id]')].filter((h) => !h.closest('#timestamp') && h.id !== 'works-cited');
    if (heads.length >= 3) {
      const ol = rail.querySelector('ol');
      const pill = rail.querySelector('.rail-pill');
      const cur = rail.querySelector('.rail-cur');
      const left = rail.querySelector('.rail-left');
      heads.forEach((h, i) => {
        const no = String(i + 1).padStart(2, '0');
        const a = el('a');
        a.href = `#${h.id}`;
        a.append(el('span', 'no', no), el('span', 't', h.textContent.replace(/[.:]$/, '')));
        const li = el('li'); li.append(a); ol.append(li);
        h.dataset.no = no;
      });
      rail.hidden = false;
      root.classList.add('has-rail');
      const links = [...ol.querySelectorAll('a')];
      const bar = el('i', 'rail-line');
      rail.querySelector('.rail-body').append(bar);
      const words = body.textContent.trim().split(/\s+/).length;
      const folio = document.querySelector('.folio');
      const setOpen = (on) => { rail.classList.toggle('open', on); pill.setAttribute('aria-expanded', on); };
      pill.addEventListener('click', () => setOpen(!rail.classList.contains('open')));
      ol.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
      document.addEventListener('pointerdown', (e) => { if (!rail.contains(e.target)) setOpen(false); });
      let ticking = false;
      const update = () => {
        ticking = false;
        const y = innerHeight * 0.3;
        let c = -1;
        heads.forEach((h, i) => { if (h.getBoundingClientRect().top < y) c = i; });
        links.forEach((a, i) => a.classList.toggle('on', i === c));
        cur.textContent = c < 0 ? 'Contents' : `${heads[c].dataset.no} · ${links[c].querySelector('.t').textContent}`;
        const r = body.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (innerHeight * 0.5 - r.top) / r.height));
        bar.style.setProperty('--p', p.toFixed(4));
        const mins = Math.ceil(words * (1 - p) / 230);
        left.textContent = p >= 0.995 ? 'The end' : mins <= 1 ? 'About a minute left' : `${mins} min left`;
        // the menu appears once the painting has scrolled away
        const reading = !folio || folio.getBoundingClientRect().bottom < innerHeight * 0.35;
        root.classList.toggle('reading', reading);
        if (!reading) setOpen(false);
      };
      addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
      addEventListener('resize', update);
      update();
    }
  }

  /* ---------- quoting a passage ---------- */
  if (body) {
    const bar = el('div', 'quote-bar');
    bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Share this passage');
    const linkBtn = el('button', '', 'Copy link to passage');
    const quoteBtn = el('button', '', 'Copy as quote');
    linkBtn.type = quoteBtn.type = 'button';
    bar.append(linkBtn, quoteBtn);
    document.body.append(bar);
    let text = '';
    const title = (document.querySelector('.folio-title') || document.querySelector('h1') || {}).textContent || document.title;
    const frag = (t) => {
      const w = t.split(/\s+/), enc = (x) => encodeURIComponent(x).replace(/-/g, '%2D').replace(/,/g, '%2C');
      return w.length <= 8 ? enc(t) : `${enc(w.slice(0, 4).join(' '))},${enc(w.slice(-4).join(' '))}`;
    };
    const url = () => `${location.origin}${location.pathname}#:~:text=${frag(text)}`;
    const copy = async (v, b, label) => {
      try { await navigator.clipboard.writeText(v); b.textContent = 'Copied'; } catch (_) { b.textContent = 'Could not copy'; }
      setTimeout(() => { b.textContent = label; bar.classList.remove('show'); }, 1100);
    };
    linkBtn.addEventListener('click', () => copy(url(), linkBtn, 'Copy link to passage'));
    quoteBtn.addEventListener('click', () => copy(`“${text}”\n— Tarush Gupta, ${title.trim()}\n${url()}`, quoteBtn, 'Copy as quote'));
    bar.addEventListener('pointerdown', (e) => e.preventDefault());   // keep the selection
    const check = () => {
      const sel = getSelection();
      text = String(sel).replace(/\s+/g, ' ').trim();
      if (!sel.rangeCount || text.length < 12 || text.length > 600 || !body.contains(sel.anchorNode) || !body.contains(sel.focusNode)) { bar.classList.remove('show'); return; }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      bar.style.left = `${Math.max(12, Math.min(innerWidth - bar.offsetWidth - 12, r.left + r.width / 2 - bar.offsetWidth / 2))}px`;
      bar.style.top = `${Math.max(12, r.top + scrollY - bar.offsetHeight - 10)}px`;
      bar.classList.add('show');
    };
    document.addEventListener('pointerup', () => setTimeout(check, 10));
    document.addEventListener('keyup', (e) => { if (e.shiftKey) check(); });
    document.addEventListener('selectionchange', () => { if (!String(getSelection()).trim()) bar.classList.remove('show'); });
  }
})();
