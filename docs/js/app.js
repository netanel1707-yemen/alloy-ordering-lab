/* Router: builds the table of contents, renders a chapter, mounts the shared live lab. */
(() => {
  const toc = document.getElementById('toc'), main = document.getElementById('main');
  const lab = new Lab(); window.__lab = lab;   // exposed for debugging from the console
  let current = null;

  let lastGroup = null;
  CHAPTERS.forEach((c, i) => {
    if (c.group !== lastGroup) { toc.insertAdjacentHTML('beforeend', `<div class="group">${c.group}</div>`); lastGroup = c.group; }
    toc.insertAdjacentHTML('beforeend', `<a href="#${c.id}" data-id="${c.id}" class="${c.star ? 'star' : ''}"><span class="n">${i}</span>${c.title}</a>`);
  });

  function show(id) {
    const i = Math.max(0, CHAPTERS.findIndex(c => c.id === id)), ch = CHAPTERS[i];
    if (current && current.leave) current.leave(lab);
    current = ch; lab.unlistenAll();
    toc.querySelectorAll('a').forEach(a => a.classList.toggle('active', a.dataset.id === ch.id));
    const prev = CHAPTERS[i - 1], next = CHAPTERS[i + 1];
    main.innerHTML = `<section class="chapter">${ch.html()}
      <div class="chapnav">
        ${next ? `<a class="btn primary" href="#${next.id}">הבא: ${next.title}</a>` : '<span></span>'}
        ${prev ? `<a class="btn" href="#${prev.id}">הקודם: ${prev.title}</a>` : '<span></span>'}
      </div>
      <footer>Alloy Ordering Lab · מודל איזינג + מונטה קרלו · כל המספרים בכלי מוסברים בפרק "מתחת למכסה".</footer></section>`;
    const h1 = main.querySelector('h1');
    if (h1 && ch.tq) h1.insertAdjacentHTML('afterend', `<p class="tq"><span>השאלה על המעבר</span>${ch.tq}</p>`);
    const slot = main.querySelector('.labslot');
    queueMicrotask(() => a11y(main));
    if (slot && ch.preset) lab.mount(slot, { color: 'species', ...ch.preset });   // each chapter starts in its own colouring
    else if (!slot) { lab.pause(); if (lab.el.parentNode) lab.el.remove(); }
    main.querySelectorAll('.showme').forEach(b => b.onclick = () => {
      const pr = JSON.parse(b.dataset.preset);
      lab.mount(main.querySelector('.labslot'), { reload: true, ...pr });
      if (pr.ramp) setTimeout(() => lab.ramp(pr.ramp), 400);      // e.g. "cool slowly from above Tc
      lab.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    });
    // "guess first" questions: the answer and the run button appear only after a choice
    main.querySelectorAll('.predict').forEach(q => q.querySelectorAll('.popt').forEach(o => o.onclick = () => {
      if (q.classList.contains('done')) return;
      q.classList.add('done'); o.classList.add('picked');
      q.querySelectorAll('.popt').forEach(x => { x.disabled = true; if (x.dataset.ok) x.classList.add('right'); });
      const ans = q.querySelector('.pans'); ans.hidden = false;
      ans.querySelector('.pverdict').textContent = o.dataset.ok ? 'נכון.' : 'לא בדיוק.';
    }));
    // "how to use this tool": self-study (forge / classic) or teaching in class (lecture mode)
    main.querySelectorAll('.usemode [data-use]').forEach(b => {
      const u = b.dataset.use, lec = document.body.classList.contains('present');
      b.classList.toggle('on', lec ? u === 'lecture' : u === document.documentElement.dataset.skin);
      b.onclick = () => {
        if (u === 'lecture') return setLecture(true);
        setLecture(false);
        if (document.documentElement.dataset.skin !== u) document.getElementById('skin').click();
      };
    });
    ch.setup && ch.setup(main, lab);
    window.dispatchEvent(new CustomEvent('chapter', { detail: { id: ch.id, index: i, root: main } }));   // skins (forge.js) decorate the chapter
    window.scrollTo({ top: 0 });
  }

  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  document.getElementById('theme').onclick = () => {
    const d = document.documentElement, dark = d.dataset.theme !== 'dark';
    d.dataset.theme = dark ? 'dark' : ''; localStorage.setItem('theme', dark ? 'dark' : '');
    show(current.id);
  };
  // ---- lecture mode: big type + "stations" that set up the simulation for each point of the story
  const STATIONS = [
    { ch: 'intro', t: 'קר: סדר כמעט מושלם', ask: 'מה מנצח בקור, אנרגיה או אנטרופיה? ומה יקרה אם נחמם מעט?', p: { band: true, lattice: 'square', L: 48, xA: 0.5, Tr: 0.5, init: 'ordered', color: 'species', tab: 'time', autorun: true } },
    { ch: 'intro', t: 'ממש ליד T<sub>c</sub>: איים מסודרים בכל הגדלים', ask: 'למה האיים כאן בכל הגדלים, ולא בגודל אחד אופייני?', p: { band: true, lattice: 'square', L: 96, xA: 0.5, Tr: 1.0, init: 'ordered', color: 'domain', tab: 'time', autorun: true } },
    { ch: 'intro', t: 'מעל המעבר: אין סדר ארוך-טווח', ask: 'ψ ≈ 0. האם נשאר סדר כלשהו בין שכנים? (רמז: α₁)', p: { band: true, lattice: 'square', L: 48, xA: 0.5, Tr: 1.5, init: 'ordered', color: 'species', tab: 'time', autorun: true } },
    { ch: 'order', t: 'Cu₃Au בחימום: הסדר קורס בבת אחת', ask: 'איך זה שונה מהפליז? מה אומרת הקפיצה באנרגיה?', p: { lattice: 'fcc', L: 12, xA: 0.25, Tr: 0.9, init: 'ordered', color: 'phase', tab: 'time', autorun: true, ramp: 1 } },
    { ch: 'order', t: 'Cu₃Au בקירור: הסדר חוזר רק מתחת ל-T<sub>c</sub> (היסטרזיס)', ask: 'למה הסדר לא חוזר באותה טמפרטורה שבה נעלם?', p: { lattice: 'fcc', L: 12, xA: 0.25, Tr: 1.12, init: 'random', color: 'phase', tab: 'time', autorun: true, ramp: -1 } },
    { ch: 'fluct', t: 'פליז β ב-T<sub>c</sub>: תנודות ענק, פסגה אחת', ask: 'פסגה אחת בהיסטוגרמת האנרגיה. מה היה רואים במעבר חד?', p: { lattice: 'bcc', L: 10, xA: 0.5, Tr: 1.0, init: 'ordered', tab: 'hist', autorun: true } },
    { ch: 'summary', t: 'סיכום: מה למדנו על המעבר', ask: 'מה קובע אם מעבר יהיה רציף או חד?' },
  ];
  let station = -1;
  const bar = document.createElement('div');
  bar.className = 'stations'; bar.hidden = true; bar.setAttribute('role', 'navigation'); bar.setAttribute('aria-label', 'תחנות ההרצאה');
  bar.innerHTML = '<button class="btn small sprev" aria-label="התחנה הקודמת">הקודמת</button><span class="stxtwrap"><span class="stxt" aria-live="polite"></span><span class="sask"></span></span><button class="btn small primary snext" aria-label="התחנה הבאה">הבאה</button><button class="btn small sexit" aria-label="יציאה ממצב הרצאה">יציאה</button>';
  document.body.appendChild(bar);
  const go = k => {
    station = Math.max(0, Math.min(STATIONS.length - 1, k)); const S = STATIONS[station];
    if (current.id !== S.ch) location.hash = S.ch;            // hashchange renders the chapter synchronously
    setTimeout(() => {
      const slot = document.querySelector('main .labslot');
      if (S.p && slot) { lab.mount(slot, { reload: true, ...S.p }); if (S.p.ramp) setTimeout(() => lab.ramp(S.p.ramp), 400);
        lab.el.scrollIntoView({ block: 'center' }); }
      else window.scrollTo({ top: 0 });
    }, 60);
    bar.querySelector('.stxt').innerHTML = `תחנה ${station + 1} מתוך ${STATIONS.length}: ${S.t}`;
    bar.querySelector('.sask').innerHTML = S.ask ? `שאלה לכיתה: ${S.ask}` : '';
  };
  bar.querySelector('.snext').onclick = () => go(station + 1);
  bar.querySelector('.sprev').onclick = () => go(station - 1);
  const setLecture = on => {
    document.body.classList.toggle('present', on); bar.hidden = !on;
    document.getElementById('present').setAttribute('aria-pressed', on);
    if (on && station < 0) { bar.querySelector('.stxt').innerHTML = 'מצב הרצאה: "הבאה" (או חץ שמאלה) עובר לתחנה הראשונה. Esc ליציאה.'; bar.querySelector('.sask').innerHTML = ''; }
    document.querySelectorAll('.usemode [data-use]').forEach(b => b.classList.toggle('on', b.dataset.use === (on ? 'lecture' : document.documentElement.dataset.skin)));
  };
  document.getElementById('present').onclick = () => setLecture(!document.body.classList.contains('present'));
  bar.querySelector('.sexit').onclick = () => setLecture(false);
  if (/[?&]mode=lecture/.test(location.search)) setLecture(true);      // a link the lecturer can bookmark
  document.addEventListener('keydown', e => {
    // keys typed into a control (or Space on a focused button) belong to that control
    const t = e.target.closest ? e.target : document.body;
    if (t.closest('select,textarea,[contenteditable]') || (t.closest('input') && t.type !== 'range')) return;
    if (t.closest('input[type=range]')) return;                                                  // arrows / PageUp / PageDown move the slider
    if ((e.key === ' ' || e.key === 'Enter') && t.closest('button,summary,a,[role=button]')) return;                                     // Space clicks the focused button
    if (e.key === 'Escape' && document.body.classList.contains('present')) { setLecture(false); return; }
    if (document.body.classList.contains('present') && !e.defaultPrevented && !e.altKey) {   // lecture mode: arrows walk the stations (RTL: left = next)
      if (e.key === 'ArrowLeft' || e.key === 'n') { go(station + 1); e.preventDefault(); return; }
      if (e.key === 'ArrowRight' || e.key === 'p') { go(station - 1); e.preventDefault(); return; }
    }
    const i = CHAPTERS.indexOf(current);
    if (e.key === 'PageDown' || (e.key === 'ArrowLeft' && e.altKey)) location.hash = CHAPTERS[Math.min(i + 1, CHAPTERS.length - 1)].id;
    if (e.key === 'PageUp' || (e.key === 'ArrowRight' && e.altKey)) location.hash = CHAPTERS[Math.max(i - 1, 0)].id;
    if (e.key === ' ' && lab.el.isConnected) { e.preventDefault(); lab.running ? lab.pause() : lab.run(); }
  });
  if (localStorage.getItem('theme') === 'dark') document.documentElement.dataset.theme = 'dark';
  show(location.hash.slice(1) || CHAPTERS[0].id);
})();

// Accessibility pass after each chapter renders: clickable cards become keyboard buttons,
// sliders get their visible caption as an accessible name, the theme colour follows the look.
function a11y(root) {
  root.querySelectorAll('.world, .limits .card, .strip .frame').forEach(el => {
    if (el.getAttribute('role') === 'button') return;
    el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
  });
  root.querySelectorAll('input[type=range]:not([aria-label])').forEach(inp => {
    const cap = inp.closest('.sl')?.querySelector('span');
    if (cap) inp.setAttribute('aria-label', cap.textContent.trim());
  });
  syncThemeColor();
}
function syncThemeColor() {
  const m = document.querySelector('meta[name=theme-color]');
  if (m) requestAnimationFrame(() => { m.content = getComputedStyle(document.body).backgroundColor; });
}
new MutationObserver(syncThemeColor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] });

