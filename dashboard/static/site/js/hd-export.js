/* "HD image" button for every page of the hub (RCTO, Cross Analysis, Grid, Chat): saves the page as a sharp PNG (3x),
   or as an HTML "scroll view" whose header stays fixed. Pages without a #hdShot button get one in the header tools.
   The page is copied with its live styles (only styles that differ from the browser default are kept, so even long
   pages stay light), drawn into an SVG <foreignObject> and rendered onto a large canvas. */
(function () {
  'use strict';
  const SCALE = 3, MAX_SIDE = 32000, MAX_PIXELS = 200e6;
  const SKIP = '.dlbtn,.dlmenu,.tip,.kc-nav,.xperiod,script,noscript,style,#hdShot,#hdMenu,[data-hd-head],[data-hd-skip],iframe';

  /* default computed style per tag, read inside an empty iframe so page CSS does not leak in */
  let frame = null; const DEF = {};
  function defaults(el) {
    const key = (el.namespaceURI || '') + '|' + el.localName;
    if (DEF[key]) return DEF[key];
    if (!frame) { frame = document.createElement('iframe'); frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;border:0;visibility:hidden'; document.body.appendChild(frame); }
    const d = frame.contentDocument;
    let host = d.body, n;
    if (el.namespaceURI === 'http://www.w3.org/2000/svg') {
      host = d.querySelector('svg') || d.body.appendChild(d.createElementNS('http://www.w3.org/2000/svg', 'svg'));
      n = el.localName === 'svg' ? d.createElementNS(el.namespaceURI, 'svg') : d.createElementNS(el.namespaceURI, el.localName);
    } else n = d.createElement(el.localName);
    host.appendChild(n);
    const cs = frame.contentWindow.getComputedStyle(n), o = {};
    for (let i = 0; i < cs.length; i++) o[cs[i]] = cs.getPropertyValue(cs[i]);
    n.remove();
    return (DEF[key] = o);
  }

  /* copy live styles onto the clone: keep a property unless it equals both the tag default and the parent's value */
  function inline(src, dst, parentCS) {
    const cs = getComputedStyle(src), df = defaults(src);
    let out = '';
    for (let i = 0; i < cs.length; i++) {
      const p = cs[i], v = cs.getPropertyValue(p);
      if (parentCS && v === df[p] && v === parentCS.getPropertyValue(p)) continue;
      if (p.startsWith('--')) continue;
      out += p + ':' + v + ';';
    }
    dst.setAttribute('style', out + 'animation:none;transition:none;scrollbar-width:none;');
    const kids = Array.prototype.filter.call(src.children, e => !e.matches(SKIP));
    const dk = Array.prototype.slice.call(dst.children);
    for (let i = 0; i < kids.length; i++) if (dk[i]) inline(kids[i], dk[i], cs);
    /* ::before / ::after are not part of the DOM: turn them into real spans so arrows, dots and bars survive */
    if (src.namespaceURI !== 'http://www.w3.org/2000/svg') ['::before', '::after'].forEach(ps => {
      const pc = getComputedStyle(src, ps), c = pc.getPropertyValue('content');
      if (!c || c === 'none' || c === 'normal') return;
      const sp = dst.ownerDocument.createElementNS('http://www.w3.org/1999/xhtml', 'span'), sd = defaults(sp);
      let o = '';
      for (let i = 0; i < pc.length; i++) { const q = pc[i], v = pc.getPropertyValue(q); if (q.startsWith('--') || q === 'content') continue; if (v === sd[q] && v === cs.getPropertyValue(q)) continue; o += q + ':' + v + ';'; }
      sp.setAttribute('style', o);
      const txt = c.replace(/^["']|["']$/g, ''); if (txt && !/^(url|counter|attr)\(/.test(c)) sp.textContent = txt;
      if (ps === '::before') dst.insertBefore(sp, dst.firstChild); else dst.appendChild(sp);
    });
  }

  function pageBg() {
    const dark = (document.documentElement.getAttribute('data-theme') || '') !== 'light';
    const v = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    return v && !/gradient/.test(v) ? v : (dark ? '#04110A' : '#F4F8F2');
  }
  function fileName() {
    const tab = (document.querySelector('#tabs a.on, .tabs a.on, .tabs a[aria-current="page"]') || {}).textContent || document.title.split('·')[0] || 'Dashboard';
    const d = new Date(), p = x => (x < 10 ? '0' : '') + x;
    return tab.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '_' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.png';
  }
  function save(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* render one element to a canvas at scale k (Promise) */
  /* <img> files are not loaded inside an SVG image: put them in as data URLs */
  const IMG = {};
  async function embedImages(clone) {
    for (const im of clone.querySelectorAll('img')) {
      const src = im.getAttribute('src'); if (!src || src.startsWith('data:')) continue;
      try {
        if (!IMG[src]) { const b = await (await fetch(src)).blob(); IMG[src] = await dataUrlOf(b); }
        im.setAttribute('src', IMG[src]);
      } catch (e) { /* leave it */ }
    }
  }
  async function toCanvas(root, k, wForce, hForce) {
    const w = Math.ceil(wForce || root.scrollWidth), h = Math.ceil(hForce || root.scrollHeight);
    /* WebGL canvases (3D map) come out empty in a DOM copy: put a picture in their place (first map canvas = whole map, others blank) */
    const cap = root.querySelector('#g3-map') && window.Geo3D && Geo3D.capture ? await Geo3D.capture(k) : null;
    const live = Array.from(root.querySelectorAll('canvas'));
    const clone = root.cloneNode(true);
    const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    let mapDone = false;
    Array.from(clone.querySelectorAll('canvas')).forEach((cc, i) => {
      const src = live[i]; let url = null;
      if (cap && cap.canvases.includes(src)) { url = mapDone ? BLANK : cap.url; mapDone = true; }
      else { try { url = src.toDataURL('image/png'); } catch (e) { url = null; } }
      if (!url) return;
      const im = clone.ownerDocument.createElement('img'); im.setAttribute('src', url);
      cc.replaceWith(im);
    });
    clone.querySelectorAll(SKIP).forEach(n => n.remove());
    inline(root, clone, null);
    let node = clone;
    if (clone.localName === 'body') {           /* a <body> cannot sit inside the SVG: move its content into a div */
      node = document.createElement('div'); node.setAttribute('style', clone.getAttribute('style') || '');
      while (clone.firstChild) node.appendChild(clone.firstChild);
    }
    clone.querySelectorAll('img[src^="data:image/png"]').forEach(im => { im.style.objectFit = 'fill'; });
    await embedImages(node);
    return new Promise((resolve, reject) => {
      node.style.cssText += `;margin:0;width:${w}px;height:${h}px;box-sizing:border-box;background:${pageBg()};position:static;top:auto;overflow:hidden;`;
      const html = new XMLSerializer().serializeToString(node);
      const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${html}</foreignObject></svg>`;
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
          const g = c.getContext('2d'); g.fillStyle = pageBg(); g.fillRect(0, 0, c.width, c.height);
          g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
          resolve({ c, w, h });
        } catch (e) { reject(e); }
      };
      img.onerror = reject;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    });
  }
  const blobOf = (c, type) => new Promise(r => c.toBlob(r, type || 'image/png'));
  const dataUrlOf = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });

  /* header (app bar) + page, both at the same scale and width */
  /* what to shoot: Cross Analysis keeps its #xcap block; other pages use the whole body minus the top header */
  function parts() {
    const xcap = document.getElementById('xcap');
    const head = document.querySelector('header.xbar, header.appbar, .appbar, body > .bar, header.topbar, header.nav, body > header');
    if (xcap) return { root: xcap, head, inside: false };
    return { root: document.body, head, inside: !!(head && document.body.contains(head)) };
  }
  async function shoot() {
    const { root, head, inside } = parts();
    try {
      const hh = head ? head.offsetHeight : 0;
      const w = Math.ceil(Math.max(root.scrollWidth, head ? head.scrollWidth : 0));
      const bh = Math.max(1, root.scrollHeight - (inside ? hh : 0));
      const H = bh + hh;
      const k = Math.max(1, Math.min(SCALE, MAX_SIDE / Math.max(w, H), Math.sqrt(MAX_PIXELS / (w * H))));
      const hd = head ? await toCanvas(head, k, w) : null;
      if (head) head.setAttribute('data-hd-head', '');           /* leave the header out of the body picture */
      const bd = await toCanvas(root, k, w, bh);
      return { hd, bd, k, w };
    } finally { if (head) head.removeAttribute('data-hd-head'); }
  }

  async function savePng(S) {
    const c = document.createElement('canvas');
    c.width = S.bd.c.width; c.height = S.bd.c.height + (S.hd ? S.hd.c.height : 0);
    const g = c.getContext('2d'); g.fillStyle = pageBg(); g.fillRect(0, 0, c.width, c.height);
    if (S.hd) g.drawImage(S.hd.c, 0, 0);
    g.drawImage(S.bd.c, 0, S.hd ? S.hd.c.height : 0);
    const b = await blobOf(c); if (b) save(b, fileName());
  }

  async function saveViewer(S) {
    const bodyUrl = await dataUrlOf(await blobOf(S.bd.c));
    const headUrl = S.hd ? await dataUrlOf(await blobOf(S.hd.c)) : '';
    const title = document.title.replace(/[<>&]/g, '');
    const page = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>html,body{margin:0;background:${pageBg()}}.wrap{max-width:${S.w}px;margin:0 auto}
.hd{position:sticky;top:0;z-index:5;box-shadow:0 10px 24px -14px rgba(0,0,0,.65)}img{display:block;width:100%;height:auto}</style></head>
<body><div class="wrap">${headUrl ? `<div class="hd"><img src="${headUrl}" alt="header"></div>` : ''}<img src="${bodyUrl}" alt="${title}"></div></body></html>`;
    save(new Blob([page], { type: 'text/html' }), fileName().replace(/\.png$/, '_scroll.html'));
  }

  function capture(btn, mode) {
    const label = btn.innerHTML; btn.disabled = true; btn.textContent = 'Preparing…';
    const done = () => { btn.disabled = false; btn.innerHTML = label; };
    setTimeout(async () => {
      try { const S = await shoot(); await (mode === 'html' ? saveViewer(S) : savePng(S)); }
      catch (e) { console.error('HD image failed', e); }
      done();
    }, 30);
  }

  /* small menu under the HD button */
  function menu(btn) {
    let m = document.getElementById('hdMenu');
    if (m) { m.remove(); return; }
    m = document.createElement('div'); m.id = 'hdMenu'; m.className = 'hd-menu';
    m.innerHTML = '<button type="button" data-m="png"><b>PNG · full page</b><span>header + whole dashboard in one image</span></button>'
      + '<button type="button" data-m="html"><b>Scroll view · fixed header</b><span>opens in any browser, header stays on top</span></button>';
    document.body.appendChild(m);
    const r = btn.getBoundingClientRect();
    m.style.top = (r.bottom + window.scrollY + 6) + 'px';
    m.style.left = Math.max(8, r.right + window.scrollX - m.offsetWidth) + 'px';
    m.onclick = e => { const o = e.target.closest('[data-m]'); if (!o) return; m.remove(); capture(btn, o.dataset.m); };
    setTimeout(() => document.addEventListener('click', function off(e) { if (!e.target.closest('#hdMenu')) { const x = document.getElementById('hdMenu'); if (x) x.remove(); document.removeEventListener('click', off); } }), 0);
  }

  /* button + menu styles, so pages without the Cross Analysis CSS look the same */
  const CAM = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="4"/></svg>';
  function setup() {
    if (!document.getElementById('hd-css')) {
      const st = document.createElement('style'); st.id = 'hd-css';
      st.textContent = '.hd-pill{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border-radius:999px;border:1px solid var(--chip-line,var(--line,rgba(128,128,128,.3)));background:var(--chip,transparent);color:var(--ink,inherit);font:700 13px var(--font,inherit);cursor:pointer;white-space:nowrap}\n@media (max-width:1500px){.hd-pill span{display:none}.hd-pill{padding:0 10px}}.hd-pill:hover{border-color:var(--accent-text,#6366F1)}.hd-pill[disabled],.hd-fab[disabled]{opacity:.6;cursor:progress}\n.hd-fab{position:fixed;right:18px;bottom:18px;z-index:9998;display:inline-flex;align-items:center;gap:7px;padding:10px 15px;border-radius:999px;border:1px solid var(--line,rgba(128,128,128,.3));background:var(--card,#fff);color:var(--ink,#0f172a);font:700 13.5px var(--font,inherit);box-shadow:0 12px 28px -12px rgba(0,0,0,.45);cursor:pointer}\n.hd-menu{position:absolute;z-index:9999;min-width:270px;padding:6px;border-radius:12px;border:1px solid var(--line,rgba(128,128,128,.25));background:#fff;color:#0f172a;box-shadow:0 18px 40px -16px rgba(0,0,0,.5)}\nhtml[data-theme="dark"] .hd-menu{background:#0B1A12;color:#EAF3EC}\n.hd-menu button{display:grid;gap:2px;width:100%;text-align:left;padding:9px 11px;border:0;border-radius:9px;background:transparent;color:inherit;cursor:pointer}\n.hd-menu button:hover{background:rgba(148,163,184,.14)}.hd-menu b{font:800 13.5px var(--font,inherit)}.hd-menu span{font:600 12px var(--font,inherit);opacity:.7}';
      document.head.appendChild(st);
    }
    if (document.getElementById('hdShot')) return;
    const tools = document.querySelector('header.xbar .tools, .appbar .tools, body > .bar .tools, header.topbar .tools, header .tools, header .end');
    const b = document.createElement('button'); b.type = 'button'; b.id = 'hdShot'; b.title = 'Save this page as a high-resolution image';
    b.className = tools ? 'hd-pill' : 'hd-fab'; b.innerHTML = CAM + '<span>HD image</span>';
    if (tools) tools.insertBefore(b, tools.firstChild); else document.body.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();

  window.PageExport = { capture };
  document.addEventListener('click', e => { const b = e.target.closest('#hdShot'); if (b && !b.disabled) menu(b); });
})();
