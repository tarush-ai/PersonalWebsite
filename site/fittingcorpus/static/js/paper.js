// The paper page: contents far to the left with how much has been read, and a
// copy button for the reproduction commands. The charts live in site.js.
(() => {
  const root = document.documentElement;
  const rail = document.querySelector('.rail');
  const heads = [...document.querySelectorAll('main section[id] h2')];
  if (rail && heads.length) {
    const ol = rail.querySelector('ol');
    const links = heads.map((h) => {
      const sec = h.closest('section');
      const a = document.createElement('a');
      a.href = `#${sec.id}`;
      a.textContent = h.textContent.trim();
      const li = document.createElement('li'); li.append(a); ol.append(li);
      return a;
    });
    const pct = rail.querySelector('.rail-pct'), fill = rail.querySelector('.rail-fill');
    const head = document.querySelector('.byline');
    const main = document.getElementById('main');
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = innerHeight * 0.3;
      let cur = -1;
      heads.forEach((h, i) => { if (h.closest('section').getBoundingClientRect().top < y) cur = i; });
      links.forEach((a, i) => a.classList.toggle('on', i === cur));
      const r = main.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight - r.top) / r.height));
      pct.textContent = `${Math.round(p * 100)}%`;
      fill.style.setProperty('--p', p.toFixed(4));
      root.classList.toggle('reading', head.getBoundingClientRect().bottom < 0);
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update);
    update();
  }

  const btn = document.getElementById('copy-repro');
  if (btn) btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(document.getElementById('repro').textContent); btn.textContent = 'Copied'; }
    catch (_) { btn.textContent = 'Select and copy'; }
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  });
})();
