/* Router: builds the table of contents, renders a page (several sections around ONE simulation window), mounts the shared live lab. */
(() => {
  const toc = document.getElementById('toc'), main = document.getElementById('main');
  const lab = new Lab(); window.__lab = lab;   // exposed for debugging from the console
  let current = null;

  // table of contents: the three pages, each with links to its sections
  CHAPTERS.forEach((c, i) => {
    toc.insertAdjacentHTML('beforeend', `<a href="#${c.id}" data-id="${c.id}" class="page"><span class="n">${i + 1}</span>${c.title}</a>`);
    c.sections.slice(1).forEach(s => toc.insertAdjacentHTML('beforeend', `<a href="#${s.id}" data-sec="${s.id}" class="sub${s.star ? ' star' : ''}">${s.title}</a>`));
  });
  const pageOf = id => CHAPTERS.find(c => c.id === id) || CHAPTERS.find(c => c.sections.some(s => s.id === id)) || CHAPTERS[0];
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  // later sections sit one heading level below the page title
  const demote = h => h.replace(/<(\/?)h([1-5])(\b)/g, (_, sl, n, b) => `<${sl}h${+n + 1}${b}`);

  // load a section's own scenario into the page's simulation window
  function loadSection(sec, scroll) {
    const slot = main.querySelector('.labslot');
    if (slot && sec.preset) { lab.mount(slot, { color: 'species', reload: true, ...sec.preset }); if (scroll) lab.el.scrollIntoView({ behavior: reduce(), block: 'center' }); }
  }

  function show(id) {
    const ch = pageOf(id), sec = ch.sections.find(s => s.id === id && s !== ch.sections[0]);
    toc.querySelectorAll('a').forEach(a => a.classList.toggle('active', a.dataset.id === ch.id || (sec && a.dataset.sec === sec.id)));
    if (current === ch) {                       // same page: no new render, just go to the section and load its scenario
      const el = sec && document.getElementById('sec-' + sec.id);
      if (el) { el.scrollIntoView({ behavior: reduce(), block: 'start' }); if (sec.preset) loadSection(sec, false); }
      else window.scrollTo({ top: 0, behavior: reduce() });
      return;
    }
    if (current) current.sections.forEach(s => s.leave && s.leave(lab));
    current = ch; lab.unlistenAll();
    const i = CHAPTERS.indexOf(ch), prev = CHAPTERS[i - 1], next = CHAPTERS[i + 1];
    let slotUsed = false;
    const body = ch.sections.map((s, k) => {
      let h = s.html().replace(/<div class="kicker">[\s\S]*?<\/div>/, '');
      if (k) h = demote(h);
      // one simulation window per page: later sections get a button that loads their scenario into it
      h = h.replace(/<div class="labslot"><\/div>/g, () => {
        if (!slotUsed) { slotUsed = true; return '<div class="labslot"></div>'; }
        return `<p class="toslot"><button class="btn showsec" data-sec="${s.id}">הציגו את זה בסימולציה למעלה</button></p>`;
      });
      return `<section class="sec" id="sec-${s.id}">${h}</section>`;
    }).join('');
    main.innerHTML = `<section class="chapter">${body}
      <div class="chapnav">
        ${next ? `<a class="btn primary" href="#${next.id}">הבא: ${next.title}</a>` : '<span></span>'}
        ${prev ? `<a class="btn" href="#${prev.id}">הקודם: ${prev.title}</a>` : '<span></span>'}
      </div>
      <footer>Alloy Ordering Lab · מודל איזינג + מונטה קרלו · כל המספרים בכלי מוסברים בעמוד "שיטה, אימות וסיכום".</footer></section>`;
    ch.sections.forEach(s => {
      const el = document.getElementById('sec-' + s.id), h = el.querySelector('h1, h2');
      if (h && s.tq) h.insertAdjacentHTML('afterend', `<p class="tq"><span>השאלה על המעבר</span>${s.tq}</p>`);
    });
    const slot = main.querySelector('.labslot');
    queueMicrotask(() => a11y(main));
    const first = (sec && sec.preset) ? sec : ch.sections.find(s => s.preset);
    if (slot && first) lab.mount(slot, { color: 'species', ...first.preset });   // each page starts in its own colouring
    else if (!slot) { lab.pause(); if (lab.el.parentNode) lab.el.remove(); }
    main.querySelectorAll('.showsec').forEach(b => b.onclick = () => loadSection(SECTIONS.find(s => s.id === b.dataset.sec), true));
    main.querySelectorAll('.showme').forEach(b => b.onclick = () => {
      const pr = JSON.parse(b.dataset.preset);
      lab.mount(main.querySelector('.labslot'), { reload: true, ...pr });
      if (pr.ramp) setTimeout(() => lab.ramp(pr.ramp), 400);      // e.g. "cool slowly from above Tc
      lab.el.scrollIntoView({ behavior: reduce(), block: 'center' });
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
    ch.sections.forEach(s => s.setup && s.setup(document.getElementById('sec-' + s.id), lab));
    window.dispatchEvent(new CustomEvent('chapter', { detail: { id: ch.id, index: i, root: main } }));   // skins (forge.js) decorate the page
    const el = sec && document.getElementById('sec-' + sec.id);
    if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 });
  }

  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  document.getElementById('theme').onclick = () => {
    const d = document.documentElement, dark = d.dataset.theme !== 'dark';
    d.dataset.theme = dark ? 'dark' : ''; localStorage.setItem('theme', dark ? 'dark' : '');
    const keep = location.hash.slice(1); current = null; show(keep || CHAPTERS[0].id);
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
    if (location.hash.slice(1) !== S.ch) location.hash = S.ch;  // hashchange renders the page synchronously
    setTimeout(() => {
      const slot = document.querySelector('main .labslot');
      if (S.p && slot) { lab.mount(slot, { reload: true, ...S.p }); if (S.p.ramp) setTimeout(() => lab.ramp(S.p.ramp), 400);
        lab.el.scrollIntoView({ block: 'center' }); }
      else { const el = document.getElementById('sec-' + S.ch); if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 }); }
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

