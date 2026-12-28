/*
 * The Oxford book: a set of cloth-bound volumes in 3D, by season and weather, plus the whole album.
 *   browse   the volumes hang in a wave (or stand on a shelf); scroll, drag or ← → to move along them
 *   detail   one volume is pulled out: drag to turn it, open its cover, then scroll: it opens flat and
 *            becomes the scrapbook pages (Book, in photography.js), closes again, and the plates follow
 * Curation (cloth colours, cover photographs, buildings) is in photography-data.js.
 * three.js is only fetched when the book is first opened. Without WebGL the pages still work, flat.
 */
(() => {
  'use strict';
  const kit = window.PhotoKit, Book = kit && kit.Book;
  if (!Book) return;
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

  const $ = id => document.getElementById(id);
  const view = $('book'), cv = $('oxCanvas'), scroller = $('oxScroll'), reading = $('oxReading'), bookEl = $('bookEl');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lab = (it, c = 1.35) => { const [L, a, b] = it.lab || [60, 0, 6]; return `lab(${L}% ${a * c} ${b * c})`; };
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

  /* ── the volumes ───────────────────────────────────────────────────── */
  const D = Book.data, chapters = Book.chapters;
  const album = chapters.flatMap(c => c.items);
  // a volume holds one chapter, or several short ones bound together (`volumes` in photography-data.js)
  const V = [{
    only: null, no: 'The whole album', short: D.title, title: D.title, name: 'The whole album', line: `${D.subtitle}.`,
    cloth: D.cloth || '#22344b', items: album,
  }, ...(D.volumes || chapters.map(c => ({ chapters: [c.id] }))).map((o, i) => {
    const only = o.chapters.map(id => chapters.findIndex(c => c.id === id)).filter(k => k >= 0), first = chapters[only[0]];
    const items = only.flatMap(k => chapters[k].items), v = { ...first, ...o };
    return { only, no: `Volume ${ROMAN[i]}`, short: v.tab, title: v.tab, name: v.name, line: v.line, cloth: v.cloth || '#5a6878', items,
      opener: first, cover: items.find(it => it.key.includes(v.cover)) || items[0] };
  })];
  const N = V.length, ALL = V[0].items;
  const plateNo = it => album.indexOf(it) + 1;                   // numbered through the whole album

  /* ── state ─────────────────────────────────────────────────────────── */
  const START = Math.min(2, N - 1);
  let mode = 'browse', active = START, pos = START, to = START, layout = 0, layoutTo = 0, detail = 0;
  let turn = 0, turnTo = 0, turnVel = 0, spin = 0, wantOpen = false, hover = -1, drag = null, rot = null;
  let G = null, starting = false, started = false, running = false, flat = false;

  /* ── words ─────────────────────────────────────────────────────────── */
  let scr = 0;
  function scramble(el, text) {
    cancelAnimationFrame(scr);
    if (reduced) { el.textContent = text; return; }
    const A = 'abcdefghiklmnoprstuvy';
    let f = 0;
    const run = () => {
      const n = Math.min(text.length, Math.floor(++f * .5));
      el.textContent = text.slice(0, n) + [...text.slice(n)].map(c => (c === ' ' ? c : A[(Math.random() * A.length) | 0])).join('');
      if (n < text.length) scr = requestAnimationFrame(run);
    };
    run();
  }
  // the ruler along the foot of the wall: one mark per photograph, in that photograph's own colour
  $('oxRuler').innerHTML = ALL.map((it, i) => `<i style="--c:${lab(it)}">${(i + 1) % 10 === 0 || i === 0 ? `<b>${i + 1}</b>` : ''}</i>`).join('');
  $('oxRooms').innerHTML = V.map((v, i) => `<button data-i="${i}">${esc(v.short)}</button>`).join('');

  function label(i) {
    active = i;
    const v = V[i];
    $('oxNo').textContent = v.no;
    $('oxTitle').setAttribute('aria-label', v.title);
    scramble($('oxTitle'), v.title);
    $('oxLine').textContent = v.line;
    [...$('oxRuler').children].forEach((m, k) => m.classList.toggle('on', v.items.includes(ALL[k])));
    $('oxRooms').querySelectorAll('button').forEach(b => b.setAttribute('aria-current', +b.dataset.i === i));
    $('oxPrev').disabled = i === 0; $('oxNext').disabled = i === N - 1;
    words();
  }
  function words() {
    const v = V[active], d = mode === 'detail';
    $('oxOpen').textContent = d ? 'Turn the pages ↓' : 'Take it off the shelf →';
    $('oxTag1').textContent = d ? '' : v.only === null ? 'all of them, in one' : v.name.toLowerCase();
    $('oxTag2').textContent = d ? (wantOpen ? 'Close the cover' : 'Open the cover') : `${v.items.length} photographs`;
    $('oxTag2').tabIndex = d ? 0 : -1;
  }

  /* ── moving along the volumes ──────────────────────────────────────── */
  const go = i => { to = clamp(Math.round(i), 0, N - 1); if (reduced) pos = to; };
  const snap = () => { to = Math.round(clamp(to, 0, N - 1)); };
  let wheelT = 0;
  view.addEventListener('wheel', e => {
    if (mode !== 'browse') return;
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    to = clamp(to + clamp(d, -160, 160) * .0032, -.3, N - .7);
    clearTimeout(wheelT); wheelT = setTimeout(snap, 150);
  }, { passive: false });
  $('oxPrev').onclick = () => go(Math.round(to) - 1);
  $('oxNext').onclick = () => go(Math.round(to) + 1);
  $('oxRooms').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
  function arrange(l) {
    layoutTo = l;
    $('oxViews').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === l));
  }
  $('oxViews').onclick = e => { const b = e.target.closest('button'); if (b) arrange(+b.dataset.l); };

  cv.addEventListener('pointermove', e => {
    if (mode !== 'browse' || !G) return;
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.m = Math.max(drag.m, Math.hypot(dx, dy));
      to = clamp(drag.t - (dx + (layoutTo ? 0 : dy) * .6) / (innerWidth * (layoutTo ? .1 : .22)), -.3, N - .7);
      return;
    }
    hover = G.pick(e.clientX, e.clientY);
    cv.classList.toggle('point', hover >= 0);
  });
  cv.addEventListener('pointerleave', () => { hover = -1; });
  cv.addEventListener('pointerdown', e => {
    if (mode !== 'browse' || !G) return;
    drag = { x: e.clientX, y: e.clientY, t: to, m: 0, i: G.pick(e.clientX, e.clientY) };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.m >= 7) snap();
    else if (d.i >= 0) { if (d.i === Math.round(pos)) enter(); else go(d.i); }
  });
  cv.addEventListener('pointercancel', () => { drag = null; snap(); });

  // the photographs at the end of a volume, all of one height: three uprights to a row, or a wide one beside
  // an upright; on a phone two uprights, or a wide one by itself. An upright may move up to fill a row.
  const ratio = it => it.w / it.h, phone = matchMedia('(max-width: 820px)');
  function rows(items) {
    const left = items.map((_, k) => k), out = [], wide = k => ratio(items[k]) > 1.05;
    const upright = () => { const at = left.findIndex(k => !wide(k)); return at < 0 ? [] : left.splice(at, 1); };
    while (left.length) {
      const r = [left.shift()];
      if (phone.matches) { if (!wide(r[0])) r.push(...upright()); }
      else if (wide(r[0])) r.push(...upright());
      else if (left.length) { r.push(left.shift()); if (!wide(r[1])) r.push(...upright()); }
      out.push(r);
    }
    // never one alone at the end: the last row of three lends it an upright
    const end = out[out.length - 1], from = out.findLastIndex(r => r.length > 2);
    if (end.length === 1 && from >= 0) { end.unshift(out[from].pop()); out.push(out.splice(from, 1)[0]); }
    return out;
  }
  function sheet(v) {
    $('oxSheet').innerHTML = rows(v.items).map(row => {
      const sum = row.reduce((a, k) => a + ratio(v.items[k]), 0);
      return `<div class="ox-row" style="--sum:${sum.toFixed(3)}">${row.map(k => {
        const it = v.items[k], h = x => Math.round(x * ratio(it));
        return `<button data-k="${k}" style="--r:${ratio(it).toFixed(3)}" aria-label="Look closer at photograph ${k + 1}">
          <img src="${it.thumb}" srcset="${it.wall || it.thumb} ${h(480)}w, ${it.thumb} ${h(700)}w, ${it.mid || it.thumb} ${h(1400)}w" sizes="${Math.round(84 * ratio(it) / Math.max(sum, phone.matches ? 1.33 : 2))}vw"
               width="${it.w}" height="${it.h}" alt="" loading="lazy" decoding="async"><span>${plateNo(it)}</span></button>`;
      }).join('')}</div>`;
    }).join('');
  }
  phone.addEventListener('change', () => { if (mode === 'detail') sheet(V[active]); });

  /* ── one volume ────────────────────────────────────────────────────── */
  function enter(i = Math.round(clamp(pos, 0, N - 1))) {
    stopPlay();
    mode = 'detail'; pos = to = i; hover = -1; wantOpen = false;
    turn = -Math.PI * 2; turnTo = 0; turnVel = 0;
    label(i);
    const v = V[i];
    if (G) view.style.setProperty('--marble', `url(${G.marble(i)})`);
    Book.load(v.only);
    $('oxSwatches').innerHTML = v.items.map((it, k) => `<button data-k="${k}" style="--c:${lab(it)}" aria-label="Photograph ${k + 1}"></button>`).join('');
    $('oxBig').textContent = v.only === null ? 'Every plate' : v.name;
    sheet(v);
    $('oxSet').innerHTML = V.map((o, k) => (k === i ? '' : `<button data-i="${k}"><small>${esc(o.no)}</small>${esc(o.title)}</button>`)).join('');
    view.classList.add('detail');
    scroller.scrollTop = 0;
    lit();
  }
  function leave() {
    if (mode !== 'detail' || flat) return;
    stopPlay();
    mode = 'browse'; wantOpen = false;
    view.classList.remove('detail');
    scroller.scrollTop = 0;
    label(active);
  }
  const toPages = () => scroller.scrollTo({ top: reading.offsetTop, behavior: reduced ? 'auto' : 'smooth' });
  const toggleCover = () => {
    wantOpen = !wantOpen;
    if (wantOpen) { turnTo = Math.round(turnTo / (Math.PI * 2)) * Math.PI * 2 + .35; turnVel = 0; }
    words();
  };
  $('oxOpen').onclick = () => { if (mode === 'detail') toPages(); else enter(); };
  $('oxTag2').onclick = () => { if (mode === 'detail') toggleCover(); else enter(); };
  $('oxBack').onclick = leave;
  $('oxSet').onclick = e => { const b = e.target.closest('button'); if (b) enter(+b.dataset.i); };
  $('oxSheet').onclick = e => {
    const b = e.target.closest('button');
    if (b) kit.Closer.open(V[active].items, +b.dataset.k, it => `Plate ${plateNo(it)}`);
  };

  // drag the volume to turn it round; a tap opens or closes its cover
  const hero = $('oxHero');
  hero.addEventListener('pointerdown', e => { rot = { x: e.clientX, r: turnTo, l: e.clientX, t: performance.now(), v: 0, m: 0 }; hero.setPointerCapture(e.pointerId); });
  hero.addEventListener('pointermove', e => {
    if (!rot) return;
    const now = performance.now(), k = 7 / innerWidth;
    rot.m = Math.max(rot.m, Math.abs(e.clientX - rot.x));
    turnTo = rot.r + (e.clientX - rot.x) * k;
    rot.v = (e.clientX - rot.l) * k / Math.max(8, now - rot.t) * 1000; rot.l = e.clientX; rot.t = now;
  });
  hero.addEventListener('pointerup', e => {
    if (!rot) return;
    const tap = rot.m < 6; turnVel = tap ? 0 : clamp(rot.v, -9, 9); rot = null;
    if (tap && G && G.pick(e.clientX, e.clientY) === active) toggleCover();
  });
  hero.addEventListener('pointercancel', () => { rot = null; });

  /* ── the pages: a colour swatch per photograph, and pages that turn themselves ── */
  let playing = 0, last = false;
  function lit(st) {
    if (st) { lit.items = st.items; last = st.last; }
    const items = V[active].items, on = (lit.items || []).map(it => items.indexOf(it)).filter(k => k >= 0);
    const end = on.length ? Math.max(...on) : -1;
    [...$('oxSwatches').children].forEach((b, k) => { b.classList.toggle('on', on.includes(k)); b.classList.toggle('seen', k < end); });
  }
  Book.onTurn = lit;
  $('oxSwatches').onclick = e => { const b = e.target.closest('button'); if (b) { stopPlay(); Book.goTo(V[active].items[+b.dataset.k]); } };
  function playIcon() {
    $('bookPlay').querySelector('path').setAttribute('d', playing ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M5 3l8 5-8 5z');
    $('bookPlay').setAttribute('aria-label', playing ? 'Stop turning the pages' : 'Turn the pages by themselves');
  }
  function stopPlay() { clearInterval(playing); playing = 0; playIcon(); }
  $('bookPlay').onclick = () => {
    if (playing) { stopPlay(); return; }
    if (last) Book.load(V[active].only);
    Book.step(1);
    playing = setInterval(() => { if (last) stopPlay(); else if (!kit.Closer.isOpen) Book.step(1); }, 3200);
    playIcon();
  };

  function key(e) {
    const r = e.key === 'ArrowRight', l = e.key === 'ArrowLeft', btn = e.target.closest && e.target.closest('button');
    if (mode === 'browse') {
      if (r || e.key === 'ArrowDown') { e.preventDefault(); go(Math.round(to) + 1); }
      if (l || e.key === 'ArrowUp') { e.preventDefault(); go(Math.round(to) - 1); }
      if (e.key === 'Enter' && !btn) enter();
      return;
    }
    if (e.key === 'Escape') leave();
    if (r || l) {
      if (flat || scroller.scrollTop > innerHeight * .4) { stopPlay(); Book.step(r ? 1 : -1); }
      else turnTo += r ? -.6 : .6;
    }
  }

  /* ═════════════════════════ the 3D volumes ═════════════════════════ */
  async function build3d() {
    const T = await import(THREE_URL);
    await Promise.all(['500 60px "Cormorant Garamond"', 'italic 500 40px "Cormorant Garamond"', '700 40px "Caveat"']
      .map(f => document.fonts.load(f).catch(() => {})));
    const R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    R.setPixelRatio(Math.min(devicePixelRatio, 2));
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60);
    cam.position.z = 10;

    // the light of the gallery: a skylight above, pale blue walls, a little warmth from the left
    const room = new T.Scene();
    room.background = new T.Color('#d3d5d6');
    const lamp = (c, k, x, y, z, w, h) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    };
    lamp('#fff6e2', 7, 0, 6, 3, 8, 3); lamp('#ffe9c4', 5, -6, 2, 5, 3, 5); lamp('#fff3e2', 4, 7, 1, 3, 3, 6); lamp('#5d6b7c', 1, 0, -6, 0, 14, 14);
    const pm = new T.PMREMGenerator(R);
    scene.environment = pm.fromScene(room, .03).texture;
    scene.add(new T.HemisphereLight('#ffffff', '#e6dccb', .7));
    const sun = new T.DirectionalLight('#fff8ec', 1.75);
    sun.position.set(-3.5, 6, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 24 });
    sun.shadow.bias = -.0006; sun.shadow.normalBias = .012; sun.shadow.radius = 6;
    scene.add(sun);

    /* ── drawn textures ── */
    const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
    const tex = (c, colour = true) => { const t = new T.CanvasTexture(c); if (colour) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
    const seeded = n => () => ((n = (n * 1664525 + 1013904223) >>> 0) / 4294967296);
    const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
    const GILT = '#d6b46e', PAPER = '#f4eddd';
    const font = (px, it) => `${it ? 'italic ' : ''}500 ${px}px "Cormorant Garamond", serif`;
    const spaced = (x, s) => { if ('letterSpacing' in x) x.letterSpacing = s; };

    // woven book cloth, worn paler along its edges and a little stained, as an old binding is
    function cloth(x, w, h, hex, seed) {
      const [r, g, b] = rgb(hex), rnd = seeded(seed), im = x.createImageData(w, h), d = im.data;
      for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p += 4) {
        const weave = ((i >> 1) + (j >> 1)) % 2 ? 5 : -5;
        const n = (rnd() - .5) * 16 + weave + Math.sin(i * .013 + seed) * Math.sin(j * .009 + seed) * 5;
        const edge = Math.min(i, j, w - i, h - j), wear = edge < 9 ? (9 - edge) * 5 * rnd() : 0;
        d[p] = r + n + wear; d[p + 1] = g + n + wear * .92; d[p + 2] = b + n + wear * .8; d[p + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      const v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .55);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,12,4,.2)');
      x.fillStyle = v; x.fillRect(0, 0, w, h);
    }
    // gilt tooling is drawn twice with the same strokes: once in gold on the cloth, once as the metal
    // mask (blue = metal, green = roughness), so only the gold catches the light
    // (gold would vanish on a pale, honey-coloured cloth, so there the tooling is a dark brown ink)
    const pale = hex => { const [r, g, b] = rgb(hex); return .3 * r + .59 * g + .11 * b > 125; };
    const tooled = (w, h, hex, ground, tool) => {
      const ink = pale(hex);
      const col = canvas(w, h, x => { ground(x); tool(x, ink ? '#43290f' : GILT); });
      const met = canvas(w, h, x => { x.fillStyle = 'rgb(0,205,0)'; x.fillRect(0, 0, w, h); tool(x, ink ? 'rgb(0,170,0)' : 'rgb(0,80,255)', true); });
      return { map: tex(col), metalnessMap: tex(met, false), roughnessMap: tex(met, false), metalness: 1, roughness: 1 };
    };
    // a gilt frame: a thick and a thin rule, with a fan of fine arcs and a lozenge in each corner
    const frame = (x, w, h, m) => {
      const n = m + 13, R = 62;
      x.lineWidth = 5; x.strokeRect(m, m, w - 2 * m, h - 2 * m);
      x.lineWidth = 1.8;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        x.save(); x.translate(sx > 0 ? n : w - n, sy > 0 ? n : h - n); x.scale(sx, sy);
        x.beginPath(); x.moveTo(w / 2 - n, 0); x.lineTo(R, 0); x.arc(0, 0, R, 0, Math.PI / 2); x.lineTo(0, h / 2 - n); x.stroke();
        for (const r of [22, 48]) { x.beginPath(); x.arc(0, 0, r, 0, Math.PI / 2); x.stroke(); }
        for (let k = 0; k <= 4; k++) { const a = k * Math.PI / 8; x.beginPath(); x.moveTo(22 * Math.cos(a), 22 * Math.sin(a)); x.lineTo(48 * Math.cos(a), 48 * Math.sin(a)); x.stroke(); }
        x.translate(56, 56); x.rotate(Math.PI / 4); x.fillRect(-4, -4, 8, 8);
        x.restore();
      }
    };
    const load = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

    const dome = await load('assets/images/photography/brand/book-contents.png');
    const CW = 720, CH = 1000;
    // the Radcliffe Camera from the contents drawing, stamped in one colour
    const stamp = (x, ink, cx, top, h) => {
      if (!dome) return;
      const sx = 14, sy = 117, sw = 489, sh = 720, w = h * sw / sh;
      const c = canvas(sw, sh, y => { y.drawImage(dome, sx, sy, sw, sh, 0, 0, sw, sh); y.globalCompositeOperation = 'source-in'; y.fillStyle = ink; y.fillRect(0, 0, sw, sh); });
      x.drawImage(c, cx - w / 2, top, w, h); x.drawImage(c, cx - w / 2, top, w, h);
    };
    function coverMaps(v, i, photo) {
      const pw = 430, ph = 560, px = (CW - pw) / 2, py = 118;
      return tooled(CW, CH, v.cloth, x => cloth(x, CW, CH, v.cloth, i * 77 + 5), (x, ink, mask) => {
        x.strokeStyle = x.fillStyle = ink; x.textAlign = 'center';
        frame(x, CW, CH, 40);
        if (photo) {
          // the photograph, set into the board behind a gilt line
          x.lineWidth = 3; x.strokeRect(px - 14, py - 14, pw + 28, ph + 28);
          if (mask) { x.fillStyle = 'rgb(0,130,0)'; x.fillRect(px, py, pw, ph); } else {
            x.fillStyle = PAPER; x.fillRect(px - 5, py - 5, pw + 10, ph + 10);
            const s = Math.max(pw / photo.width, ph / photo.height), sw = pw / s, sh = ph / s;
            x.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) * .55, sw, sh, px, py, pw, ph);
            x.fillStyle = 'rgba(214,170,105,.13)'; x.fillRect(px, py, pw, ph);          // a little foxed
            const g = x.createLinearGradient(px, py, px, py + 26); g.addColorStop(0, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
            x.fillStyle = g; x.fillRect(px, py, pw, 26);
          }
          x.fillStyle = ink;
          let fs = 78; x.font = font(fs); while (x.measureText(v.title).width > CW * .72 && fs > 30) x.font = font(--fs);
          x.fillText(v.title, CW / 2, 800);
          x.font = font(26); spaced(x, '8px'); x.fillText('OXFORD', CW / 2 + 4, 864); spaced(x, '0px');
        } else {
          stamp(x, ink, CW / 2, 170, 430);
          x.font = font(118); x.fillText(D.title, CW / 2, 760);
          x.font = font(32, true); x.fillText('Graduation days', CW / 2, 822);
        }
      });
    }
    function backMaps(v, i) {
      return tooled(CW, CH, v.cloth, x => cloth(x, CW, CH, v.cloth, i * 77 + 31), (x, ink) => {
        x.strokeStyle = x.fillStyle = ink; frame(x, CW, CH, 40); stamp(x, ink, CW / 2, CH / 2 - 95, 190);
      });
    }
    const SW = 200, BANDS = [.17, .36, .66, .85];
    function spineMaps(v, i) {
      const lx = 0, ly = CH * .175, lh = CH * .18;
      return tooled(SW, CH, v.cloth, x => {
        cloth(x, SW, CH, v.cloth, i * 77 + 53);
        x.fillStyle = pale(v.cloth) ? 'rgba(250,240,215,.5)' : 'rgba(24,14,10,.62)'; x.fillRect(lx, ly, SW, lh);               // the title label
      }, (x, ink) => {
        x.strokeStyle = x.fillStyle = ink; x.textAlign = 'center'; x.lineWidth = 3;
        for (const b of BANDS) for (const o of [-14, 14]) { x.beginPath(); x.moveTo(0, b * CH + o); x.lineTo(SW, b * CH + o); x.stroke(); }
        for (const y of [.03, .97]) { x.beginPath(); x.moveTo(0, y * CH); x.lineTo(SW, y * CH); x.stroke(); }
        const words = v.title.split(v.title.length > 9 ? /[ ·]+/ : ' · ');
        let px = 46; x.font = font(px); while (Math.max(...words.map(t => x.measureText(t).width)) > SW * .74 && px > 18) x.font = font(--px);
        words.forEach((t, k) => x.fillText(t, SW / 2, ly + lh / 2 + px * .3 + (k - (words.length - 1) / 2) * px * 1.05));
        x.font = font(56); x.fillText(v.only === null ? '✦' : ROMAN[i - 1], SW / 2, CH * .775);
        stamp(x, ink, SW / 2, CH * .445, 130);
      });
    }
    // hand-marbled endpapers, combed from the colours of the volume's own photographs
    const marbles = [];
    function marble(i) {
      if (marbles[i]) return marbles[i];
      const v = V[i], r = seeded(i * 991 + 7), W = 432, H = 600;
      const c = canvas(W, H, x => {
        const y = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const toRgb = css => { y.fillStyle = css; y.fillRect(0, 0, 1, 1); return [...y.getImageData(0, 0, 1, 1).data]; };
        const by = [...v.items].sort((a, b) => (a.lab || [0])[0] - (b.lab || [0])[0]), at = f => by[Math.min(by.length - 1, Math.floor(f * by.length))];
        const pal = [v.cloth, lab(at(.15), 1.9), '#efe4cc', lab(at(.5), 1.9), v.cloth, lab(at(.85), 1.9), '#d9b877', '#efe4cc'].map(toRgb);
        const a = r() * 9, b = r() * 9, im = x.createImageData(W, H), d = im.data;
        for (let j = 0, p = 0; j < H; j++) for (let k = 0; k < W; k++, p += 4) {
          // stripes of colour laid across the bath, then drawn through with a comb: rows of small scallops
          const u = k + 9 * Math.sin(j / 58 + a) + 4 * Math.sin(j / 23 + b), w = j + 16 * Math.sin(k / 74 + b) + 6 * Math.sin((k + j) / 37 + a);
          const tooth = u / 27, ft = tooth - Math.floor(tooth), arch = Math.pow(Math.abs(2 * ft - 1), 1.7);
          const s = (w + 34 * arch) / 9.5 + .35 * Math.sin(u / 11 + w / 31), n = Math.floor(s), f = s - n;
          const q = pal[((n * 3) % 8 + 8) % 8], vein = f < .16 ? mix(.72, 1, Math.abs(f / .08 - 1)) : 1;
          for (let t = 0; t < 3; t++) d[p + t] = mix(q[t], 240, .22) * vein;
          d[p + 3] = 255;
        }
        x.putImageData(im, 0, 0);
      });
      marbles[i] = c;
      return c;
    }
    const linerMap = i => tex(canvas(720, 1000, (x, w, h) => {
      x.drawImage(marble(i), 0, 0, w, h);
      // the bookplate, as on the page it turns into
      const bw = 310, bh = 190, bx = (w - bw) / 2, by = (h - bh) / 2;
      x.fillStyle = PAPER; x.fillRect(bx, by, bw, bh); x.strokeStyle = '#a98f5e'; x.lineWidth = 2; x.strokeRect(bx + 11, by + 11, bw - 22, bh - 22);
      x.fillStyle = '#4a4436'; x.textAlign = 'center'; x.font = font(24, true); x.fillText('Photographs by', w / 2, h / 2 - 12); x.font = font(48); x.fillText('Valler', w / 2, h / 2 + 38);
    }));
    const leafMap = v => tex(canvas(720, 1000, (x, w, h) => {
      x.fillStyle = '#fbf7ee'; x.fillRect(0, 0, w, h);
      const g = x.createLinearGradient(0, 0, 110, 0); g.addColorStop(0, 'rgba(70,52,28,.3)'); g.addColorStop(1, 'rgba(70,52,28,0)'); x.fillStyle = g; x.fillRect(0, 0, 110, h);
      if (v.only === null) { if (dome) { const m = 50; x.drawImage(dome, m, (h - (w - 2 * m) * 5 / 6) / 2, w - 2 * m, (w - 2 * m) * 5 / 6); } return; }
      x.fillStyle = '#2c3e50'; x.font = font(54, true); x.fillText(v.opener.name, 99, 510); x.fillStyle = '#5a6878'; x.font = font(25); x.fillText(v.opener.line, 99, 563, w - 160);
    }));
    // page edges: aged cream, gilded along the top
    const edges = (w, h, along) => canvas(w, h, x => {
      x.fillStyle = '#e8d9b8'; x.fillRect(0, 0, w, h);
      for (let k = 0; k < (along ? h : w); k += 2) { x.fillStyle = `rgba(110,82,44,${.08 + Math.random() * .24})`; along ? x.fillRect(0, k, w, 1) : x.fillRect(k, 0, 1, h); }
    });
    const foreEdge = tex(edges(128, 512)), footEdge = tex(edges(512, 128, true));

    /* ── building a volume ── */
    const H0 = 1.389, t = .018, over = .022;                        // board height (width is 1), thickness, overhang
    const std = o => new T.MeshStandardMaterial({ envMapIntensity: .75, ...o });
    const covers = await Promise.all(V.map(v => (v.cover ? load(v.cover.thumb) : null)));
    const books = V.map((v, i) => {
      const g = new T.Group(), d = .13 + v.items.length * .0021;
      const side = std({ color: v.cloth, roughness: .85 });
      const liner = std({ map: linerMap(i), roughness: .9, color: '#dcd8d0', envMapIntensity: .65 });
      const front = new T.Mesh(new T.BoxGeometry(1, H0, t), [side, side, side, side, std(coverMaps(v, i, covers[i])), liner]);
      front.position.x = .5;
      const hinge = new T.Group(); hinge.position.set(-.5, 0, d / 2 - t / 2); hinge.add(front); g.add(hinge);
      const back = new T.Mesh(new T.BoxGeometry(1, H0, t), [side, side, side, side, liner, std(backMaps(v, i))]);
      back.position.z = -d / 2 + t / 2; g.add(back);
      // a rounded spine with four raised bands
      const curve = (r, h, m) => { const s = new T.Mesh(new T.CylinderGeometry(r, r, h, 28, 1, true, Math.PI, Math.PI), m); s.scale.x = .42; s.position.x = -.5; g.add(s); return s; };
      const sm = std({ ...spineMaps(v, i), side: T.DoubleSide });
      curve(d / 2, H0, sm);
      const bm = std({ color: v.cloth, roughness: .7 });
      for (const b of BANDS) curve(d / 2 + .012, .022, bm).position.y = H0 / 2 - b * H0;
      const gilt = std({ color: '#d2ab5c', metalness: .9, roughness: .42 }), fore = std({ map: foreEdge, roughness: .9 }), foot = std({ map: footEdge, roughness: .9 });
      const pw = 1 - over, pages = new T.Mesh(new T.BoxGeometry(pw, H0 - 2 * over, d - 2 * t), [fore, foot, gilt, foot, std({ map: leafMap(v), roughness: 1, color: '#dadde4', envMapIntensity: .68 }), foot]);
      pages.position.x = -over / 2; g.add(pages);
      const u = { i, d, hinge, open: 0, hover: 0, fall: new T.Vector3((Math.random() - .5) * 5, -(7 + Math.random() * 4), (Math.random() - .5) * 3),
        spinQ: new T.Quaternion().setFromEuler(new T.Euler(Math.random() * 2, Math.random() * 2, Math.random() * 2)) };
      g.userData = u;
      g.traverse(o => { if (o.isMesh) { o.userData.i = i; o.castShadow = o.receiveShadow = true; } });
      scene.add(g);
      return g;
    });

    // the shelf: a plain white board, there only in the shelf arrangement
    const board = new T.Mesh(new T.BoxGeometry(1, .07, 1.9), std({ color: '#d5dde6', roughness: .9, transparent: true }));
    board.receiveShadow = board.castShadow = true; scene.add(board);

    /* ── where everything goes ── */
    let W = 1, H = 1, PX = 1, small = false;
    function size() {
      const w = view.clientWidth, h = view.clientHeight;
      if (w === W && h === H) return;
      W = w; H = h; small = W < 821 || W <= H;
      R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
      PX = 2 * 10 * Math.tan(cam.fov * Math.PI / 360) / H;
    }
    const e = new T.Euler(), q = new T.Quaternion(), p = new T.Vector3(), tp = new T.Vector3(), tq = new T.Quaternion(), sp = new T.Vector3(), sq = new T.Quaternion();
    function wave(o) {
      const k = small ? .52 : 1, a = clamp(1 - Math.abs(o));
      tp.set((o * 1.2 + clamp(o, -1, 1) * .3 + .95 - .4 * a) * k + (small ? -.25 : 0), (-o * .56 - clamp(o, -1, 0) * .16 + .5 - .3 * a) * k + (small ? .85 : 0), -o * 1.45 + .75 * a);
      tq.setFromEuler(e.set(-.2 + .08 * a, -.72 + .28 * a, -.32 + .14 * a, 'YXZ'));
    }
    const shelfScale = () => (small ? .82 : 1.5);
    let x0 = [];                                                     // each volume's place along the shelf
    { let x = 0; books.forEach(b => { x0.push(x + b.userData.d / 2); x += b.userData.d + .012; }); x0 = x0.map(v => v - x / 2); }
    function shelf(i, o) {
      const k = shelfScale(), a = clamp(1 - Math.abs(o));
      sp.set((x0[i] + Math.sign(o) * clamp(Math.abs(o)) * .2) * k + (small ? 0 : .5), small ? .55 : .12, (a * .42 - .55) * k);
      sq.setFromEuler(e.set(0, Math.PI / 2 - .26 * a, 0));
    }
    const rect = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, w: r.width }; };

    // only one book is ever seen: the pages appear once the moving volume has truly landed on them,
    // and from then on it hides; scrolling back up hands over to it again
    let shown = -1, fade = 0, landed = false;
    function place(dt) {
      const st = scroller.scrollTop, p1 = mode === 'detail' ? smooth(clamp(st / (H * .88))) : 0;
      let p2 = 0;
      for (const g of books) {
        const u = g.userData, o = u.i - pos, mine = u.i === active;
        let kk = 7.5, openTo = 0, flatness = 0;
        u.hover += ((mode === 'browse' && u.i === hover ? 1 : 0) - u.hover) * (reduced ? 1 : Math.min(1, dt * 10));
        wave(o); shelf(u.i, o);
        const S = smooth(layout);
        tp.lerp(sp, S); tq.slerp(sq, S);
        let s = mix(small ? 1 : 1.5, shelfScale(), S) * (1 + u.hover * .035);
        tp.y += u.hover * .05 * (1 - S); tp.z += u.hover * .12 * S;
        if (detail > 0) {
          if (mine) {
            const b = rect(bookEl), slot = rect($('oxSlot'));
            // the right-hand page of the spread (on small screens, the only page)
            const page = small || innerWidth <= 820 ? b : { x: b.x + b.w / 4, y: b.y, h: b.h };
            p2 = smooth(clamp((40 - b.y - b.h / 2) / (H * .16)));                     // not before the pages have left the screen
            const hx = small ? W * mix(.5, .66, u.open) : W * mix(.62, .73, smooth(u.open)), hy = small ? H * .4 : H * .49, hh = H * (small ? .42 : .6);
            const x = mix(mix(hx, page.x, p1), slot.x, p2), y = mix(mix(hy, page.y, p1), slot.y, p2), h = mix(mix(hh, page.h, p1), slot.h, p2);
            const sc = h * PX / H0;
            p.set((x - W / 2) * PX, -(y - H / 2) * PX, -u.d / 2 * sc * p1 * (1 - p2));
            tp.lerp(p, detail); s = mix(s, sc, detail);
            const own = turn - Math.round(turn / (Math.PI * 2)) * Math.PI * 2;        // the visitor's turn, unwound as it lands
            if (p2 === 0) spin = 0;                                                    // …and a slow spin in its last place
            q.setFromEuler(e.set(.07 * (1 - p1) + .2 * p2, (own - .3) * (1 - p1) + (spin - .4) * p2, 0, 'YXZ'));
            tq.slerp(q, detail);
            openTo = Math.max(wantOpen ? 1 - p2 : 0, p1 * (1 - p2)); flatness = p1 * (1 - p2);
            kk = mix(7.5, 22, Math.max(p1, p2) * (detail > .9 ? 1 : 0));
          } else { tp.lerp(p.copy(tp).add(u.fall), detail); tq.slerp(u.spinQ, detail * .6); }
        }
        if (mine) {
          const there = p1 > .999 && p2 === 0 && detail > .985;
          if (mode !== 'detail' || p1 < .985) landed = false;
          else if (!landed && there) {
            landed = g.position.distanceTo(tp) < 3 * PX && Math.abs(g.scale.x / s - 1) < .006 && g.quaternion.angleTo(tq) < .012 && u.open > .994;
          }
        }
        const held = mine && landed && p2 === 0;                     // keep exactly under the pages while they scroll
        const f = reduced || held ? 1 : 1 - Math.exp(-dt * kk);
        g.position.lerp(tp, f); g.quaternion.slerp(tq, f); g.scale.setScalar(mix(g.scale.x, s, f));
        u.open += (openTo - u.open) * (reduced || held ? 1 : 1 - Math.exp(-dt * (flatness ? 14 : 5)));
        u.hinge.rotation.y = -mix(2.45, Math.PI, flatness) * (flatness ? u.open : smooth(u.open));
        g.visible = mine ? !(held && fade === 1 && innerWidth > 820) : detail < .985;
      }
      const k = shelfScale(), vis = smooth(clamp(layout * 1.6 - .6)) * (1 - detail);
      board.visible = vis > .01; board.material.opacity = vis;
      board.scale.set(small ? 2.3 : 4.4, 1, small ? .55 : 1);
      board.position.set(small ? 0 : .5, (small ? .55 : .12) - H0 / 2 * k - .036, small ? -.4 : -.5);

      // the bound volume lies open exactly where the pages are, then the pages take over
      fade = landed ? Math.min(1, fade + dt / .16) : 0;
      const c = fade;
      if (c !== shown) { shown = c; bookEl.style.opacity = c; bookEl.style.pointerEvents = landed ? '' : 'none'; }
      view.style.setProperty('--p', p1.toFixed(3)); view.classList.toggle('past', p1 > .3);
      $('oxRoom').style.setProperty('--floor', (1 - p1).toFixed(3));
    }

    /* ── the handwritten tag at the volume's corner ── */
    const tag = $('oxTag');
    function tagAt() {
      const g = books[mode === 'detail' ? active : Math.round(clamp(pos, 0, N - 1))], d = g.userData.d;
      let best = null;
      for (const x of [-.5, .5]) for (const z of [-1, 1]) {
        p.set(x, H0 / 2, z * d / 2).applyMatrix4(g.matrixWorld).project(cam);
        const c = { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H };
        if (!best || c.x - c.y * .4 > best.x - best.y * .4) best = c;
      }
      const hide = mode === 'detail' ? scroller.scrollTop > H * .1 || detail < .8 : Math.abs(pos - Math.round(pos)) > .3 || (drag && drag.m > 7) || detail > .3;
      tag.classList.toggle('off', !!hide);
      tag.style.transform = `translate(${clamp(best.x + 8, 8, W - tag.offsetWidth - 10)}px, ${Math.max(76, best.y - 16)}px)`;
    }

    const ray = new T.Raycaster(), ndc = new T.Vector2();
    function pick(x, y) {
      const r = cv.getBoundingClientRect();
      ray.setFromCamera(ndc.set((x - r.left) / W * 2 - 1, 1 - (y - r.top) / H * 2), cam);
      const hit = ray.intersectObjects(books, true)[0];
      return hit ? hit.object.userData.i : -1;
    }

    size();
    for (const g of books) { wave(g.userData.i - pos); g.position.copy(tp); g.position.y -= 5; g.quaternion.copy(tq); g.scale.setScalar(small ? 1 : 1.5); }
    return {
      pick, marble: i => marble(i).toDataURL('image/jpeg', .85), size,
      draw(dt) { size(); place(dt); scene.updateMatrixWorld(); tagAt(); R.render(scene, cam); },
    };
  }

  /* ── loop, only while the book is on screen ────────────────────────── */
  let then = 0;
  function tick(now) {
    if (!running) return;
    const dt = Math.min(.05, (now - then) / 1000); then = now;
    const ease = k => (reduced ? 1 : 1 - Math.exp(-dt * k));
    pos += (to - pos) * ease(6.5);
    const near = Math.round(clamp(pos, 0, N - 1));
    if (mode === 'browse' && near !== active && detail < .05) label(near);
    layout += (layoutTo - layout) * ease(4.2);
    detail += ((mode === 'detail' ? 1 : 0) - detail) * ease(4.5);
    if (detail < .002 && mode !== 'detail') detail = 0;
    if (!rot) { turnTo += turnVel * dt; turnVel *= Math.exp(-dt * 2.6); }
    turn += (turnTo - turn) * ease(5);
    spin += reduced ? 0 : dt * .6;
    G.draw(dt);
    requestAnimationFrame(tick);
  }
  const run = on => { if (on && !running && G) { running = true; then = performance.now(); requestAnimationFrame(tick); } else if (!on) running = false; };

  async function show(on) {
    if (!on) { run(false); stopPlay(); return; }
    if (!started) {
      if (starting) return;
      starting = true;
      label(START);
      try { G = await build3d(); } catch (err) {
        console.warn('[oxford book] showing the pages without 3D:', err);
        flat = true; view.classList.add('flat'); enter(0);
      }
      started = true;
      view.classList.add('ready');
    }
    run(kit.view === 'book');
  }
  addEventListener('photo:view', e => show(e.detail === 'book'));
  window.OxfordBook = { key, enter, leave, go, arrange, get mode() { return mode; } };
  show(kit.view === 'book');
})();
