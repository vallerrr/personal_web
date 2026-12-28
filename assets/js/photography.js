/* Photography page: routing, the Oxford book's scrapbook pages, and the viewfinder.
   (The gallery is in gallery.js; the book's bindings and shelf are in oxford-book.js.)
   Data: window.PHOTO_MANIFEST (generated) + window.PHOTOGRAPHY (curation). */
(() => {
  'use strict';

  const M = window.PHOTO_MANIFEST || {};
  const D = window.PHOTOGRAPHY || {};
  const $ = (s, root = document) => root.querySelector(s);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = () => innerWidth <= 820;
  const wait = ms => new Promise(r => setTimeout(r, reduced ? 0 : ms));

  /* ── photo lookup ─────────────────────────────────────────────────── */
  const byKey = {};
  for (const [col, c] of Object.entries(M)) {
    for (const it of c.items) {
      it.col = col;
      it.key = `${col}/${it.src.split('/').pop()}`;
      byKey[it.key] = it;
    }
  }
  const excluded = new Set(D.exclude || []);
  const photo = key => {
    const it = byKey[key];
    if (!it) console.warn('[photography] not in manifest:', key);
    return it;
  };
  const collection = col => (M[col] ? M[col].items : []).filter(it => !excluded.has(it.key));
  const img = (it, sizes, extra = '') =>
    `<img src="${it.thumb}" srcset="${it.thumb} 700w, ${it.mid || it.src} 1400w, ${it.src} 2400w" sizes="${sizes}"
          width="${it.w}" height="${it.h}" alt="${extra}" loading="lazy" decoding="async">`;
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ── views & routing ──────────────────────────────────────────────── */
  const VIEWS = ['gallery', 'book', 'viewfinder', 'contact'];
  let view = null;
  function route() {
    const h = location.hash.slice(1);
    show(VIEWS.includes(h) ? h : 'gallery');
  }
  function show(v) {
    if (v === view) return;
    view = v;
    document.body.dataset.view = v;
    document.querySelectorAll('.views a').forEach(a => {
      if (a.dataset.go === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    dispatchEvent(new CustomEvent('photo:view', { detail: v }));
    if (v === 'viewfinder') VF.ensure();
  }
  addEventListener('hashchange', route);

  /* ── step closer (shared lightbox) ────────────────────────────────── */
  const Closer = (() => {
    const el = $('#closer'), im = $('#closerImg'), cap = $('#closerCap');
    let list = [], i = 0, capFn = () => '';
    const prev = Object.assign(document.createElement('button'), { className: 'closer-nav prev', innerHTML: '←' });
    const next = Object.assign(document.createElement('button'), { className: 'closer-nav next', innerHTML: '→' });
    prev.setAttribute('aria-label', 'Previous photograph');
    next.setAttribute('aria-label', 'Next photograph');
    el.append(prev, next);

    function paint(first) {
      const it = list[i];
      const set = () => {
        im.src = it.thumb;                  // instant…
        const full = new Image();           // …then the sharp one
        full.onload = () => { if (list[i] === it) im.src = it.src; };
        full.src = it.src;
        cap.textContent = capFn(it, i);
        im.classList.remove('swap');
      };
      if (first) set(); else { im.classList.add('swap'); setTimeout(set, 220); }
      prev.hidden = list.length < 2; next.hidden = list.length < 2;
    }
    function open(items, index = 0, caption = () => '') {
      list = items; i = index; capFn = caption;
      paint(true);
      el.classList.add('open'); el.setAttribute('aria-hidden', 'false');
    }
    function close() { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); }
    const step = d => { if (list.length > 1) { i = (i + d + list.length) % list.length; paint(false); } };
    prev.onclick = () => step(-1);
    next.onclick = () => step(1);
    $('#closerX').onclick = close;
    el.addEventListener('click', e => { if (e.target === el) close(); });
    $('#closerVf').onclick = () => {
      const it = list[i];
      close();
      VF.pending = it.key;
      location.hash = '#viewfinder';
      if (view === 'viewfinder') VF.ensure();
    };
    return { open, close, step, get isOpen() { return el.classList.contains('open'); } };
  })();

  /* 1. GALLERY: the sliding walls live in gallery.js. It reads window.PhotoKit (below)
     and registers itself as window.PhotoGallery. */

  /* ═════════════════════════ 2. THE OXFORD BOOK ═════════════════════════ */
  const Book = (() => {
    const B = D.book || { chapters: [] };
    const left = $('#pageLeft'), right = $('#pageRight'), pagesEl = $('.pages'), tabsEl = $('#bookTabs');
    const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
    // bookmark colours: the main site's blue and yellow, with a green and a warm tone between
    // where each chapter name sits in the contents drawing, in % of the drawing: top, height, left, width
    const CONTENTS_HIT = [[0, 17, 46, 28], [20, 18, 46, 31], [42, 14, 46, 23], [62, 16, 46, 54], [85, 15, 45, 48]];
    const TAB_TINT = { spring: '#9cc98a', summer: '#ffc857', rain: '#5b9bd5', winter: '#a7b6c6', indoors: '#ee9f72' };
    const GLYPH = {
      sun: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="7"/><path d="M20 4v6M20 30v6M4 20h6M30 20h6M8.7 8.7l4.2 4.2M27.1 27.1l4.2 4.2M8.7 31.3l4.2-4.2M27.1 12.9l4.2-4.2"/></svg>',
      rain: '<svg viewBox="0 0 40 40"><path d="M11 23a7 7 0 0 1 1.5-13.8A9 9 0 0 1 30 12a6 6 0 0 1-1 11.9H11z"/><path d="M14 28l-2 5M21 28l-2 5M28 28l-2 5"/></svg>',
      snow: '<svg viewBox="0 0 40 40"><path d="M20 4v32M6.1 12l27.8 16M6.1 28l27.8-16M16 6l4 4 4-4M16 34l4-4 4 4"/></svg>',
      window: '<svg viewBox="0 0 40 40"><path d="M10 36V16a10 10 0 0 1 20 0v20z"/><path d="M20 6v30M10 22h20"/></svg>',
    };
    let pages = [], built = false, s = 0, flipping = false, single = 0, whole = true, onTurn = () => {};
    B.chapters.forEach(ch => {
      ch.slots = ch.photos.map(p => photo(`graduation/${p}.jpg`));   // aligned with ch.photos (gaps for missing files)
      ch.items = ch.slots.filter(Boolean);
    });

    /* Who is in which photograph isn't recorded, so by default photos taken close together on the
       same camera (consecutive file numbers) count as one person. A chapter can say exactly, with
       people: [['IMG_3975', 'IMG_3977'], ['IMG_3981'], …] in photography-data.js. */
    function peopleOf(ch) {
      const at = new Map(ch.photos.map((name, k) => [name, k]));
      const kept = ch.photos.map((name, k) => (ch.slots[k] ? k : -1));
      if (ch.people) {
        return ch.people.map(g => g.map(n => at.get(n)).filter(k => k !== undefined && kept[k] >= 0)).filter(g => g.length);
      }
      const parse = name => { const m = /^(.*?)(\d+)(?:\s*\d*)$/.exec(name); return m ? [m[1], +m[2]] : [name, NaN]; };
      const order = ch.photos.map((name, k) => ({ k, key: parse(name) })).filter(x => kept[x.k] >= 0)
        .sort((a, b) => a.key[0].localeCompare(b.key[0]) || a.key[1] - b.key[1]);
      const groups = [];
      order.forEach((x, j) => {
        const prev = order[j - 1];
        const same = prev && prev.key[0] === x.key[0] && x.key[1] - prev.key[1] <= 12;
        if (same) groups[groups.length - 1].push(x.k); else groups.push([x.k]);
      });
      return groups;
    }

    // the pages of one volume: some of the chapters (`only` = their numbers), or the whole album (null)
    function build(only) {
      whole = only === null;
      pages = whole ? [{ type: 'endpaper' }, { type: 'title' }] : [{ type: 'endpaper' }];
      B.chapters.forEach((ch, ci) => {
        if (!whole && !only.includes(ci)) { ch.start = Infinity; return; }
        const nth = new Map(ch.slots.map((it, k) => [k, ch.items.indexOf(it)]));
        if (pages.length > 1 && pages.length % 2) pages.push({ type: 'blank' });   // chapters open on a left page
        ch.start = pages.length;
        pages.push({ type: 'opener', ch, ci });
        // one page per person: their photographs, the first portrait large and the rest as small
        // prints around it (two landscapes of one person stack instead; more than three continue
        // on the next page)
        peopleOf(ch).forEach(group => {
          const items = group.map(k => ({ it: ch.slots[k], k: nth.get(k) }));
          const land = items.every(x => x.it.orient === 'landscape');
          if (land && items.length === 2) { pages.push({ type: 'photo', ch, items, layout: 'pair' }); return; }
          const main = items.findIndex(x => x.it.orient !== 'landscape');
          if (main > 0) items.unshift(items.splice(main, 1)[0]);
          for (let i = 0; i < items.length; i += 3) {
            const part = items.slice(i, i + 3);
            pages.push({ type: 'photo', ch, items: part, layout: part.length === 1 ? 'one' : 'techo' });
          }
        });
      });
      if (pages.length % 2) pages.push({ type: 'blank' });
      // bookmarks down the side: one coloured dot per chapter, its name shown on hover
      tabsEl.hidden = !whole && only.length < 2;
      tabsEl.innerHTML = B.chapters.map((ch, ci) => ch.start === Infinity ? '' :
        `<button class="tab" role="tab" data-ci="${ci}" style="--tab:${TAB_TINT[ch.id] || '#e3dccd'}" aria-label="${esc(ch.tab)}">
          <i class="dot"></i><span class="lbl">${esc(ch.tab)}</span></button>`).join('');
      built = true;
    }

    /* ── the scrapbook: every photo page is a small collage — prints with deckled white edges and
       strips of washi tape, laid over torn scraps of paper, grid paper, a paper
       disc, now and then a pressed sprig. Seeded by page number, so a page is the same every visit. */
    const seeded = n => () => ((n = (n * 1664525 + 1013904223) >>> 0) / 4294967296);
    const PAPERS = ['#dcc6a6', '#b9c9d6', '#c9d2bf', '#efe5d3', '#cfdcea', '#e8d5b5', '#d9d2c4'];
    const TAPES = ['#9fb4c4', '#b7c4a8', '#d8bf94', '#a9c9e6', '#e4b8a4', '#ffd77f'];
    const pick = (r, a) => a[Math.floor(r() * a.length)];
    // an irregular outline for torn paper or a deckled print edge (`amp` = how ragged, in %)
    function torn(r, amp, n = 9) {
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push([100 * i / n, r() * amp]);
      for (let i = 1; i <= n; i++) pts.push([100 - r() * amp, 100 * i / n]);
      for (let i = n - 1; i >= 0; i--) pts.push([100 * i / n, 100 - r() * amp]);
      for (let i = n - 1; i >= 1; i--) pts.push([r() * amp, 100 * i / n]);
      return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(',')})`;
    }
    const SPRIG = `<svg viewBox="0 0 60 160"><path d="M30 158C29 120 31 80 26 40M28 110c-8-10-14-22-16-36M27 92c8-12 16-20 22-34M26 62c-6-8-8-18-8-28M27 50c6-8 10-18 12-30" stroke="#a39275" stroke-width="1.4" fill="none"/>${
      [[12,72],[10,66],[15,68],[48,56],[52,52],[45,52],[18,32],[14,28],[21,27],[39,18],[42,14],[35,15],[26,38],[23,34],[29,35]]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#f4efe4" stroke="#c9b99b" stroke-width=".8"/>`).join('')}</svg>`;
    function scraps(idx, light = false) {
      const r = seeded(idx * 977 + 13);
      let out = '';
      const n = light ? 2 : 3 + Math.floor(r() * 2);
      for (let j = 0; j < n; j++) {
        const w = 30 + r() * 40, h = 18 + r() * 34;
        out += `<i class="scrap" style="left:${(r() * (100 - w * .6) - 10).toFixed(1)}%;top:${(r() * (100 - h * .6) - 6).toFixed(1)}%;width:${w.toFixed(1)}%;height:${h.toFixed(1)}%;--p:${pick(r, PAPERS)};--rot:${(r() * 16 - 8).toFixed(1)}deg;clip-path:${torn(r, 4, 7)}"></i>`;
      }
      if (r() < 0.4) out += `<i class="gridpaper" style="left:${(r() * 60 + 10).toFixed(0)}%;top:${(r() * 70 + 15).toFixed(0)}%;--rot:${(r() * 20 - 10).toFixed(1)}deg;clip-path:${torn(r, 5, 5)}"></i>`;
      if (r() < 0.35) out += `<i class="disc" style="left:${(r() * 60 + 20).toFixed(0)}%;top:${(r() * 50 + 5).toFixed(0)}%;--p:${pick(r, PAPERS)}"></i>`;
      if (r() < 0.4) out += `<span class="sprig" style="${r() < .5 ? 'left:2%' : 'right:2%'};top:${(30 + r() * 30).toFixed(0)}%;--rot:${(r() * 40 - 20).toFixed(0)}deg">${SPRIG}</span>`;
      return `<div class="collage-bg" aria-hidden="true">${out}</div>`;
    }
    // the main photograph of a person's page, crisp, with crop marks at its corners (as in a techo)
    const mainPrint = (x, ci) => `<figure class="print main ${x.it.orient}">
        <span class="mount" data-ch="${ci}" data-k="${x.k}">${img(x.it, narrow() ? '80vw' : '34vw', 'Graduation photograph')}</span>
        <b class="crop tl"></b><b class="crop tr"></b><b class="crop bl"></b><b class="crop br"></b>
      </figure>`;
    function print(x, ci, idx, j, two, extra = '') {
      const r = seeded(idx * 131 + j * 17 + 5);
      const rot = (r() * 6 - 3).toFixed(1);
      const tape = [`<i class="washi" style="--c:${pick(r, TAPES)};left:${(30 + r() * 30).toFixed(0)}%;top:-3%;--rot:${(r() * 14 - 7).toFixed(1)}deg"></i>`];
      if (r() < 0.45) tape.push(`<i class="washi corner" style="--c:${pick(r, TAPES)};${r() < .5 ? 'left:-4%' : 'right:-4%'};bottom:3%;--rot:${r() < .5 ? -38 : 38}deg"></i>`);
      const shift = two ? (j ? 5 : -5) : 0;
      return `<figure class="print ${x.it.orient} ${extra}" style="--rot:${rot}deg;--shift:${shift}cqw">
        <span class="mount deckle" style="clip-path:${torn(r, 1.3, 14)}" data-ch="${ci}" data-k="${x.k}">${img(x.it, narrow() ? '80vw' : '30vw', 'Graduation photograph')}</span>
        ${tape.join('')}
      </figure>`;
    }

    function html(p, idx, side) {
      if (!p) return '';
      const folio = idx > 1 ? `<p class="folio">${idx - 1}</p>` : '';
      switch (p.type) {
        case 'endpaper':
          return `<div class="pg pg-endpaper"><p class="bookplate">Photographs by<b>Valler</b></p></div>`;
        case 'title':
          // the first page is a drawing (the Radcliffe Camera and the chapter names, handwritten);
          // each name has an invisible button over it that turns to that chapter
          return `<div class="pg pg-title pg-art">
            <figure class="contents-art">
              <img src="assets/images/photography/brand/book-contents.png" width="1200" height="1000"
                   alt="${esc(B.title)}: ${B.chapters.map(ch => esc(ch.tab)).join(', ')}" draggable="false">
              <div class="toc art-toc">${B.chapters.map((ch, ci) => {
                const [t, h, l, w] = CONTENTS_HIT[ci] || [0, 0, 0, 0];
                return `<button data-ci="${ci}" style="top:${t}%;height:${h}%;left:${l}%;width:${w}%">${esc(ch.tab)}</button>`;
              }).join('')}</div>
            </figure>
          </div>`;
        case 'blank':
          return `<div class="pg pg-blank"></div>`;
        case 'opener':
          return `<div class="pg pg-opener">
            ${GLYPH[p.ch.weather] || ''}
            ${scraps(idx, true)}
            <p class="kicker">${ROMAN[p.ci]} · ${esc(p.ch.tab)}</p>
            <h2>${esc(p.ch.name)}</h2>
            <p class="line">${esc(p.ch.line)}</p>
            <p class="count">${p.ch.items.length} photographs</p>
            ${folio}
          </div>`;
        case 'photo': {
          const ci = B.chapters.indexOf(p.ch), lay = p.layout || 'one';
          const prints = p.items.map((x, j) => lay === 'techo'
            ? (j === 0 ? mainPrint(x, ci) : print(x, ci, idx, j, false, `side side-${j}`))
            : print(x, ci, idx, j, lay === 'pair')).join('');
          return `<div class="pg pg-collage ${lay}">
            ${scraps(idx, lay === 'techo')}
            <p class="runhead">${esc(p.ch.tab)}</p>
            <div class="prints">${prints}</div>
            ${folio}
          </div>`;
        }
      }
      return '';
    }

    const spreads = () => pages.length / 2;
    // what is open now: the photographs on these pages, and whether this is the last of them
    const state = () => {
      const open = narrow() ? [pages[single]] : [pages[2 * s], pages[2 * s + 1]];
      return {
        items: open.flatMap(p => (p && p.items || []).map(x => x.it)),
        last: narrow() ? single === pages.length - 1 : s === spreads() - 1,
      };
    };
    function chapterAt(pageIdx) {
      let c = -1;
      B.chapters.forEach((ch, ci) => { if (pageIdx >= ch.start) c = ci; });
      return c;
    }
    function chrome(pageIdx, label) {
      const c = chapterAt(pageIdx);
      tabsEl.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', +t.dataset.ci === c));
      $('#bookFolio').textContent = label;
      onTurn(state());
    }
    function render() {
      if (narrow()) {
        right.innerHTML = html(pages[single], single, 'r');
        const pg = $('.pg', right); if (pg) pg.classList.add('fade-in');
        left.innerHTML = '';
        chrome(single, `${single + 1} / ${pages.length}`);
        $('#bookPrev').disabled = single === 0; $('#bookNext').disabled = single === pages.length - 1;
        return;
      }
      left.innerHTML = html(pages[2 * s], 2 * s, 'l');
      right.innerHTML = html(pages[2 * s + 1], 2 * s + 1, 'r');
      chrome(2 * s + 1, s === 0 ? (whole ? 'Oxford' : 'Title page') : `pages ${2 * s - 1} – ${2 * s}`);
      $('#bookPrev').disabled = s === 0; $('#bookNext').disabled = s === spreads() - 1;
    }

    function flipTo(t) {
      if (narrow()) {
        // single-page reading on small screens: t is a page index
        if (t < 0 || t >= pages.length || t === single) return;
        single = t; render(); return;
      }
      if (flipping || t === s || t < 0 || t >= spreads()) return;
      if (reduced) { s = t; render(); return; }
      flipping = true;
      const fwd = t > s;
      const leaf = document.createElement('div');
      leaf.className = `leaf ${fwd ? 'leaf-fwd' : 'leaf-back'}`;
      if (fwd) {
        leaf.innerHTML = `<div class="leaf-face front r">${html(pages[2 * s + 1], 2 * s + 1)}</div>
                          <div class="leaf-face back l">${html(pages[2 * t], 2 * t)}</div>`;
        right.innerHTML = html(pages[2 * t + 1], 2 * t + 1);
      } else {
        leaf.innerHTML = `<div class="leaf-face front l">${html(pages[2 * s], 2 * s)}</div>
                          <div class="leaf-face back r">${html(pages[2 * t + 1], 2 * t + 1)}</div>`;
        left.innerHTML = html(pages[2 * t], 2 * t);
      }
      pagesEl.appendChild(leaf);
      leaf.getBoundingClientRect();
      requestAnimationFrame(() => leaf.classList.add('turn'));
      const done = () => { if (!leaf.isConnected) return; s = t; render(); leaf.remove(); flipping = false; };
      leaf.addEventListener('transitionend', e => { if (e.target === leaf) done(); }, { once: false });
      setTimeout(() => { if (leaf.isConnected) done(); }, 1400);   // safety net
    }
    const step = d => narrow() ? flipTo(single + d) : flipTo(s + d);
    const toChapter = ci => {
      const p = B.chapters[ci].start;
      narrow() ? flipTo(p) : flipTo(Math.floor(p / 2));
    };

    // events
    tabsEl.addEventListener('click', e => { const t = e.target.closest('.tab'); if (t) toChapter(+t.dataset.ci); });
    $('#bookEl').addEventListener('click', e => {
      const toc = e.target.closest('.toc button');
      if (toc) { toChapter(+toc.dataset.ci); return; }
      const m = e.target.closest('.mount');
      if (m) {
        const ch = B.chapters[+m.dataset.ch];
        Closer.open(ch.items, +m.dataset.k, () => ch.tab);
        return;
      }
      if (e.target.closest('#pageRight')) step(1);
      else if (e.target.closest('#pageLeft')) step(-1);
    });
    $('#bookPrev').onclick = () => step(-1);
    $('#bookNext').onclick = () => step(1);
    swipe($('#bookEl'), step);
    let wasNarrow = narrow();
    addEventListener('resize', () => {
      if (!built || narrow() === wasNarrow) return;
      wasNarrow = narrow();
      if (wasNarrow) single = 2 * s + 1; else s = Math.floor(single / 2);
      render();
    });

    return {
      chapters: B.chapters, data: B, step,
      load(only) { build(only); s = 0; single = 1; flipping = false; pagesEl.querySelectorAll('.leaf').forEach(l => l.remove()); render(); },
      pages: () => pages.filter(p => p.type === 'photo').length,
      goTo(it) {
        const i = pages.findIndex(p => p.items && p.items.some(x => x.it === it));
        if (i >= 0) flipTo(narrow() ? i : Math.floor(i / 2));
      },
      set onTurn(fn) { onTurn = fn; },
    };
  })();

  /* ═════════════════════════ 3. VIEWFINDER ═════════════════════════ */
  const VF = (() => {
    const frame = $('#vfFrame'), layer = $('#vfImage'), im = $('#vfImg');
    const af = $('#vfAf'), blink = $('#vfBlink'), lcd = $('#vfLcd'), mapBox = $('#vfMapBox');
    // The random viewfinder: one endless roll drawn at random from every folder. About 4 frames in 5 come from the folders
    // other than graduation; within each pool nothing repeats until the pool is used up.
    // A photo kept in several folders counts once (the first folder below wins).
    const SOURCES = [
      { code: 'HL',  name: 'Highlights',   items: (D.highlights || []).map(h => photo(h.photo)).filter(Boolean) },
      { code: 'CPL', name: 'Couples',      items: collection('couple') },
      { code: 'DAY', name: 'A Normal Day', items: collection('a-normal-day') },
      { code: 'WAY', name: 'On the Way',   items: collection('on-the-way') },
      { code: 'OTH', name: 'Others',       items: collection('others') },
      { code: 'GRD', name: 'Graduation',   items: collection('graduation') },
    ].filter(s => s.items.length);
    const NOT_GRADUATION = 0.8;
    const pool = [], files = new Set();
    for (const src of SOURCES) {
      for (const it of src.items) {
        const f = it.src.split('/').pop();
        if (!files.has(f)) { files.add(f); pool.push({ it, code: src.code, name: src.name }); }
      }
    }
    const groups = { other: pool.filter(x => x.code !== 'GRD'), grad: pool.filter(x => x.code === 'GRD') };
    const decks = { other: [], grad: [] };
    const shuffle = a => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
    function draw(g) {
      if (!groups[g].length) g = g === 'grad' ? 'other' : 'grad';
      if (!decks[g].length) {
        decks[g] = shuffle(groups[g].slice());
        if (decks[g].length > 1 && decks[g][decks[g].length - 1] === frames[pos]) decks[g].unshift(decks[g].pop());
      }
      return decks[g].pop();
    }
    const frames = [];                                   // what has been shown, so ‹ can go back
    let pos = -1;
    const current = () => frames[pos];
    const nextFrame = () => {
      if (pos < frames.length - 1) { pos++; return; }
      frames.push(draw(Math.random() < NOT_GRADUATION ? 'other' : 'grad'));
      pos = frames.length - 1;
    };
    const STEPS = [1, 2.5, 5];
    let z = 1, tx = 0, ty = 0, W = 600, H = 400, started = false, token = 0;

    function size() {
      const it = current().it;
      const ar = it.w / it.h;
      const side = narrow() ? 0 : 200;                        // the controls beside it
      const availW = Math.min(innerWidth - side - 60, 1300);
      const availH = innerHeight - (narrow() ? 290 : 250);
      W = Math.round(Math.min(availW, availH * ar));
      H = Math.round(W / ar);
      frame.style.width = `${W}px`; frame.style.height = `${H}px`;
      frame.style.setProperty('--ar', ar);
      $('#vfMap').style.setProperty('--ar', ar);
    }
    function apply(smooth) {
      tx = Math.min(0, Math.max(W - W * z, tx));
      ty = Math.min(0, Math.max(H - H * z, ty));
      layer.classList.toggle('smooth', !!smooth);
      layer.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
      frame.classList.toggle('zoomed', z > 1.01);
      $('#vfMag').textContent = `×${z.toFixed(z < 10 ? 1 : 0).replace(/\.0$/, '')}`;
      Object.assign(mapBox.style, {
        left: `${(-tx / (W * z)) * 100}%`, top: `${(-ty / (H * z)) * 100}%`,
        width: `${100 / z}%`, height: `${100 / z}%`,
      });
    }
    function zoomAt(px, py, nz, smooth) {
      nz = Math.min(6, Math.max(1, nz));
      tx = px - (px - tx) * (nz / z);
      ty = py - (py - ty) * (nz / z);
      z = nz; apply(smooth);
    }
    function readout() {
      const fr = current(), c = fr.it.cam || {};
      const v = (x, fmt = x) => x ? `<span>${fmt}</span>` : '<span class="dim">--</span>';
      lcd.innerHTML = `<span class="roll">RND</span>
        ${v(c.shutter)}${v(c.f, `F${c.f}`)}${v(c.iso, `ISO ${c.iso}`)}${v(c.mm, `${c.mm}mm`)}
        <span class="sp"></span>
        <span>[${String(pos + 1).padStart(3, '0')}]</span>`;
    }
    async function load(shutter) {
      const mine = ++token;
      const it = current().it;
      if (shutter && !reduced) { blink.classList.add('on'); await wait(90); }
      z = 1; tx = 0; ty = 0; apply(false);
      size();
      layer.classList.add('focusing');
      af.classList.remove('locked', 'hidden');
      af.style.left = '50%'; af.style.top = '50%';
      im.src = it.thumb;
      readout();
      blink.classList.remove('on');
      const full = new Image();
      full.src = it.src;
      await Promise.race([full.decode().catch(() => {}), wait(1600)]);
      if (mine !== token) return;
      await wait(260);
      if (mine !== token) return;
      if (full.complete && full.naturalWidth) im.src = it.src;
      layer.classList.remove('focusing');
      af.classList.add('locked');
      await wait(900);
      if (mine === token) af.classList.add('hidden');
    }
    const advance = d => {
      if (d > 0) nextFrame();
      else if (pos > 0) pos--;
      else return;
      load(true);
    };

    // pointer: click = magnify step at point, drag = pan, wheel = zoom
    let down = null, moved = false;
    frame.addEventListener('pointerdown', e => {
      down = { x: e.clientX, y: e.clientY, tx, ty }; moved = false;
      frame.setPointerCapture(e.pointerId);
    });
    frame.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!moved && Math.hypot(dx, dy) > 4) { moved = true; frame.classList.add('dragging'); }
      if (moved && z > 1) { tx = down.tx + dx; ty = down.ty + dy; apply(false); }
    });
    frame.addEventListener('pointerup', e => {
      frame.classList.remove('dragging');
      const wasDown = down; down = null;
      if (!wasDown) return;
      if (moved) {
        if (z <= 1.01 && Math.abs(e.clientX - wasDown.x) > 50) advance(e.clientX < wasDown.x ? 1 : -1);
        return;
      }
      const b = frame.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
      const nextStep = STEPS.find(s => s > z + .01) || 1;
      af.classList.remove('hidden', 'locked');
      af.style.left = `${px}px`; af.style.top = `${py}px`;
      setTimeout(() => af.classList.add('locked'), 140);
      setTimeout(() => af.classList.add('hidden'), 1000);
      zoomAt(px, py, nextStep, true);
    });
    frame.addEventListener('wheel', e => {
      e.preventDefault();
      const b = frame.getBoundingClientRect();
      zoomAt(e.clientX - b.left, e.clientY - b.top, z * Math.exp(-e.deltaY * .0025), false);
    }, { passive: false });

    $('#vfZoomIn').onclick = () => zoomAt(W / 2, H / 2, z * 1.6, true);
    $('#vfZoomOut').onclick = () => zoomAt(W / 2, H / 2, z / 1.6, true);
    $('#vfShutter').onclick = () => advance(1);
    $('#vfPrev').onclick = () => advance(-1);
    addEventListener('resize', () => { if (started) { size(); z = 1; tx = ty = 0; apply(false); } });

    return {
      pending: null,
      ensure() {
        if (this.pending) {
          const key = this.pending; this.pending = null;
          const f = key.split('/').pop();
          const fr = pool.find(x => x.it.key === key) || pool.find(x => x.it.src.split('/').pop() === f);
          if (fr) { frames.splice(pos + 1); frames.push(fr); pos = frames.length - 1; } else nextFrame();
          started = true; load(true); return;
        }
        if (!started) { started = true; nextFrame(); load(false); }
      },
      key(e) {
        if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); advance(1); }
        if (e.key === 'ArrowLeft') advance(-1);
        if (e.key === '+' || e.key === '=') zoomAt(W / 2, H / 2, z * 1.6, true);
        if (e.key === '-') zoomAt(W / 2, H / 2, z / 1.6, true);
        if (e.key === '0') zoomAt(W / 2, H / 2, 1, true);
      },
    };
  })();

  /* ── shared input ─────────────────────────────────────────────────── */
  function swipe(el, fn) {
    let x0 = null, y0 = null;
    el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) fn(dx < 0 ? 1 : -1);
    }, { passive: true });
  }
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (Closer.isOpen) {
      if (e.key === 'Escape') Closer.close();
      if (e.key === 'ArrowRight') Closer.step(1);
      if (e.key === 'ArrowLeft') Closer.step(-1);
      return;
    }
    ({ gallery: window.PhotoGallery, book: window.OxfordBook, viewfinder: VF })[view]?.key?.(e);
  });

  /* ═════════════════════════ 4. CONTACT ═════════════════════════
     A static site can't send mail itself, so the form opens the visitor's own mail app with a
     message to you already written; the address is also shown, with a copy button. */
  (() => {
    const C = D.contact || {};
    if (!C.email) return;
    const mail = $('#contactMail'), form = $('#contactForm'), note = $('#contactNote');
    mail.textContent = C.email;
    mail.href = `mailto:${C.email}`;
    form.addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(form);
      const name = String(f.get('name') || '').trim(), from = String(f.get('email') || '').trim();
      const msg = String(f.get('message') || '').trim();
      const bad = [!name && 'name', !/^\S+@\S+\.\S+$/.test(from) && 'email', !msg && 'message'].filter(Boolean);
      form.querySelectorAll('[name]').forEach(x => x.closest('label').classList.toggle('missing', bad.includes(x.name)));
      if (bad.length) { note.textContent = 'Please add your ' + bad.join(', ') + '.'; return; }
      const subject = `${f.get('about')} — from ${name}`;
      const body = `${msg}\n\n— ${name}\n${from}`;
      location.href = `mailto:${C.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      note.textContent = 'Your mail app should open now. If nothing happens, write to the address below.';
    });
    $('#contactCopy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(C.email); $('#contactCopy').textContent = 'Copied'; }
      catch { $('#contactCopy').textContent = 'Select it above'; }
      setTimeout(() => { $('#contactCopy').textContent = 'Copy'; }, 2000);
    });
  })();

  window.PhotoKit = { Closer, Book, photo, collection, get view() { return view; } };
  route();
})();
