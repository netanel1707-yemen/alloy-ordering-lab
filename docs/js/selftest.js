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
    where = 'end';
    if (window.__lab) window.__lab.pause();
    location.hash = CHAPTERS[0].id;
    res.pass = errors.length === 0 && res.chapters.every(c => !c.blank.length);
    res.build = (document.querySelector('meta[name=build]') || {}).content || '?';
    res.summary = `${res.pass ? 'PASS' : 'FAIL'} · build ${res.build} · ${res.chapters.length} chapters · ` +
      `${res.chapters.reduce((a, c) => a + c.buttons, 0)} buttons · ${res.chapters.reduce((a, c) => a + c.sliders, 0)} sliders · ` +
      `${res.chapters.reduce((a, c) => a + c.canvases, 0)} canvases · ${errors.length} errors`;
    res.done = true;
    const bar = document.createElement('div');
    bar.style.cssText = `position:fixed;bottom:0;left:0;right:0;z-index:9999;padding:8px 14px;font:14px monospace;direction:ltr;color:#fff;background:${res.pass ? '#2e7d32' : '#c62828'}`;
    bar.textContent = 'selftest: ' + res.summary + (errors.length ? ' — first: [' + errors[0].where + '] ' + errors[0].msg : '');
    document.body.appendChild(bar);
  }
  if (document.readyState === 'complete') run(); else window.addEventListener('load', run);
})();
