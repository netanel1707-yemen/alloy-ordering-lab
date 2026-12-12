/*
 * "The Forge" skin: an original pixel-art alchemist's-workshop world wrapped around the tool.
 *   - html[data-skin=forge] switches the look (css/style.css, section "forge skin")
 *   - copper / gold atoms, furnace-coloured lab frame (--heat follows T/Tc)
 *   - story: the master's letter on the opening page, chapters become "stages", questions become "quests"
 *   - achievements: each one is a concept about the phase transition, found by doing it in the simulation
 * Classic mode (data-skin=classic) is the plain teaching tool; the choice is kept in localStorage.
 * URL ?skin=classic|forge overrides it (used by the self-test to check both modes).
 */
(() => {
  const root = document.documentElement;
  const urlSkin = (location.search.match(/[?&]skin=(forge|classic)/) || [])[1];
  let skin = urlSkin || localStorage.getItem('skin') || 'forge';
  const CLASSIC_PAL = { A: PALETTE.A.slice(), B: PALETTE.B.slice(), dom: PALETTE.dom.map(c => c.slice()), faint: PALETTE.faint.slice(), vars: PALETTE.vars.map(c => c.slice()), sol: PALETTE.sol.slice() };
  // copper, gold; ordered domains in metal colours (copper, gold, verdigris patina, tin); the rest dark iron
  const FORGE_PAL = { A: [205, 104, 62], B: [242, 197, 92], dom: [[214, 110, 64], [242, 197, 92], [86, 170, 150], [190, 198, 210]], faint: [88, 76, 68],
    vars: [[214, 110, 64], [242, 197, 92], [86, 170, 150], [190, 198, 210], [196, 72, 72], [96, 140, 200]], sol: [92, 80, 72] };

  function applySkin(rerender) {
    root.dataset.skin = skin;
    const P = skin === 'forge' ? FORGE_PAL : CLASSIC_PAL;
    PALETTE.A = P.A.slice(); PALETTE.B = P.B.slice(); PALETTE.dom = P.dom.map(c => c.slice()); PALETTE.faint = P.faint.slice(); PALETTE.vars = P.vars.map(c => c.slice()); PALETTE.sol = P.sol.slice(); PALETTE.pixel = skin === 'forge';
    const b = document.getElementById('skin');
    if (b) b.innerHTML = skin === 'forge' ? '<span class="ic" aria-hidden="true">📘</span><span class="lbl">מצב קלאסי</span>' : '<span class="ic" aria-hidden="true">🔥</span><span class="lbl">עולם הנפחייה</span>';
    const sub = document.querySelector('.brand small');
    if (sub) sub.textContent = skin === 'forge' ? 'הנפחייה של האלכימאי' : 'מעבר פאזה סדר–אי-סדר במודל איזינג';
    if (rerender) window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  applySkin(false);
  document.getElementById('skin').onclick = () => {
    skin = skin === 'forge' ? 'classic' : 'forge';
    if (!urlSkin) localStorage.setItem('skin', skin);
    applySkin(true);
  };

  // ------------------------------------------------------------------ story decorations per chapter
  const LETTER = `<div class="letter forge-only">
    <div class="letter-head">📜 מכתב מהמאסטר</div>
    <p>לשוליות הנפחייה,</p>
    <p>הגיעה הזמנה גדולה: <b>פליז</b> לפעמוני העיר, ו<b>זהב האלכימאים</b> – Cu₃Au – לטבעת של הדוכסית.
    אבל היזהרו. בכבשן, הסגסוגת מאבדת את הסדר שלה. הפליז מאבד אותו לאט, כמו קרח שנמס.
    הזהב – בבת אחת, בלי שום אזהרה. ואם תקררו אותו בחזרה, הוא לא תמיד "זוכר" להסתדר.</p>
    <p>גלו איפה זה קורה, למה, ומה קורה לאטומים ממש על הסף. כל סוד שתגלו בכבשן – רשמו אותו בפנקס ההישגים.</p>
    <p class="sign">– המאסטר</p></div>`;

  window.addEventListener('chapter', e => {
    const { id, root: main } = e.detail;
    visit(id);
    if (skin !== 'forge') return;
    const k = main.querySelector('.kicker');
    if (k) k.textContent = k.textContent.replace(/^פרק/, 'שלב');
    const tq = main.querySelector('.tq span');
    if (tq) tq.textContent = 'המשימה';
    if (id === 'intro') { const lead = main.querySelector('.lead'); if (lead) lead.insertAdjacentHTML('afterend', LETTER); }
  });

  // ------------------------------------------------------------------ achievements
  const ACH = [
    { id: 'fire', t: 'הכבשן דלוק', d: 'כל צעד הוא ניסיון להחליף שני אטומים – וההחלטה אם לקבל אותו היא הגרלה לפי בולצמן (מונטה קרלו).' },
    { id: 'cross', t: 'חצית את המעבר', d: 'מעל T<sub>c</sub> הסדר ארוך-הטווח נעלם; מתחתיו הוא חוזר. זה מעבר הפאזה.' },
    { id: 'edge', t: 'על הסף', d: 'ממש ב-T<sub>c</sub> התנודות הכי גדולות: איים מסודרים בכל הגדלים, שנוצרים ונעלמים.' },
    { id: 'collapse', t: 'קריסה בבת אחת', d: 'במעבר מסדר ראשון הסדר קופץ לאפס בצעד טמפרטורה קטן – וזה החום הכמוס.' },
    { id: 'hyst', t: 'הזיכרון של הזהב', d: 'קירור-על: מתחת ל-T<sub>c</sub> הסגסוגת עדיין מופרעת. זו היסטרזיס – הסימן למעבר חד.' },
    { id: 'brass', t: 'פליז מושלם', d: 'B2: לוח שחמט תלת-ממדי – נחושת בפינות, אבץ במרכז. המעבר שלו רציף.' },
    { id: 'gold', t: 'זהב האלכימאים', d: 'L1₂ (Cu₃Au): זהב בפינות, נחושת במרכזי הפאות. המעבר שלו חד.' },
    { id: 'layers', t: 'שכבות של זהב', d: 'L1₀ (CuAu): שכבות לסירוגין. במציאות התא נדחס לטטרגונלי – כאן הסריג קשיח.' },
    { id: 'quench', t: 'טבילה בדלי', d: 'קירור פתאומי: תחומים קטנים נוצרים בכל מקום ומתחרים זה בזה (קינטיקה, שלב 9).' },
    { id: 'magnet', t: 'אותה מתמטיקה – מגנט', d: 'אותו מודל איזינג מתאר ספינים: מעבר קירי של מגנט.' },
    { id: 'hood', t: 'מאחורי הקלעים', d: 'ככה בודקים שהמספרים נכונים: אונסאגר, חיתוך בינדר, ופסי שגיאה.' },
    { id: 'explorer', t: 'מסע שלם', d: 'עברת בכל השלבים של הנפחייה.' },
  ];
  let got = new Set(JSON.parse(localStorage.getItem('ach') || '[]'));
  const counter = () => { const n = document.querySelector('.achn'); if (n) n.textContent = got.size; };
  counter();

  const toastBox = document.createElement('div'); toastBox.className = 'toasts forge-only'; toastBox.setAttribute('role', 'status'); toastBox.setAttribute('aria-live', 'polite'); document.body.appendChild(toastBox);
  function unlock(id) {
    if (got.has(id)) return;
    got.add(id); localStorage.setItem('ach', JSON.stringify([...got])); counter();
    if (skin !== 'forge') return;
    const a = ACH.find(x => x.id === id);
    const el = document.createElement('div'); el.className = 'toast';
    el.innerHTML = `<b>🏆 הישג חדש: ${a.t}</b><span>${a.d}</span>`;
    toastBox.appendChild(el);
    setTimeout(() => el.classList.add('out'), 5200); setTimeout(() => el.remove(), 5800);
  }

  // the achievements book
  const panel = document.createElement('div'); panel.className = 'achpanel forge-only'; panel.hidden = true;
  document.body.appendChild(panel);
  function drawPanel() {
    panel.innerHTML = `<div class="achhead"><b>📒 פנקס ההישגים</b><button class="iconbtn achclose" aria-label="סגירה">✕</button></div>
      <ul>${ACH.map(a => `<li class="${got.has(a.id) ? 'on' : ''}"><b>${got.has(a.id) ? '🏆' : '🔒'} ${a.t}</b><span>${got.has(a.id) ? a.d : 'עוד לא התגלה.'}</span></li>`).join('')}</ul>
      <button class="iconbtn achreset">איפוס הפנקס</button>`;
    panel.querySelector('.achclose').onclick = () => { panel.hidden = true; };
    panel.querySelector('.achreset').onclick = () => { got = new Set(); localStorage.setItem('ach', '[]'); counter(); drawPanel(); };
  }
  document.getElementById('ach').onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) { drawPanel(); panel.querySelector('.achclose').focus(); } };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { panel.hidden = true; document.getElementById('ach').focus(); } });

  // chapter visits
  function visit(id) {
    const v = new Set(JSON.parse(localStorage.getItem('visited') || '[]')); v.add(id);
    localStorage.setItem('visited', JSON.stringify([...v]));
    if (id === 'hood') unlock('hood');
    if (typeof CHAPTERS !== 'undefined' && CHAPTERS.every(c => v.has(c.id))) unlock('explorer');
  }
  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    if (t.closest('.bquench')) unlock('quench');
  });

  // one orchestrated moment: crossing Tc makes the furnace flare (a bigger burst when the transition is sharp)
  function spark(el, sharp) {
    const v = el.querySelector('.lab-view'); if (!v) return;
    v.classList.remove('flare', 'flare-big'); void v.offsetWidth;
    v.classList.add(sharp ? 'flare-big' : 'flare');
    setTimeout(() => v.classList.remove('flare', 'flare-big'), 1200);
  }
  // watching the simulation: the furnace colour and the transition achievements
  const near = (a, b) => Math.abs(a - b) < 0.02;
  let side = null, sysKey = '', edgeT = 0, lastAt = 0, hist = [], wasHot = false;
  window.addEventListener('labstate', e => {
    const { m, lab } = e.detail, p = lab.p, tc = lab.tc(), f = m.T / tc, known = !!tcRefFor(p);
    lab.el.style.setProperty('--heat', Math.max(0, Math.min(1, f / 1.6)).toFixed(3));
    const key = `${p.lattice}|${p.xA}|${p.J1}|${p.J2}|${p.L}`;
    if (key !== sysKey) { sysKey = key; side = null; edgeT = 0; hist = []; wasHot = false; }
    if (!m.running) { lastAt = 0; return; }
    const now = performance.now(), dt = lastAt ? Math.min(1, (now - lastAt) / 1000) : 0; lastAt = now;
    if (m.t > 0) unlock('fire');
    if (lab.r2 && lab.r2.mode === 'spin') unlock('magnet');
    if (known) {
      const s = f < 0.97 ? 'below' : f > 1.03 ? 'above' : side;
      if (side && s && s !== side) { unlock('cross'); spark(lab.el, p.lattice === 'fcc'); }
      side = s;
      edgeT = Math.abs(f - 1) < 0.025 ? edgeT + dt : 0;
      if (edgeT > 6) unlock('edge');
    }
    if (p.lattice === 'bcc' && near(p.xA, 0.5) && m.psi > 0.95) unlock('brass');
    if (p.lattice === 'fcc' && near(p.xA, 0.25) && m.psi > 0.9) unlock('gold');
    if (p.lattice === 'fcc' && near(p.xA, 0.5) && m.psi > 0.9) unlock('layers');
    const firstOrder = p.lattice === 'fcc' && (near(p.xA, 0.25) || near(p.xA, 0.5)) && known;
    if (firstOrder) {
      hist.push([f, m.psi]); if (hist.length > 60) hist.shift();
      const hi = hist.some(([ff, ps]) => ps > 0.6 && ff > 0.93), nowLow = m.psi < 0.25 && f > 0.97 && f < 1.15;
      if (hi && nowLow) unlock('collapse');
      if (f > 1.06 && m.psi < 0.25) wasHot = true;
      if (wasHot && f < 0.98 && f > 0.85 && m.psi < 0.3) unlock('hyst');
    }
  });
})();
