/* The gallery, read top to bottom: the introduction; below it the quiet room of highlights; then
 * one wall per theme, with its name and one large photograph. Scrolling (or ↑ ↓, a drag, a swipe,
 * the arrows, the bar at the bottom) moves from one to the next; the theme walls swing up and down
 * along an arch. Clicking a photograph opens the whole series on a white page; the Graduation wall
 * opens the Oxford book.
 *
 * Reads window.PhotoKit (photography.js) and window.PHOTOGRAPHY (photography-data.js).
 */
(() => {
  'use strict';
  const kit = window.PhotoKit;
  const D = window.PHOTOGRAPHY || {};
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const INTRO = D.entrance || {};
  const HIGHLIGHTS = (D.highlights || []).map(h => ({ ...h, it: kit.photo(h.photo) })).filter(h => h.it);
  const WALLS = ((D.gallery || {}).walls || []).map(w => ({ ...w, it: kit.photo(w.feature) })).filter(w => w.it);

  function seriesOf(w) {
    if (w.series === 'highlights') return HIGHLIGHTS.map(h => ({ it: h.it, cap: [h.title, h.place].filter(Boolean).join(' · ') }));
    if (w.collection) return kit.collection(w.collection).map(it => ({ it, cap: '' }));
    if (w.opens === 'book') {
      return ((D.book || {}).chapters || []).flatMap(ch => ch.photos.map(p => kit.photo(`graduation/${p}.jpg`)))
        .filter(Boolean).map(it => ({ it, cap: '' }));
    }
    return [];
  }

  /* ───────────────────────── the stops, top to bottom ─────────────────────────
     0      the introduction
     1      the quiet room: a dark antechamber looking into a white room of highlights
     2 …    one wall per theme. Moving between these swings them up or down along an arch. */
  const walls = $('walls'), track = $('wallsTrack');
  const QUIET = HIGHLIGHTS.length ? 1 : -1;
  const FIRST = QUIET === 1 ? 2 : 1;              // the stop of the first theme wall
  const COUNT = FIRST + WALLS.length;
  const ARC = 36;                                 // degrees between neighbouring walls on the arch
  let at = 0;                                     // which stop is in view

  // the two diagonal strips on the introduction wall: each list repeated to fill its length,
  // then doubled so the slow drift can loop without a seam
  const STRIPS = ['upper', 'lower'].map(name => ({
    name, items: ((INTRO.strips || {})[name] || []).map(kit.photo).filter(Boolean),
  })).filter(st => st.items.length);
  const stripHtml = st => {
    const reps = Math.max(1, Math.ceil(14 / st.items.length));
    const run = Array.from({ length: reps }, () => st.items).flat();
    const imgs = run.concat(run).map((it, j) =>
      `<img src="${it.wall || it.thumb}" width="${it.w}" height="${it.h}" alt="" loading="lazy" decoding="async"
            draggable="false" data-strip="${st.name}" data-j="${j % st.items.length}">`).join('');
    return `<div class="strip strip-${st.name}" aria-hidden="true"><div class="strip-run">${imgs}</div></div>`;
  };

  const introHtml = `
    <section class="wall wall-intro flat" aria-label="Introduction">
      ${STRIPS.map(stripHtml).join('')}
      <div class="wall-inner">
        <div class="intro">
          ${INTRO.subtitle ? `<p class="kicker">${esc(INTRO.subtitle)}</p>` : ''}
          <h1>${INTRO.signature
            ? `<img class="signature" src="${esc(INTRO.signature)}" alt="${esc(INTRO.title || '')}" draggable="false">`
            : esc(INTRO.title || '')}</h1>
          ${(INTRO.text || []).map(p => `<p class="text">${esc(p)}</p>`).join('')}
        </div>
      </div>
      ${QUIET === 1 ? `<button class="scroll-cue" data-go="1">Scroll down for a few favourites <i></i></button>` : ''}
      <div class="wall-floor"></div>
    </section>`;

  const quietHtml = () => `
    <section class="wall wall-quiet flat" aria-label="Highlights">
      <div class="room" id="quietRoom">
        <img class="q-scene" src="assets/images/photography/brand/room.jpg" alt="" aria-hidden="true" draggable="false">
        <div class="r-back">
          <figure class="q-photo" id="qPhoto" data-quiet="1">
            ${HIGHLIGHTS.map((h, j) => `<img src="${h.it.thumb}" data-big="${h.it.mid || h.it.src}" width="${h.it.w}" height="${h.it.h}" alt="${esc(h.title || 'Highlight')}"
              class="${j ? '' : 'on'}" loading="lazy" decoding="async" draggable="false">`).join('')}
          </figure>
        </div>
        <img class="r-figure" src="assets/images/photography/brand/figure.png" alt="" aria-hidden="true" draggable="false">
      </div>
      <img class="q-viewer" src="assets/images/photography/brand/viewer.png" alt="" aria-hidden="true" draggable="false">
      <div class="quiet-text">
        <p class="kicker">Highlights</p>
        <h2>A quiet room<em>for a few pictures</em></h2>
        <button class="step" id="qStep">Step inside</button>
      </div>
      <button class="q-out" id="qOut">← Step back</button>
      <button class="q-nav q-prev" id="qPrev" aria-label="Previous photograph"><i></i></button>
      <button class="q-nav q-next" id="qNext" aria-label="Next photograph"><i></i></button>
    </section>`;

  const wallHtml = (w, i) => {
    const it = w.it, n = seriesOf(w).length;
    const cta = w.opens === 'book' ? 'Open the Oxford book →' : 'See all →';
    return `
    <section class="wall wall-theme arc" aria-label="${esc(w.title)}">
      <div class="wall-inner">
        <div class="wall-label">
          <p class="no">${esc(w.no || String(i + 1).padStart(2, '0'))}</p>
          <h2>${esc(w.title)}</h2>
          <button class="see" data-open="${i}">${cta}</button>
        </div>
        <figure class="wall-photo ${it.orient}" data-open="${i}">
          <img src="${it.thumb}" srcset="${it.thumb} 700w, ${it.mid || it.src} 1400w, ${it.src} 2400w" sizes="(max-width: 820px) 84vw, 52vw"
               width="${it.w}" height="${it.h}" alt="${esc(w.title)}" loading="lazy" decoding="async" draggable="false">
        </figure>
      </div>
      <div class="wall-floor"></div>
    </section>`;
  };
  track.innerHTML = introHtml + (QUIET === 1 ? quietHtml() : '') + WALLS.map(wallHtml).join('');
  const panels = [...track.children];

  // where each stop sits when `pos` is in view (pos may be fractional while dragging):
  // the introduction and the quiet room slide straight up and down; the theme walls swing on an arch
  // around a point far to the left, so the next wall rises from below along a curve.
  function place(pos = at, animate = true) {
    walls.classList.toggle('still', !animate);
    panels.forEach((p, k) => {
      const o = k - pos;
      const arc = p.classList.contains('arc');
      p.style.transform = arc ? `rotate(${o * ARC}deg)` : `translateY(${o * 100}%)`;
      p.style.visibility = Math.abs(o) > 1.6 ? 'hidden' : '';
      p.style.zIndex = String(10 - Math.round(Math.abs(o)));
    });
    if (!animate) { track.offsetWidth; }
    const k = Math.round(pos);
    bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', +b.dataset.k === k));
    $('gHint').hidden = k < FIRST;
    document.body.classList.toggle('g-at-intro', k === 0);
    document.body.classList.toggle('g-dark', k === QUIET);
    $('gPrev').disabled = k <= 0;
    $('gNext').disabled = k >= COUNT - 1;
  }
  function go(k, animate = true) {
    k = Math.max(0, Math.min(COUNT - 1, k));
    if (k !== at) { hideHint(); if (at === QUIET) stepOut(); }
    at = k;
    place(at, animate);
    if (!animate) requestAnimationFrame(() => walls.classList.remove('still'));
    quietClock();
  }
  const goWall = i => go(FIRST + i);              // by theme index

  /* the bar at the bottom */
  const bar = $('gRooms');
  bar.innerHTML = `<button data-k="0">Introduction</button>` +
    (QUIET === 1 ? `<button data-k="1">Highlights</button>` : '') +
    WALLS.map((w, i) => `<button data-k="${FIRST + i}">${esc(w.title)}</button>`).join('');
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(+b.dataset.k); });
  $('gPrev').addEventListener('click', () => go(at - 1));
  $('gNext').addEventListener('click', () => go(at + 1));
  function hideHint() { $('gHint').classList.add('gone'); }

  /* ───────────────────────── the quiet room ───────────────────────── */
  let qi = 0, qTimer = 0, inside = false;
  const quiet = track.querySelector('.wall-quiet');
  function showHighlight(j) {
    if (!quiet) return;
    qi = (j + HIGHLIGHTS.length) % HIGHLIGHTS.length;
    quiet.querySelectorAll('.q-photo img').forEach((im, n) => im.classList.toggle('on', n === qi));
    const h = HIGHLIGHTS[qi];
    $('qPhoto').style.aspectRatio = `${h.it.w} / ${h.it.h}`;   // the frame takes the photograph's own shape
    $('qPhoto').style.setProperty('--ar', (h.it.w / h.it.h).toFixed(4));
  }
  function quietClock() {                         // the photograph changes on its own while you look
    clearInterval(qTimer);
    if (at === QUIET && !inside) qTimer = setInterval(() => showHighlight(qi + 1), (D.entrance?.every || 6) * 1000);
  }
  function stepIn() {
    if (!quiet) return;
    // the photographs are small copies until you step in; then each gets its 1400px copy
    quiet.querySelectorAll('.q-photo img[data-big]').forEach(im => { im.src = im.dataset.big; im.removeAttribute('data-big'); });
    inside = true; quiet.classList.add('inside'); document.body.classList.add('g-inside'); quietClock();
  }
  function stepOut() {
    if (!quiet) return;
    inside = false; quiet.classList.remove('inside'); document.body.classList.remove('g-inside'); quietClock();
  }
  if (quiet) {
    showHighlight(0);
    $('qStep').addEventListener('click', stepIn);
    $('qOut').addEventListener('click', stepOut);
    $('qPrev').addEventListener('click', () => showHighlight(qi - 1));
    $('qNext').addEventListener('click', () => showHighlight(qi + 1));
  }

  /* drag or swipe up and down; a click (no drag) opens */
  let drag = null;
  walls.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
  });
  walls.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) && !inside) {
      drag.moved = true; walls.classList.add('dragging');
      try { walls.setPointerCapture(drag.id); } catch { /* fine */ }
    }
    if (drag.moved) {
      let pos = at - dy / innerHeight;
      if (pos < 0 || pos > COUNT - 1) pos = at - dy / innerHeight * 0.3;      // resist past the ends
      place(pos, false);
    }
  });
  const endDrag = e => {
    const d = drag; drag = null;
    walls.classList.remove('dragging');
    if (!d) return;
    if (d.moved) {
      const dy = e.clientY - d.y;
      walls.classList.remove('still');
      go(Math.abs(dy) > Math.min(120, innerHeight * 0.12) ? at + (dy < 0 ? 1 : -1) : at);
      return;
    }
    const t = e.target.closest('[data-open], [data-go], [data-strip], [data-quiet]');
    if (!t) return;
    if (t.dataset.strip) {
      const st = STRIPS.find(x => x.name === t.dataset.strip);
      kit.Closer.open(st.items, +t.dataset.j);
    } else if (t.dataset.quiet) {
      if (!inside) stepIn();
      else kit.Closer.open(HIGHLIGHTS.map(h => h.it), qi, (it, k) => [HIGHLIGHTS[k].title, HIGHLIGHTS[k].place].filter(Boolean).join(' · '));
    } else if (t.dataset.go) go(+t.dataset.go);
    else openTheme(+t.dataset.open);
  };
  walls.addEventListener('pointerup', endDrag);
  // the walls ignore presses that start on a button (so they aren't taken for a drag); "See all" is
  // a button, so it opens its series on an ordinary click
  walls.addEventListener('click', e => { const b = e.target.closest('button.see'); if (b) openTheme(+b.dataset.open); });
  walls.addEventListener('pointercancel', () => { drag = null; walls.classList.remove('dragging'); go(at); });

  let wheelAcc = 0, wheelLock = 0;
  walls.addEventListener('wheel', e => {
    e.preventDefault();
    const now = performance.now();
    if (now < wheelLock) return;
    if (inside) {                                  // inside the quiet room the wheel turns the photographs
      wheelAcc += e.deltaY + e.deltaX;
      if (Math.abs(wheelAcc) > 60) { showHighlight(qi + Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = now + 700; }
      return;
    }
    wheelAcc += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(wheelAcc) > 60) { go(at + Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = now + 1000; }
  }, { passive: false });

  function openTheme(i) {
    const w = WALLS[i];
    if (!w) return;
    if (w.opens === 'book') location.hash = '#book';
    else openSeries(i);
  }

  /* ───────────────────────── the series page ───────────────────────── */
  const series = $('series'), field = $('seriesField'), themes = $('seriesThemes');
  let open = null, mode = 'loose';
  // the loose layout, row by row: [first column, columns wide, drop from the row's top in vw]
  const ROWS = [
    [[3, 2, 0], [5, 2, 3], [9, 3, 7]],
    [[1, 3, 5], [6, 2, 0], [10, 2, 12]],
    [[2, 2, 0], [7, 2, 9], [9, 2, 9]],
    [[4, 4, 2], [10, 3, 14]],
    [[1, 2, 10], [5, 3, 0], [10, 2, 4]],
  ];
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target); }
  }), { root: series, rootMargin: '0px 0px -5% 0px' });

  // grid view: split a series into colour families (k-means on each photo's average Lab colour),
  // lightest family first; every family starts a new row, so a row never mixes two.
  function families(list) {
    const pt = x => { const [L, a, b] = x.it.lab || [50, 0, 0]; return [L * 0.6, a * 1.6, b * 1.6]; };
    const P = list.map(pt), n = P.length;
    const k = Math.max(1, Math.min(8, Math.round(n / 5.5)));
    const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    let C = [P.reduce((best, p) => (p[0] > best[0] ? p : best), P[0])];
    while (C.length < k) C.push(P.reduce((far, p) => (Math.min(...C.map(c => d2(p, c))) > Math.min(...C.map(c => d2(far, c))) ? p : far), P[0]));
    let of = [];
    for (let pass = 0; pass < 24; pass++) {
      of = P.map(p => C.reduce((bi, c, ci) => (d2(p, c) < d2(p, C[bi]) ? ci : bi), 0));
      C = C.map((c, ci) => {
        const m = P.filter((_, j) => of[j] === ci);
        return m.length ? [0, 1, 2].map(t => m.reduce((s2, p) => s2 + p[t], 0) / m.length) : c;
      });
    }
    return C.map((c, ci) => ({ L: c[0], items: list.filter((_, j) => of[j] === ci) }))
      .filter(g => g.items.length).sort((x, y) => y.L - x.L).map(g => g.items);
  }

  function figure(w, x, k, style, cls = '') {
    const { it, cap } = x;
    return `<figure class="${cls}" style="${style}" data-k="${k}">
      <img src="${it.thumb}" srcset="${it.thumb} 700w, ${it.mid || it.src} 1400w, ${it.src} 2400w" sizes="(max-width: 820px) 45vw, 26vw"
           width="${it.w}" height="${it.h}" alt="${esc(w.title)}, photograph ${k + 1}" loading="lazy" decoding="async">
      <figcaption>${String(k + 1).padStart(2, '0')}${cap ? ` · ${esc(cap)}` : ''}</figcaption>
    </figure>`;
  }
  function render() {
    const w = WALLS[open.i], list = open.list;
    let html = '';
    if (mode === 'grid') {
      const fam = families(list);
      open.shown = fam.flat();
      let k = 0;
      // rows of equal height: each photo's width follows its shape, so wide and tall ones stand
      // the same height; each colour family starts a new row
      for (const g of fam) {
        html += '<i class="row-break"></i>';
        g.forEach(x => { html += figure(w, x, k++, `--r:${(x.it.w / x.it.h).toFixed(3)}`); });
      }
    } else {
      open.shown = list;
      let k = 0, r = 0;
      while (k < list.length) {
        html += '<div class="sc-row">';
        for (const [c, sp, y] of ROWS[r % ROWS.length]) {
          if (k >= list.length) break;
          const span = list[k].it.orient === 'landscape' ? Math.min(sp + 1, 13 - c) : sp;
          html += figure(w, list[k], k, `grid-column:${c} / span ${span};margin-top:${y}vw`);
          k++;
        }
        html += '</div>';
        r++;
      }
    }
    field.innerHTML = html;
    field.className = `series-field ${mode}`;
    field.querySelectorAll('figure').forEach(f => seen.observe(f));
  }
  function openSeries(i) {
    const w = WALLS[i], list = seriesOf(w);
    open = { i, list, shown: list };
    go(FIRST + i, false);                          // the wall behind the page follows
    $('seriesNo').textContent = `Wall ${w.no}`;
    $('seriesTitle').textContent = w.title;
    $('seriesNote').textContent = `${list.length} photographs`;
    themes.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', +b.dataset.i === i));
    render();
    series.scrollTop = 0;
    series.classList.add('open'); series.setAttribute('aria-hidden', 'false');
    document.body.classList.add('series-open');
  }
  function closeSeries() {
    open = null;
    series.classList.remove('open'); series.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('series-open');
  }
  field.addEventListener('click', e => {
    const f = e.target.closest('figure');
    if (!f || !open) return;
    const w = WALLS[open.i], list = open.shown;
    kit.Closer.open(list.map(x => x.it), +f.dataset.k, (it, k) =>
      [w.title, String(k + 1).padStart(2, '0'), list[k].cap].filter(Boolean).join(' · '));
  });
  $('seriesBack').addEventListener('click', closeSeries);
  // once the photographs reach it, the button is only its arrow
  series.addEventListener('scroll', () => series.classList.toggle('scrolled', series.scrollTop > 40), { passive: true });
  series.querySelector('.series-mode').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    mode = b.dataset.mode;
    series.querySelectorAll('.series-mode button').forEach(x => x.setAttribute('aria-pressed', x === b));
    if (open) { render(); series.scrollTop = 0; }
  });
  // the guide bar on a series page: switch straight to another theme
  themes.innerHTML = WALLS.map((w, i) =>
    `<button data-i="${i}"><span class="n">${esc(w.no || i + 1)}</span><span class="t">${esc(w.title)}</span></button>`).join('');
  themes.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const i = +b.dataset.i;
    if (WALLS[i].opens === 'book') { closeSeries(); go(FIRST + i, false); location.hash = '#book'; }
    else openSeries(i);
  });

  /* ───────────────────────── keys (photography.js passes them on) ───────────────────────── */
  function key(e) {
    if (open) { if (e.key === 'Escape') closeSeries(); return; }
    if (inside) {                                  // inside the quiet room: ← → turn, Esc steps back
      if (e.key === 'ArrowRight') showHighlight(qi + 1);
      else if (e.key === 'ArrowLeft') showHighlight(qi - 1);
      else if (e.key === 'Escape' || e.key === 'ArrowUp') stepOut();
      return;
    }
    const down = ['ArrowDown', 'PageDown', 'ArrowRight', ' '], up = ['ArrowUp', 'PageUp', 'ArrowLeft'];
    if (down.includes(e.key)) { e.preventDefault(); go(at + 1); }
    else if (up.includes(e.key)) { e.preventDefault(); go(at - 1); }
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(COUNT - 1);
    else if (e.key === 'Enter') {
      if (at === 0) go(FIRST); else if (at === QUIET) stepIn(); else openTheme(at - FIRST);
    }
  }

  addEventListener('resize', () => place(at, false));
  place(at, false);
  requestAnimationFrame(() => walls.classList.remove('still'));

  window.PhotoGallery = {
    key, go, goWall, openSeries, closeSeries,
    stepIn, stepOut,
    state: () => ({ at, inside, series: open?.i ?? null }),
  };
})();
