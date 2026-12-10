/* Click a legend item to hide / show its marks in the same card.
   Covers the plain HTML legends (.legend > span, .lte-leg > span). Legends built with C.withLegend
   (buttons) and ApexCharts legends already toggle on their own. Marks are matched by colour:
   SVG shapes and labels whose fill / stroke is the swatch colour, and HTML blocks whose background is. */
(function () {
  'use strict';
  const ITEMS = '.legend > span, .lte-leg > span';
  const CARD = '.card, .lte-card, article, section';
  const SKIP = '.legend, .lte-leg';

  const rgb = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    if (p.length > 3 && p[3] === 0) return null;   /* transparent */
    return p.slice(0, 3).join(','); };
  const probe = document.createElement('i'), seen = new Map();
  const norm = v => { v = (v || '').trim(); if (!v) return null; if (seen.has(v)) return seen.get(v);
    probe.style.color = ''; probe.style.color = v; document.body.appendChild(probe);
    const r = probe.style.color ? rgb(getComputedStyle(probe).color) : null; probe.remove(); seen.set(v, r); return r; };
  const swatch = item => { const i = item.querySelector('i'); return i ? rgb(getComputedStyle(i).backgroundColor) : null; };

  function marks(card, col) {
    const out = [];
    card.querySelectorAll('svg *').forEach(el => {
      if (el.closest(SKIP)) return;
      const cs = getComputedStyle(el);
      if (rgb(cs.fill) === col || rgb(cs.stroke) === col) out.push(el);
    });
    /* tiles tinted through --sc (CTR speedometers): hide the whole tile */
    card.querySelectorAll('[style*="--sc"]').forEach(el => {
      if (!el.closest(SKIP) && norm(getComputedStyle(el).getPropertyValue('--sc')) === col) out.push(el);
    });
    card.querySelectorAll('[style*="background"]').forEach(el => {
      if (el.closest(SKIP) || el.closest('svg')) return;
      if (rgb(getComputedStyle(el).backgroundColor) === col) out.push(el);
    });
    return out;
  }

  /* hide the marks of every switched-off item in this card (charts redraw on resize / theme / values) */
  function apply(card) {
    card.querySelectorAll('[data-lgoff]').forEach(el => { el.style.visibility = ''; el.style.display = ''; el.removeAttribute('data-lgoff'); });
    const hide = el => { if (el.matches('[style*="--sc"]')) el.style.display = 'none'; else el.style.visibility = 'hidden'; el.setAttribute('data-lgoff', ''); };
    let any = false;
    card.querySelectorAll(ITEMS).forEach(it => {
      if (!it.classList.contains('off')) return;
      const col = swatch(it); if (!col) return;
      marks(card, col).forEach(hide); any = true;
    });
    if (any) valueLabels(card).forEach(hide);
  }

  /* value labels belong to the nearest bar (inside it, above a column, past the end of a horizontal bar)
     or line point (centred just above / below the dot); hide those whose owner is hidden */
  const solid = el => { const cs = getComputedStyle(el), m = /rgba\([^)]*[ ,/]([\d.]+)\)/.exec(cs.fill || '');
    return !(m && +m[1] < .5) && +cs.fillOpacity >= .5 && +cs.opacity >= .5 && cs.fill !== 'none'; };
  function valueLabels(card) {
    const own = [];
    card.querySelectorAll('svg rect, svg circle').forEach(el => {
      if (el.closest(SKIP) || !solid(el)) return;
      const b = el.getBoundingClientRect(); if (!b.width && !b.height) return;
      if (el.tagName === 'circle' && b.width > 16) return;
      own.push({ el, b, svg: el.ownerSVGElement, dot: el.tagName === 'circle', off: el.hasAttribute('data-lgoff') });
    });
    /* horizontal bar charts: most bars start at the same x */
    const horiz = new Map();
    own.filter(o => !o.dot).forEach(o => { const h = horiz.get(o.svg) || { n: 0, x: new Map() }; h.n++;
      const k = Math.round(o.b.left); h.x.set(k, (h.x.get(k) || 0) + 1); horiz.set(o.svg, h); });
    horiz.forEach((h, k) => horiz.set(k, h.n >= 3 && Math.max(...h.x.values()) >= h.n * .6));
    if (!own.some(o => o.off)) return [];
    const out = [];
    card.querySelectorAll('svg text').forEach(t => {
      if (t.hasAttribute('data-lgoff') || t.closest('.axis, .tick')) return;
      const b = t.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      let best = null, bd = Infinity;
      own.forEach(o => {
        const r = o.b; let d = Infinity;
        if (o.dot) {
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          if (Math.abs(cx - x) <= 6 && Math.abs(cy - y) <= 22) d = Math.abs(cy - y);
        } else {
          const inX = cx >= r.left - 1 && cx <= r.right + 1, inY = cy >= r.top - 1 && cy <= r.bottom + 1;
          const hz = horiz.get(o.svg);
          if (!hz && inX && b.bottom >= r.top - 24 && b.bottom <= r.top + 4 && r.width < 160) d = Math.abs(b.bottom - r.top);
          else if (hz && inY && b.left >= r.right - 4 && b.left <= r.right + 14 && r.height < 40) d = Math.abs(b.left - r.right) + Math.abs(cy - (r.top + r.height / 2));
          else if (inX && inY && r.width < 160) d = 30;
        }
        if (d < bd) { bd = d; best = o; }
      });
      if (best && best.off) out.push(t);
    });
    return out;
  }

  const watched = new WeakSet();
  function watch(card) {
    if (watched.has(card)) return; watched.add(card);
    let busy = false;
    new MutationObserver(ms => {
      if (busy || !ms.some(m => m.type === 'childList')) return;
      busy = true; requestAnimationFrame(() => { apply(card); busy = false; });
      clearTimeout(card.__lgT); card.__lgT = setTimeout(() => apply(card), 1700);   /* again once the bars have grown in */
    }).observe(card, { childList: true, subtree: true });
  }

  document.addEventListener('click', e => {
    const it = e.target.closest(ITEMS); if (!it) return;
    const card = it.closest(CARD), col = swatch(it); if (!card || !col) return;
    if (!it.classList.contains('off') && !marks(card, col).length) return;   /* nothing in the card uses this colour */
    it.classList.toggle('off');
    it.setAttribute('aria-pressed', String(!it.classList.contains('off')));
    apply(card); watch(card);
  });
})();
