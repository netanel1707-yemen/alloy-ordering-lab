/* Browser smoke test. Loaded only when the URL has ?selftest (normal visitors never run it).
   Visits every chapter, presses every button, moves every slider to its ends and middle,
   and checks: no JS / worker errors, the chapter rendered, canvases are not blank,
   the live simulation advances, and every research dataset is present.
   Result: window.__selftest = { done, pass, summary, chapters: [...], errors: [...] }
   and a small banner at the bottom of the page. */
(() => {
  const errors = [];
  const log = (where, msg) => errors.push({ where, msg: String(msg).slice(0, 300) });
  let where = 'load';
  window.addEventListener('error', e => log(where, (e.message || e) + (e.filename ? ` @${e.filename.split('/').pop()}:${e.lineno}` : '')));
  window.addEventListener('unhandledrejection', e => log(where, 'promise: ' + (e.reason && e.reason.message || e.reason)));
  const ce = console.error.bind(console);
  console.error = (...a) => { log(where, 'console.error: ' + a.join(' ')); ce(...a); };

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const REQUIRED = ['square', 'square_long', 'bcc', 'fcc_heat', 'fcc_cool', 'tri', 'wide', 'hi', 'entropy', 'landscape', 'snapshots'];

  function canvasBlank(c) {
    if (!c.width || !c.height || c.offsetParent === null) return null;          // hidden: not judged
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;                                                       // WebGL canvas: not judged here
    try {
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const step = Math.max(4, ((d.length / 4 / 4000) | 0) * 4);
      for (let i = 3; i < d.length; i += step) if (d[i] !== 0) return false;
      return true;
    } catch (e) { return null; }
  }

  async function run() {
    await wait(1200);
    const res = { done: false, pass: false, chapters: [], errors };
    window.__selftest = res;
    if (window.__lab) window.__lab.noPerfGuard = true;   // the test must not depend on how fast this machine draws
    const R = window.RESEARCH || {};
    const missing = REQUIRED.filter(k => !R[k]);
    if (missing.length) log('data', 'missing datasets: ' + missing.join(', '));

    for (const ch of CHAPTERS) {
      where = ch.id;
      const e0 = errors.length;
      location.hash = ch.id;
      await wait(900);
      const main = document.getElementById('main');
      const rec = { id: ch.id, title: ch.title, buttons: 0, sliders: 0, canvases: 0, blank: [], notes: [] };
      if (!main.querySelector('section.chapter h1, section.chapter h2')) log(ch.id, 'chapter did not render a heading');

      // live simulation advances?
      const lab = window.__lab;
      if (main.querySelector('.labslot') && lab && lab.el && lab.el.isConnected) {
        if (!lab.running) lab.run();
        const t0 = lab.st ? lab.st.t : 0; await wait(1200);
        const t1 = lab.st ? lab.st.t : 0;
        if (!(t1 > t0)) log(ch.id, `simulation did not advance (t ${t0} → ${t1})`);
        if (lab.st && !Number.isFinite(lab.st.psi)) log(ch.id, 'psi is not a number');
      }

      // press every button in the chapter (skip ones that leave the page)
      for (const b of [...main.querySelectorAll('button, summary')]) {
        if (!b.isConnected || b.disabled || b.offsetParent === null || b.closest('.usemode')) continue;   // the usage chooser switches skin / lecture mode: checked separately
        try { b.click(); rec.buttons++; } catch (e) { log(ch.id, 'click ' + b.textContent.trim().slice(0, 30) + ': ' + e.message); }
        await wait(120);
      }
      // strip / clickable canvases
      for (const c of [...main.querySelectorAll('canvas[data-tr], .strip canvas')]) { c.click(); await wait(80); }
      // move every slider: min, max, middle
      for (const s of [...main.querySelectorAll('input[type=range]')]) {
        if (!s.isConnected || s.offsetParent === null) continue;
        const lo = +s.min || 0, hi = +s.max || 100;
        for (const v of [lo, hi, (lo + hi) / 2]) {
          s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
          await wait(60);
        }
        rec.sliders++;
      }
      // selects: every option
      for (const s of [...main.querySelectorAll('select')]) {
        if (s.offsetParent === null) continue;
        const keep = s.value;
        for (const o of [...s.options]) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(250); }
        s.value = keep; s.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await wait(500);
      // canvases drawn?
      for (const c of main.querySelectorAll('canvas')) {
        const b = canvasBlank(c);
        if (b === null) continue;
        rec.canvases++;
        if (b) rec.blank.push(c.className || c.parentNode.className || 'canvas');
      }
      if (rec.blank.length) rec.notes.push('blank canvases: ' + rec.blank.join(', '));
      // text sanity: no "undefined" / "NaN" shown to the reader
      const txt = main.innerText;
      for (const bad of ['undefined', 'NaN', '[object Object]', 'null%'])
        if (txt.includes(bad)) log(ch.id, `page text shows "${bad}"`);
      rec.errors = errors.length - e0;
      res.chapters.push(rec);
    }
    // ---- interaction sequences: buttons pressed again after other changes (freeze → slow heat, pause → play, …)
    // after every action: the pressed state of the slow heat / cool buttons must match what the simulation really does
    async function sequences(chId, steps) {
      where = 'seq:' + chId;
      location.hash = chId; await wait(1500);
      const lab = window.__lab; if (!lab || !lab.el || !lab.el.isConnected) { log(where, 'no live lab'); return 0; }
      const q = s => lab.el.querySelector(s);
      let n = 0;
      for (const a of steps) {
        const before = lab.p.T;
        if (a === 'play') q('.bplay').click();
        else if (a.startsWith('T=')) { const s = q('.sT'); s.value = String(+a.slice(2) * 1000); s.dispatchEvent(new Event('input')); }
        else if (a.startsWith('L')) { const s = q('.selL'); s.selectedIndex = a === 'L-' ? 0 : s.options.length - 1; s.dispatchEvent(new Event('change')); }
        else if (a === 'lat') { const s = q('.selLat'); s.value = s.value === 'square' ? 'triangular' : 'square'; s.dispatchEvent(new Event('change')); }
        else if (a === 'scan') { lab.setTab('scan'); q('.bscanH').click(); }
        else { const b = q('.' + a); if (!b) { log(where, 'missing button ' + a); continue; } b.click(); }
        await wait(700);
        const T1 = lab.p.T; await wait(700); const T2 = lab.p.T, dir = lab.rampDir;
        const lo = 0.02 * lab.tc(), hi = lab.tMax(), st = lab.st || {}, tag = `${a} (T ${before.toFixed(2)}→${T2.toFixed(2)}; ${lab.p.lattice} L${lab.p.L} tc ${lab.tc().toFixed(2)} eng.ramp ${st.ramp} id ${st.id}/${lab.cmdId} scan ${!!lab.scanning} loop ${!!lab.looping} run ${lab.running})`;
        const heatOn = q('.bheat').classList.contains('on'), coolOn = q('.bcool').classList.contains('on');
        if (heatOn !== (dir > 0) || coolOn !== (dir < 0)) log(where, `${tag}: button state does not match the ramp`);
        if (!lab.scanning && lab.running) {
          if (dir > 0 && !(T2 > T1) && T2 < hi - 1e-3) log(where, `${tag}: slow heat is pressed but T does not rise`);
          if (dir < 0 && !(T2 < T1) && T2 > lo + 1e-3) log(where, `${tag}: slow cool is pressed but T does not fall`);
          if (dir === 0 && Math.abs(T2 - T1) > 1e-9 && T2 > lo + 1e-3 && T2 < hi - 1e-3) log(where, `${tag}: T changes while no ramp is pressed`);
        }
        if (a === 'bquench' && Math.abs(T2 - 0.4 * lab.tc()) > 1e-6) log(where, `${tag}: freeze did not set 0.4·Tc`);
        if ((a === 'bheat' || a === 'bcool') && dir === 0 && q('.rampnote').hidden && !lab.scanning)
          log(where, `${tag}: slow ramp did nothing and said nothing`);
        n++;
      }
      lab.pause();
      return n;
    }
    // fixed orders (the reported case first), then a seeded random walk over the controls
    const fixed = [
      'bquench', 'bheat', 'bquench', 'bcool', 'bheat',                   // freeze, then slow heat / cool
      'bcool', 'bcool', 'bcool', 'bcool', 'bheat',                       // cool to the bottom, cool again, heat
      'bheat', 'play', 'play', 'bcool', 'play', 'play',                  // pause during a ramp, play again
      'T=0.5', 'bheat', 'T=0.9', 'bcool', 'brand', 'bord',               // slider and new start during a ramp
      'bheat', 'L-', 'bcool', 'L+', 'bheat', 'lat', 'bcool', 'lat',      // size / lattice change during a ramp
      'bheat', 'scan', 'bheat', 'bquench', 'play', 'bheat'];             // scan during a ramp, ramp after a scan
    let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pool = ['bheat', 'bcool', 'bquench', 'play', 'brand', 'bord', 'T=0.3', 'T=0.8', 'bstep'];
    const walk = [...Array(30)].map(() => pool[(rnd() * pool.length) | 0]);
    const seqN = (await sequences('transition2d', fixed)) + (await sequences('transition2d', walk))
      + (await sequences('order', ['bquench', 'bheat', 'bcool', 'play', 'bheat', 'bquench', 'bcool', 'bcool', 'bheat']));
    res.sequences = seqN;
    // phase view: the local-phase map arrives, its size matches the lattice, and the ordered fraction is shown
    where = 'phase'; location.hash = 'threed'; await wait(2500);
    { const lab = window.__lab, q = s => lab.el.querySelector(s);
      lab.clickSeg('color', 'phase'); lab.clickSeg('hide', '2'); await wait(1200);
      if (!lab.phase || lab.phase.length !== lab.info.N) log(where, 'no local-phase map for the 3D lattice');
      if (!/^\d+%$/.test(q('.rof').textContent)) log(where, 'ordered fraction not shown: ' + q('.rof').textContent);
      lab.clickSeg('color', 'species');
      if (lab.r3.hide === 2) log(where, '"without solid solution" stayed on after leaving the phase view');
      lab.pause(); }
    // model controls: chain, phase separation, open system with a field, layers, and a plain scenario resets them
    where = 'model'; location.hash = 'tune'; await wait(1800);
    { const lab = window.__lab, go = async p => { lab.mount(document.querySelector('#main .labslot'), { reload: true, autorun: true, ...p }); await wait(1600); return lab.st || {}; };
      let st = await go({ lattice: 'chain', L: 256, xA: 0.5, Tr: 0.5 });
      if (!lab.r2.rows || lab.r2.rows.length < 2) log(where, 'chain: space-time picture not drawn');
      st = await go({ lattice: 'square', L: 32, xA: 0.5, J1: -1, Tr: 0.5, init: 'random' });
      if (!(st.psi >= 0 && st.psi <= 1)) log(where, 'separation: psi out of range ' + st.psi);
      if (!/הפרדה/.test(lab.q('.lpsi').textContent)) log(where, 'separation: order label not switched');
      if (Math.abs(st.x - 0.5) > 1e-9) log(where, 'closed system changed its composition: x=' + st.x);
      st = await go({ lattice: 'square', L: 32, xA: 0.5, J1: -1, dyn: 'flip', h: 1, Tr: 0.7 });
      if (!(st.x > 0.9)) log(where, 'open system with h=1 did not turn A-rich: x=' + st.x);
      st = await go({ lattice: 'layered', L: 8, xA: 0.5, J2: 0.1, Tr: 0.8 });
      if (!lab.info || lab.info.N !== 512 || Math.abs(lab.tc() - 2.7) > 0.01) log(where, 'layered lattice: wrong size or Tc scale');
      st = await go({ lattice: 'square', L: 32, xA: 0.5, Tr: 0.8 });
      if (lab.p.J1 !== 1 || lab.p.dyn !== 'exchange' || lab.p.h !== 0) log(where, 'plain scenario kept the old model settings');
      lab.pause(); }
    // layout stability: text that changes while the simulation runs must not change the window's height (it would push the page)
    where = 'stable';
    { const lab = window.__lab; lab.mount(document.querySelector('#main .labslot'), { reload: true, autorun: true, lattice: 'square', L: 24, xA: 0.5, Tr: 2.1, init: 'random' }); await wait(800);
      const h0 = lab.el.offsetHeight, hs = new Set([h0]);
      for (const f of [0.5, 1.0, 1.5]) { lab.setT(f * lab.tc(), true); await wait(500); hs.add(lab.el.offsetHeight); }
      lab.setT(2.1 * lab.tc(), true); lab.ramp(1); await wait(1500);
      if (lab.q('.rampnote').hidden) log(where, 'end-of-scale note did not appear');
      hs.add(lab.el.offsetHeight);
      if (hs.size > 1) log(where, 'simulation window changed height while running: ' + [...hs].join('/'));
      lab.ramp(0); lab.pause(); }
    // diffraction and zoom-out tabs: right peak on each lattice (also right after a lattice change), xi above Tc, blocks, hidden tabs
    where = 'scatter';
    { const lab = window.__lab, go = async (p, ms = 2200) => { lab.mount(document.querySelector('#main .labslot'), { reload: true, autorun: true, ...p }); await wait(ms); };
      const tabBtn = v => lab.el.querySelector(`.seg[data-k=tab] button[data-v="${v}"]`), qAt = () => lab.sRes && Scatter.qOf(lab.sGrid, ...lab.sRes.Q).map(v => +v.toFixed(2));
      await go({ lattice: 'square', L: 48, xA: 0.5, Tr: 1.3, init: 'random', tab: 'diff' }, 3000);
      if (lab.q('.ci1').hidden) log(where, 'diffraction image not shown');
      if (!lab.sRes || String(qAt()) !== '0.5,0.5') log(where, 'square: peak not at (1/2, 1/2): ' + qAt());
      else if (!(lab.sRes.xi > 0.5 && lab.sRes.xi < 10)) log(where, 'square at 1.3 Tc: xi out of range ' + lab.sRes.xi);
      const want = { bcc: ['0,1', '1,0'], fcc: ['0,1', '1,0', '1,1'], sc: ['0.5,0.5'] };       // |q| of the superlattice peaks in the plane
      for (const lat of ['bcc', 'fcc', 'sc']) {
        await go({ lattice: lat, L: 8, xA: lat === 'fcc' ? 0.25 : 0.5, Tr: 0.6, init: 'ordered', tab: 'diff' });
        const q = qAt(); if (!q || !want[lat].includes(q.map(v => Math.abs(v)).join(','))) log(where, `${lat}: superlattice peak at ${q}`);
        if (!lab.sRes || !lab.sRes.lro) log(where, `${lat}: ordered crystal not read as long-range order`);
        if (!tabBtn('rg').hidden) log(where, `${lat}: zoom-out tab offered off the square lattice`);
      }
      await go({ lattice: 'square', L: 48, xA: 0.5, Tr: 0.8, init: 'ordered', tab: 'rg' }, 2500);
      if (lab.tab !== 'rg' || !lab.rgB || lab.rgB.length !== 4) log(where, 'zoom-out: blocks missing ' + (lab.rgB && lab.rgB.length));
      else if (!(lab.rgB[3].m >= lab.rgB[0].m - 0.05)) log(where, 'zoom-out below Tc did not flow towards order');
      await go({ lattice: 'chain', L: 128, xA: 0.5, Tr: 0.8 }, 1200);
      if (lab.tab === 'diff' || lab.tab === 'rg' || !tabBtn('diff').hidden) log(where, 'chain: diffraction tab still offered');
      lab.clickSeg('tab', 'time'); lab.pause(); }
    where = 'end';
    if (window.__lab) window.__lab.pause();
    location.hash = CHAPTERS[0].id;
    res.pass = errors.length === 0 && res.chapters.every(c => !c.blank.length);
    res.build = (document.querySelector('meta[name=build]') || {}).content || '?';
    res.summary = `${res.pass ? 'PASS' : 'FAIL'} · build ${res.build} · ${res.chapters.length} chapters · ` +
      `${res.chapters.reduce((a, c) => a + c.buttons, 0)} buttons · ${res.chapters.reduce((a, c) => a + c.sliders, 0)} sliders · ` +
      `${res.chapters.reduce((a, c) => a + c.canvases, 0)} canvases · ${res.sequences || 0} sequence steps · ${errors.length} errors`;
    res.done = true;
    const bar = document.createElement('div');
    bar.style.cssText = `position:fixed;bottom:0;left:0;right:0;z-index:9999;padding:8px 14px;font:14px monospace;direction:ltr;color:#fff;background:${res.pass ? '#2e7d32' : '#c62828'}`;
    bar.textContent = 'selftest: ' + res.summary + (errors.length ? ' — first: [' + errors[0].where + '] ' + errors[0].msg : '');
    document.body.appendChild(bar);
  }
  if (document.readyState === 'complete') run(); else window.addEventListener('load', run);
})();
