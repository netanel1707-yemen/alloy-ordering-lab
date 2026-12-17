/*
 * Chapter content (Hebrew). Each chapter: text + where the live lab sits + research-data charts.
 * Text source: notes/phase_transition_explainer.md
 */
const R = () => window.RESEARCH || {};
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
// chart series: three hues validated together (dataviz validator, all pairs, each look); green is kept for the live "you are here" marker
const PAL = () => [css('--s1'), css('--s3'), css('--s2'), css('--good'), css('--muted')];
function chartIn(root, sel, opt, series, extra) {
  const cv = root.querySelector(sel); if (!cv) return;
  const c = new Chart(cv, opt); c.set(series, extra); cv.__chart = c; return c;
}
function noData(root, sel, txt = 'נתוני המחקר עבור גרף זה עדיין בריצה על ה-GPU ויתווספו בעדכון הבא.') {
  const cv = root.querySelector(sel); if (cv) cv.parentElement.innerHTML = `<div class="cap" style="padding:20px">${txt}</div>`;
}
// chapter 4: the live hysteresis loop (heat 0.8 -> 1.25 Tc, cool back), ordered fraction on both legs
const LOOP_PRESET = {
  fcc: { name: 'Cu₃Au', lattice: 'fcc', L: 12, xA: 0.25 },
  bcc: { name: 'פליז β', lattice: 'bcc', L: 16, xA: 0.5 },
};
function loopSetup(root, lab) {
  const cv = root.querySelector('.loopc'); if (!cv) return;
  const chart = new Chart(cv, { x: 'T / Tc', y: 'חלק הפאזה המסודרת', xr: [0.78, 1.27], yr: [0, 1.02] });
  const done = {};                    // finished loops per system, kept for comparison
  let cur = null, last = 0;
  const draw = () => {
    // red = on the way up, blue = on the way down; Cu3Au solid, brass dashed (both kept for comparison)
    const ser = [], bad = css('--bad'), blue = css('--s1');
    for (const k of ['fcc', 'bcc']) {
      const P = k === cur && lab.looping ? lab.loopPts : (done[k] || {}).pts; if (!P || !P.length) continue;
      const up = P.filter(p => p[3] === 1), dn = P.filter(p => p[3] === 2), nm = LOOP_PRESET[k].name, st = k === 'fcc' ? { width: 2.4 } : { width: 1.6, dash: [5, 3] };
      if (up.length) ser.push({ name: `${nm}: חימום ↑`, x: up.map(p => p[0]), y: up.map(p => p[2]), color: bad, ...st });
      if (dn.length) ser.push({ name: `${nm}: קירור ↓`, x: dn.map(p => p[0]), y: dn.map(p => p[2]), color: blue, ...st });
    }
    chart.set(ser, { vlines: [{ x: 1, label: 'Tc' }], legend: 'tr' });
  };
  const text = () => {
    const f = v => v.toFixed(2), d = (k) => done[k] && done[k].res, out = [];
    for (const k of ['fcc', 'bcc']) { const r = d(k); if (!r) continue;
      out.push(r.width == null ? `<b>${LOOP_PRESET[k].name}:</b> ${r.th == null ? 'הסדר לא נעלם עד 1.25·Tc' : `הסדר נעלם ב-${f(r.th)}·Tc ולא חזר עד 0.8·Tc (קירור-על חזק)`}.`
        : `<b>${LOOP_PRESET[k].name}:</b> הסדר נעלם בחימום ב-<span class="ltr">${f(r.th)}·T<sub>c</sub></span> וחזר בקירור ב-<span class="ltr">${f(r.tco)}·T<sub>c</sub></span>: רוחב הלולאה <b>${f(Math.max(0, r.width))}·T<sub>c</sub></b>.`); }
    const a = d('fcc'), b = d('bcc');
    if (a && b && a.width != null && b.width != null)
      out.push(a.width > 2 * Math.max(0.01, b.width) ? 'הלולאה של Cu₃Au רחבה בהרבה משל הפליז: זה סימן ההיכר של מעבר חד (מחסום וניקלואציה) מול מעבר רציף.'
        : 'בהרצה הזו ההבדל בין הלולאות קטן. נסו שוב, או הגדילו את הסריג ב"הגדרות מתקדמות": ההבדל בין חד לרציף מתבהר.');
    root.querySelector('.looptext').innerHTML = out.join(' ') || 'הלולאה רצה…';
  };
  root.querySelectorAll('.bloop').forEach(b => b.onclick = () => {
    const k = b.dataset.loop, P = LOOP_PRESET[k]; cur = k;
    lab.mount(labSlot(), { lattice: P.lattice, L: P.L, xA: P.xA, Tr: 0.8, init: 'ordered', reload: true, color: 'phase', tab: 'time', autorun: true,
      task: 'הלולאה רצה: קודם חימום איטי, אחר כך קירור באותו קצב. צפו בגרעינים הצבעוניים שמופיעים בקירור בתוך התמיסה המוצקה.' });
    setTimeout(() => { lab.loop(); root.querySelector('.looptext').textContent = 'הלולאה רצה…'; }, 300);
    lab.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  lab.listen(() => { if (!lab.looping || !cur) return; const now = performance.now(); if (now - last > 300) { last = now; draw(); } });
  const onDone = e => { if (!cur || !root.isConnected) return; done[cur] = { pts: lab.loopPts.slice(), res: lab.loopResult }; draw(); text(); };
  window.addEventListener('labloop', onDone);
  draw();
}

// chapter 4: hysteresis loop statistics from the GPU (256 replicas per run)
function hystStats(root) {
  const H = ((R().stats || {}).hysteresis || {}).runs;
  if (!H || !H.length) { noData(root, '.hy1'); noData(root, '.hy2'); return; }
  const [c0, c1, c2, c3, cm] = PAL(), HEAT = css('--bad'), COOL = css('--s1');
  const NAME = { fcc: 'Cu₃Au', bcc: 'פליז β' }, f3 = v => v == null ? '—' : v.toFixed(3), fe = v => v == null ? '—' : v < 0.0005 ? '<0.001' : v.toFixed(3);
  const norm = r => { const a = r.e_up[0], b = r.e_up[r.e_up.length - 1]; return v => (v - a) / (b - a); };
  // left: the average loop of the slowest run of each system at the smaller lattice
  const slow = k => H.filter(r => r.kind === k).sort((a, b) => a.L - b.L || b.rate - a.rate)[0];
  const ser = [];
  for (const k of ['fcc', 'bcc']) { const r = slow(k); if (!r) continue; const n = norm(r), d = k === 'bcc' ? [6, 4] : null;
    ser.push({ name: `${NAME[k]} חימום`, x: r.T, y: r.e_up.map(n), color: HEAT, dash: d, width: 2 },
             { name: `${NAME[k]} קירור`, x: r.T, y: r.e_dn.map(n), color: COOL, dash: d, width: 2 }); }
  const s0 = slow('fcc') || slow('bcc');
  chartIn(root, '.hy1', { x: 'T / Tc', y: 'אנרגיה מנורמלת (0 מסודר, 1 מופרע)', xr: [0.8, 1.25], yr: [-0.05, 1.08],
    title: `הלולאה הממוצעת (L=${s0.L}, הקצב האיטי ביותר; רציף = Cu₃Au, מקווקו = פליז)` }, ser, { vlines: [{ x: 1, label: 'Tc' }], legend: 'tl' });
  // right: loop width vs rate
  const groups = {}; H.forEach(r => (groups[r.kind + r.L] = groups[r.kind + r.L] || []).push(r));
  const colOf = { fcc12: c2, fcc16: c3, bcc12: c0, bcc16: c1 };
  const wser = Object.entries(groups).map(([g, rs]) => { rs = rs.filter(r => r.e.width[0] != null).sort((a, b) => a.rate - b.rate);
    return { name: `${NAME[rs[0] ? rs[0].kind : g.slice(0, 3)]} L=${g.slice(3)}`, x: rs.map(r => r.rate), y: rs.map(r => r.e.width[0]), err: rs.map(r => r.e.width[1] || 0),
             color: colOf[g] || cm, points: true, band: false, dash: g.startsWith('bcc') ? [6, 4] : null }; }).filter(s => s.x.length);
  wser.push({ name: 'אין לולאה', x: [5, 3000], y: [0, 0], color: cm, dash: [2, 4] });
  chartIn(root, '.hy2', { x: 'קצב (צעדי MC לכל 0.01·Tc), איטי ימינה', y: 'רוחב הלולאה / Tc', xlog: true, title: 'רוחב הלולאה מול הקצב' }, wser, { legend: 'tr' });
  // table
  const rows = H.slice().sort((a, b) => a.kind.localeCompare(b.kind) || a.L - b.L || a.rate - b.rate);
  root.querySelector('.hytab').innerHTML = rows.map(r => `<tr><td>${NAME[r.kind]}</td><td class="num">${r.L} (${r.N})</td><td class="num">${r.rate}</td>
    <td class="num">${f3(r.e.heat[0])} ± ${fe(r.e.heat[1])}</td>${r.e.cool[0] == null ? '<td>לא חזר</td>' : `<td class="num">${f3(r.e.cool[0])} ± ${fe(r.e.cool[1])}</td>`}
    <td class="num">${r.e.width[0] == null ? '—' : f3(r.e.width[0]) + ' ± ' + fe(r.e.width[1])}</td><td class="num">${r.e.reordered}/${r.R}</td></tr>`).join('');
  // text, computed from the data
  const at = (k, L) => (groups[k + L] || []).filter(r => r.e.width[0] != null).sort((a, b) => a.rate - b.rate);
  const fb = at('bcc', 12), ff = at('fcc', 12), out = [];
  if (fb.length > 1) { const a = fb[0], b = fb[fb.length - 1];
    const zero = Math.abs(b.e.width[0]) < 3 * (b.e.width[1] || 0);
    out.push(`<b>פליז β (מעבר רציף):</b> כשהקצב יורד פי ${Math.round(b.rate / a.rate)}, הרוחב יורד מ-<span class="ltr">${f3(a.e.width[0])}</span> ל-<span class="ltr">${f3(b.e.width[0])} ± ${fe(b.e.width[1])}</span>·T<sub>c</sub>${zero ? ', כלומר אפס בתוך השגיאה' : `, קטן פי ${Math.round(a.e.width[0] / Math.max(b.e.width[0], 1e-4))}`}. הלולאה של מעבר רציף היא רק פיגור: המערכת לא מספיקה להתעדכן, וכשנותנים לה זמן היא נעלמת.`); }
  if (ff.length) { const a = ff[0], b = ff[ff.length - 1], never = H.filter(r => r.kind === 'fcc' && r.e.reordered < r.R / 2);
    const common = ff.filter(x => fb.some(y => y.rate === x.rate)).pop(), same = common && fb.find(y => y.rate === common.rate),
      times = same ? Math.round(common.e.width[0] / Math.max(same.e.width[0], 1e-3)) : null,
      pw = ff.length > 2 ? -slope(ff.map(x => Math.log(x.rate)), ff.map(x => Math.log(x.e.width[0]))).b : null;
    out.push(`<b>Cu₃Au (מעבר חד):</b> גם בקצב האיטי ביותר שהרצנו (${b.rate}) הרוחב הוא <span class="ltr">${f3(b.e.width[0])} ± ${fe(b.e.width[1])}</span>·T<sub>c</sub>${ff.length > 1 ? `, לעומת <span class="ltr">${f3(a.e.width[0])}</span> בקצב ${a.rate}` : ''}: הוא קטן כשמאטים${pw ? ` (בערך כמו <span class="ltr">rate<sup>−${pw.toFixed(2)}</sup></span>: האטה פי 5 מקטינה אותו רק פי ${(5 ** pw).toFixed(1)}; בטווח שהרצנו אין סימן ברור להתייצבות)` : ''}, אבל ${times ? `בקצב ${common.rate} הוא רחב פי ${times} מזה של הפליז באותו קצב` : 'נשאר רחב בהרבה מזה של הפליז'}.${never.length ? ` בקצבים המהירים חלק גדול מהרפליקות בכלל <b>לא חזר לסדר</b> עד 0.8·T<sub>c</sub> (קירור-על חזק), ולכן שם הרוחב האמיתי גדול עוד יותר מהמוצג.` : ''}`); }
  out.push(`<b>חשיבה ביקורתית:</b> גם במעבר חד, לולאה בסימולציה סופית היא <b>קינטית</b>: בקצב איטי מספיק ובסריג סופי היא הייתה מצטמצמת לבסוף, כי המערכת יכולה לחצות את המחסום. ההבדל בין המעברים הוא <b>כמה מהר</b> היא מתכווצת: בפליז היא נעלמת כמעט מיד, וב-Cu₃Au היא נשארת רחבה גם בקצב איטי פי ${ff.length > 1 ? Math.round(ff[ff.length - 1].rate / ff[0].rate) : 'כמה'}. זה סימן ההיכר של מחסום: זמן ההמתנה לגרעין גדל אקספוננציאלית ככל שמתקרבים ל-T<sub>c</sub>. החימום של Cu₃Au עובר את T<sub>c</sub> (=1) בבירור, כלומר גם חימום-על נמדד, לא רק קירור-על.`);
  root.querySelector('.hytext').innerHTML = out.join('<br>');
}
// chapter 4, evidence 5: latent heat of Cu3Au vs lattice size
function latentSetup(root) {
  const F = R().first_fcc, [c0, c1, c2, , cm] = PAL(), cols = [cm, c1, c2];
  if (!F) { noData(root, '.lh1'); noData(root, '.lh2'); return; }
  const at = (r, T) => r.rows.find(x => Math.abs(x.T - T) < 1e-6 && x.dE !== undefined);
  chartIn(root, '.lh1', { x: 'T / J', y: 'Δe / J', yr: [0, 0.45], title: 'הפרש האנרגיה בין הפאזות' },
    F.map((r, i) => { const q = r.rows.filter(x => x.dE !== undefined);
      return { name: `L=${r.L} (${r.N} אטומים)`, x: q.map(x => x.T), y: q.map(x => x.dE), err: q.map(x => x.dE_err), color: cols[i % 3], points: true }; }),
    { vlines: [{ x: 1.81, label: 'Tc' }], legend: 'bl' });
  const T0 = 1.81, sel = F.map(r => ({ r, q: at(r, T0) })).filter(o => o.q);
  const X = (R().stats || {}).latent, fit = X && X.fits.find(f => Math.abs(f.T - T0) < 1e-6);
  const inv = sel.map(o => 1e4 / o.r.N);           // 1/N in units of 1e-4
  const ser = [{ name: 'נמדד (Cu₃Au)', x: inv, y: sel.map(o => o.q.dE), err: sel.map(o => o.q.dE_err), color: c2, points: true, line: false, band: false }];
  if (fit) {
    const xs = [0, Math.max(...inv) * 1.08];
    ser.push({ name: `התאמה a + b/N`, x: xs, y: xs.map(x => fit.a + fit.b * x / 1e4), color: c2, width: 1.5, dash: [5, 3] },
             { name: `סריג אינסופי: ${fit.a.toFixed(3)} ± ${fit.a_err.toFixed(3)}`, x: [0], y: [fit.a], err: [fit.a_err], color: c0, points: true, line: false, band: false });
  }
  ser.push({ name: 'מעבר רציף: שואף לאפס', x: [0, Math.max(...inv) * 1.08], y: [0, 0.3], color: cm, dash: [2, 4] });
  chartIn(root, '.lh2', { x: '1/N  (×10⁻⁴)', y: 'Δe / J', xr: [-0.15, Math.max(...inv) * 1.12], yr: [0, 0.45], title: `החום הכמוס ב-T=${T0} מול 1/N: אקסטרפולציה לסריג אינסופי` },
    ser, { legend: 'bl' });
  if (sel.length) {
    const v = sel.map(o => o.q.dE), last = v[v.length - 1], S = last / 1.81;
    root.querySelector('.lhtext').innerHTML = `<b>התוצאה:</b> החום הכמוס לכל אתר הוא ${v.map(x => x.toFixed(3)).join(' → ')} J כשהסריג גדל מ-${sel[0].r.N} ל-${sel[sel.length - 1].r.N} אטומים: <b>לא קטן לאפס</b>. זה מעבר מסדר ראשון אמיתי, ולא אשליה של סריג קטן.
${X ? `<br><b>אקסטרפולציה לסריג אינסופי</b> (התאמה <span class="ltr">Δe = a + b/N</span>, משוקללת לפי השגיאות): <span class="ltr">Δe(∞) = ${X.dE_inf.toFixed(3)} ± ${X.stat.toFixed(3)}</span> J לאתר (סטטיסטית), <span class="ltr">± ${X.sys.toFixed(3)}</span> לפי בחירת הטמפרטורה בטווח 1.80–1.82. הערך רחוק מאפס בעשרות סטיות תקן: <b>זו הוכחה כמותית למעבר מסדר ראשון</b>. בגלל שיש רק שלושה גדלים, ההתאמה בודקת מגמה ולא מוכיחה את צורת התיקון 1/N; ה-± כבר מוגדל לפי איכות ההתאמה.` : ''}
      <br>קפיצת האנטרופיה <span class="ltr">ΔS = Δe/T<sub>c</sub> ≈ ${S.toFixed(2)} k<sub>B</sub></span> לאטום, כשליש מאנטרופיית הערבוב (0.56) – אותה תוצאה כמו בעדות 4, ממדידה אחרת לגמרי.`;
    const kj = last * 663 / 1.81 * 8.314462618 / 1000;   // Δe [J per atom] × (k_B·663 K / 1.81) × N_A
    root.querySelector('.lhK').innerHTML = `<span class="ltr">≈ ${kj.toFixed(1)} kJ/mol</span> (כ-<span class="ltr">${(4 * kj).toFixed(1)} kJ</span> למול Cu₃Au)`;
  }
}
// chapter 5: critical exponents from finite-size scaling at Tc
function expSetup(root) {
  const F = R().fss_bcc, [c0, c1, c2, , cm] = PAL();
  if (!F) { noData(root, '.ex1'); noData(root, '.ex2'); return; }
  const lL = F.rows.map(r => Math.log(r.L)), lp = F.rows.map(r => Math.log(r.psi_c)), lc = F.rows.map(r => Math.log(r.chi_c));
  const line = (a, b) => [lL[0] - 0.1, lL[lL.length - 1] + 0.1].map(x => a + b * x);
  const xs = [lL[0] - 0.1, lL[lL.length - 1] + 0.1];
  const panel = (sel, ly, sgn, ref, mf, ttl, yl) => {
    const f = slope(lL, ly), a3 = ly[0] - sgn * ref * lL[0], am = ly[0] - sgn * mf * lL[0];
    chartIn(root, sel, { x: 'ln L', y: yl, title: ttl },
      [{ name: 'נמדד', x: lL, y: ly, color: c2, points: true, line: false },
       { name: `התאמה: שיפוע ${f.b.toFixed(3)}`, x: xs, y: line(f.a, f.b), color: c2, width: 1.5 },
       { name: `איזינג 3D (${(sgn * ref).toFixed(3)})`, x: xs, y: xs.map(x => a3 + sgn * ref * x), color: c0, dash: [6, 4] },
       { name: `שדה ממוצע (${sgn * mf})`, x: xs, y: xs.map(x => am + sgn * mf * x), color: cm, dash: [2, 4] }], { legend: sgn < 0 ? 'bl' : 'tl' });
  };
  panel('.ex1', lp, -1, 0.5182, 1, 'ψ(Tc) מול גודל: השיפוע = −β/ν', 'ln ψ');
  panel('.ex2', lc, 1, 1.9637, 2, 'χ(Tc) מול גודל: השיפוע = γ/ν', 'ln χ');
  root.querySelector('.extab').innerHTML =
    `<tr><td>β/ν</td><td class="num">${F.beta_nu.toFixed(3)} ± ${F.beta_nu_err.toFixed(3)}</td><td class="num">0.518</td><td class="num">1</td></tr>
     <tr><td>γ/ν</td><td class="num">${F.gamma_nu.toFixed(3)} ± ${F.gamma_nu_err.toFixed(3)}</td><td class="num">1.964</td><td class="num">2</td></tr>`;
  const Sx = (R().stats || {}).exponents;
  if (Sx) {
    root.querySelector('.exsens').innerHTML = Sx.fits.map(f => `<tr><td>${f.name} <span class="ltr">(L = ${f.Ls.join(', ')})</span></td>
      <td class="num">${f.beta_nu.toFixed(3)} ± ${f.beta_nu_err.toFixed(3)}</td><td class="num">${f.gamma_nu.toFixed(3)} ± ${f.gamma_nu_err.toFixed(3)}</td></tr>`).join('')
      + `<tr><td>איזינג 3D / שדה ממוצע</td><td class="num">0.518 / 1</td><td class="num">1.964 / 2</td></tr>`;
    const a = Sx.fits[1];
    root.querySelector('.exsenstext').innerHTML = `<b>מה רואים:</b> בכל הבחירות β/ν נשאר קרוב ל-0.52 ורחוק מ-1, כך שהמסקנה "איזינג 3D ולא שדה ממוצע" <b>לא תלויה</b> בבחירת הגדלים. בלי הסריג הקטן, הערך המרכזי (${a.beta_nu.toFixed(3)}) קרוב עוד יותר לאיזינג 3D, כצפוי כשמסירים את הסריג שבו התיקונים הכי גדולים, אבל השגיאה גדלה פי כמה, כי נשארו רק שלוש נקודות. כדי לצמצם אותה צריך סריגים גדולים יותר (L = 24, 32).`;
  }
}
// chapter 10: live "why statistics" experiment (independent repeats + block averaging, square 24x24)
function statPanel(root) {
  const btn = root.querySelector('.bstat'); if (!btn) return;
  const [c0, c1, c2, , cm] = PAL(), TC = 2.2692, FR = [0.8, 1, 1.3], cols = [c1, c2, c0], REP = 8;
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
  const blocks = x => { const out = []; for (let b = 1; b <= x.length / 16; b *= 2) { const n = Math.floor(x.length / b), m = [];
      for (let k = 0; k < n; k++) m.push(mean(x.slice(k * b, (k + 1) * b))); out.push([b, sd(m) / Math.sqrt(n)]); } return out; };
  const O1 = { x: 'T / Tc', y: 'ψ', xr: [0.7, 1.4], yr: [0, 1.02], title: '8 ריצות בלתי תלויות בכל טמפרטורה' },
        O2 = { x: 'אורך בלוק (צעדי MC)', y: 'שגיאת התקן של ⟨ψ⟩', xlog: true, xr: [1, 1024], yr: [0, 0.03], title: 'שיטת הבלוקים: השגיאה גדלה עד מישור' };
  // empty state: axes and the Tc marker, before the first run
  chartIn(root, '.st1', O1, [{ name: '', x: [0.7, 1.4], y: [NaN, NaN], color: cm }], { vlines: [{ x: 1, label: 'Tc' }], legend: 'none' });
  chartIn(root, '.st2', O2, [{ name: '', x: [1, 1024], y: [NaN, NaN], color: cm }], { legend: 'none' });
  btn.onclick = () => {
    btn.disabled = true; const msg = root.querySelector('.statmsg'); msg.textContent = 'מריץ…';
    const jobs = []; FR.forEach((f, i) => { for (let r = 0; r < REP; r++) jobs.push({ i, r, n: 200, every: 2 }); jobs.push({ i, r: -1, n: 16384, every: 1 }); });
    const res = FR.map(() => ({ reps: [], long: null })); let k = 0, eng;
    const gone = () => !btn.isConnected;          // the reader left the chapter: stop the experiment
    const next = () => {
      if (gone()) { eng.w.terminate(); return; }
      if (k >= jobs.length) { eng.w.terminate(); btn.disabled = false; msg.textContent = ''; show(); return; }
      const j = jobs[k]; msg.textContent = `מריץ… ${Math.round(100 * k / jobs.length)}%`;
      eng.init({ lattice: 'square', L: 24, xA: 0.5, T: FR[j.i] * TC, init: 'ordered', seed: (Math.random() * 2 ** 31) | 0 });
      eng.send('series', { tag: k, neq: 300, n: j.n, every: j.every });
    };
    eng = new Engine(m => { if (m.type !== 'series' || m.tag !== k) return; const j = jobs[k];
      if (j.r >= 0) res[j.i].reps.push(mean(m.psi)); else res[j.i].long = m.psi; k++; next(); });
    next();
    function show() {
      const pts = [], px = [], ms = [], es = [];
      res.forEach((r, i) => { r.reps.forEach((v, q) => { px.push(FR[i] + (q - (REP - 1) / 2) * 0.008); pts.push(v); }); ms.push(mean(r.reps)); es.push(sd(r.reps) / Math.sqrt(REP)); });
      chartIn(root, '.st1', O1,
        [{ name: 'ריצה בודדת', x: px, y: pts, color: cm, points: true, line: false },
         { name: 'ממוצע ± שגיאת תקן', x: FR, y: ms, err: es, color: c2, points: true, line: false, band: false }], { vlines: [{ x: 1, label: 'Tc' }], legend: 'tr' });
      const bl = res.map(r => blocks(r.long)), plat = bl.map(b => (b[b.length - 1][1] + b[b.length - 2][1]) / 2);
      chartIn(root, '.st2', { ...O2, yr: undefined },
        bl.map((b, i) => ({ name: `T = ${FR[i]}·Tc`, x: b.map(p => p[0]), y: b.map(p => p[1]), color: cols[i], points: true })), { legend: 'tl' });
      const rising = (b => b[b.length - 1][1] > 1.1 * b[b.length - 2][1])(bl[1]), ratio = bl.map((b, i) => plat[i] / b[0][1]), spread = res.map(r => sd(r.reps)), lo = Math.min(...ratio), hi = Math.max(...ratio);
      const f = v => `<span class="ltr">${v.toFixed(4)}</span>`;
      root.querySelector('.sttext').innerHTML = `<b>מה יצא בהרצה הזו:</b> הפיזור בין 8 הריצות ב-T<sub>c</sub> הוא <span class="ltr">${spread[1].toFixed(3)}</span>, לעומת <span class="ltr">${spread[0].toFixed(3)}</span> מתחת ו-<span class="ltr">${spread[2].toFixed(3)}</span> מעל. גם השגיאה האמיתית של ריצה ארוכה אחת (המישור בגרף הימני) הכי גדולה ב-T<sub>c</sub>: ${f(plat[1])}, לעומת ${f(plat[0])} מתחת ו-${f(plat[2])} מעל.${rising ? ' ב-T<sub>c</sub> העקומה עדיין עולה בבלוק הארוך ביותר, כלומר הריצה קצרה מכדי להגיע למישור, והשגיאה האמיתית שם גדולה אפילו מזה.' : ''}
        <br><b>שתי מסקנות:</b> (1) בכל הטמפרטורות הנוסחה הנאיבית <span class="ltr">σ/√n</span> מקטינה את השגיאה פי <span class="ltr">${lo.toFixed(0)}–${hi.toFixed(0)}</span>, כי דגימות עוקבות קשורות זו לזו. (2) ב-T<sub>c</sub> מצטרפות לזה תנודות גדולות, ולכן שם צריך הכי הרבה דגימות. בגלל זה במחקר על ה-GPU הרצנו 256–512 רפליקות בלתי תלויות, ושגיאות התקן חושבו מהפיזור <b>בין</b> הרפליקות. כל הרצה של הכפתור נותנת מספרים מעט שונים, וזה בדיוק העניין.`;
    }
  };
}
// least-squares slope of y on x
function slope(x, y) { const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; }); const b = sxy / sxx; return { b, a: my - b * mx }; }
// pick temperature index with maximal specific heat
const argmax = a => a.reduce((b, v, i) => v > a[b] ? i : b, 0);

const MODEL_BOX = {
  base: {
    yes: ['קיום מעבר סדר–אי-סדר וטמפרטורה קריטית סופית', 'סוג המעבר (חד/חלק) מתוך הסריג וההרכב בלבד', 'תנודות, סדר קצר-טווח, מעריכים קריטיים (אוניברסליות)'],
    no: ['T<sub>c</sub> מוחלטת בקלווין – דורש כיול J מניסוי', 'עיוות סריג, הבדלי גודל אטומים, ויברציות', 'זמן פיזיקלי בשניות (דיפוזיה דרך חללים)'],
  },
};
function modelBox(yes, no) {
  return `<div class="modelbox"><div class="yes"><h3>✔ מה מודל איזינג מסביר כאן</h3><ul>${yes.map(x => `<li>${x}</li>`).join('')}</ul></div>
    <div class="miss"><h3>✘ מה חסר במודל</h3><ul>${no.map(x => `<li>${x}</li>`).join('')}</ul></div>
    <div class="foot">בהמשך יתווספו לכלי "מודלים משלימים" (CVM, עיוות סריג ועוד) שסוגרים את השורות בעמודה השמאלית.</div></div>`;
}
// the preset goes into an HTML attribute: escape it so quotes in a hint text cannot break the markup
const attr = v => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
// "guess first": a question with 2-3 options; the explanation (and optionally a run button) opens after a choice
const predict = (q, opts, ok, why, run = '') => `<div class="predict" role="group" aria-label="שאלת ניחוש">
  <p class="pq"><b>נחשו קודם:</b> ${q}</p>
  <div class="popts">${opts.map((o, i) => `<button class="btn popt"${i === ok ? ' data-ok="1"' : ''}>${o}</button>`).join('')}</div>
  <div class="pans" hidden aria-live="polite"><b class="pverdict"></b> ${why} ${run}</div></div>`;
const showme = (label, preset) => `<button class="btn small showme" data-preset="${attr(JSON.stringify(preset))}">▶ הראה לי: ${label}</button>`;


// ---------------------------------------------------------------- the phase-transition graph
// ψ versus T/Tc: one smooth (continuous) and one sharp (first-order) transition, shaded phases,
// plus a live dot that follows the running simulation.
function heroHTML(title = 'הגרף של מעבר הפאזה') {
  return `<div class="hero card">
    <div class="hero-head"><h2>${title}</h2>
      <span class="hero-now">הסימולציה עכשיו: <b class="hnow">–</b></span></div>
    <div class="charts"><div class="chartbox tall hero1box"><canvas class="hero1"></canvas><div class="hsnap" hidden aria-hidden="true"><canvas></canvas><small></small></div></div><div class="chartbox tall"><canvas class="hero2"></canvas></div></div>
    <p class="cap hsnaphint">העבירו את העכבר על גרף פרמטר הסדר כדי לראות איך הסריג נראה באותה טמפרטורה.</p>
    <div class="hero-keys">
      <span><i style="background:var(--s1)"></i><b>מעבר רציף ("חלק")</b> – הסדר דועך בהדרגה עד אפס ב-T<sub>c</sub> (פליז β)</span>
      <span><i style="background:var(--s2)"></i><b>מעבר מסדר ראשון ("חד")</b> – הסדר קופץ לאפס בבת אחת (Cu₃Au)</span>
      <span class="dotkey"><i class="dot"></i><b>הנקודה הירוקה</b> = המצב של הסימולציה החיה כרגע</span>
    </div></div>`;
}
function heroSetup(root, lab) {
  const D = R(), [c0, c1, c2, c3, cm] = PAL(), B = css('--s1');   // continuous transition = series blue
  const regions = [{ x0: 0, x1: 1, color: css('--A'), alpha: .09, label: 'פאזה מסודרת', short: 'מסודרת', y: 0.55 },
                   { x0: 1, x1: 2.2, color: B, alpha: .06, label: 'פאזה מופרעת', short: 'מופרעת', y: 0.55 }];
  const W = D.wide || {};
  const base = [];
  if (W.bcc) base.push({ name: 'רציף: פליז β (bcc)', x: W.bcc.T.map(t => t / 6.3544), y: W.bcc.psi, color: B, width: 2.5, points: true });
  else if (D.bcc) { const s = D.bcc['16'] || Object.values(D.bcc).pop(); base.push({ name: 'רציף: פליז β (bcc)', x: s.T.map(t => t / 6.3544), y: s.psi, color: B, width: 2.5, points: true }); }
  const F = W.fcc_heat || (D.fcc_heat && (D.fcc_heat['12'] || Object.values(D.fcc_heat).pop()));
  if (F) base.push({ name: 'חד: Cu₃Au (fcc)', x: F.T.map(t => t / 1.81), y: F.psi, color: c2, width: 2.5, points: true });
  const ch1 = new Chart(root.querySelector('.hero1'), { x: 'T / Tc', y: 'ψ  (פרמטר סדר)', xr: [0, 2], yr: [0, 1.05], title: 'פרמטר הסדר: כמה מסודרת הסגסוגת' });
  const cC = [], nrm = a => { const m = Math.max(...a); return a.map(v => v / m); };
  const Cb = W.bcc || (D.bcc && (D.bcc['16'] || Object.values(D.bcc).pop()));
  if (Cb) cC.push({ name: 'רציף: פליז β', x: Cb.T.map(t => t / 6.3544), y: nrm(Cb.C), color: B, width: 2.5, points: true });
  if (F) cC.push({ name: 'חד: Cu₃Au', x: F.T.map(t => t / 1.81), y: nrm(F.C), color: c2, width: 2.5, points: true });
  const ch2 = new Chart(root.querySelector('.hero2'), { x: 'T / Tc', y: 'C / C_max', xr: [0, 2], yr: [0, 1.08], title: 'חום סגולי (מנורמל לשיא): השיא מסמן את המעבר' });
  ch2.set(cC, { regions, vlines: [{ x: 1, label: 'Tc' }], legend: 'tl' });
  const same = () => { const p = lab.p; return p.J2 === 0 && p.J1 > 0 && ((p.lattice === 'bcc' && Math.abs(p.xA - .5) < .02) || (p.lattice === 'fcc' && Math.abs(p.xA - .25) < .02)); };
  const draw = (m) => {
    const ser = base.slice();
    if (m && same()) ser.push({ x: [m.T / lab.tc()], y: [m.psi], color: c3, points: true, line: false, r: 8 });
    ch1.set(ser, { regions, vlines: [{ x: 1, label: 'Tc' }], legend: 'bl' });   // bottom-left corner is empty (ordered phase, psi = 1 is at the top)
  };
  draw(null);
  heroSnap(root, ch1);
  let last = 0;
  lab.listen(m => { const now = performance.now(); if (now - last < 150) return; last = now;
    if (!root.isConnected) return; draw(m);
    const hn = root.querySelector('.hero-now'), dk = root.querySelector('.hero-keys .dotkey');
    if (hn) hn.style.display = same() ? '' : 'none'; if (dk) dk.innerHTML = same() ? '<i class="dot"></i><b>הנקודה הירוקה</b> = המצב של הסימולציה החיה כרגע' : '<i class="dot"></i>המצב של הסימולציה החיה מופיע ב<b>מפת המעבר</b> שליד הסימולציה';
    if (!same()) return;
    root.querySelector('.hnow').textContent = `T/Tc = ${(m.T / lab.tc()).toFixed(2)},  ψ = ${m.psi.toFixed(2)} — ${m.T < lab.tc() ? 'מתחת למעבר' : 'מעל המעבר'}`; });
}

// ---------------------------------------------------------------- critical slowing down (autocorrelation time vs T)
function acSetup(root) {
  const A = R().autocorr, el = root.querySelector('.ac1'); if (!el) return;
  if (!A) { noData(root, '.ac1'); root.querySelector('.actext').textContent = ''; return; }
  const [c0, c1, c2] = PAL(), cols = [c0, c2, c1];
  const ser = A.runs.map((r, i) => ({ name: `L=${r.L}`, x: r.f, y: r.tau_psi, color: cols[i % 3], points: true }));
  const top = Math.max(...A.runs.flatMap(r => r.tau_psi)) * 1.1;
  chartIn(root, '.ac1', { x: 'T / Tc', y: 'τ (MCS)', yr: [0, top], title: 'זמן האוטוקורלציה של ψ (סריג ריבועי, דינמיקת Kawasaki)' }, ser, { vlines: [{ x: 1, label: 'Tc' }], legend: 'tl' });
  const pk = A.runs.map(r => { const k = r.tau_psi.indexOf(Math.max(...r.tau_psi)); return { L: r.L, f: r.f[k], t: r.tau_psi[k], far: r.tau_psi[r.f.length - 1] }; });
  const a = pk[0], b = pk[pk.length - 1];
  const z = pk.length > 1 ? Math.log(b.t / a.t) / Math.log(b.L / a.L) : NaN;
  root.querySelector('.actext').innerHTML = pk.map(p => `ב-L=${p.L} השיא הוא <span class="ltr">τ ≈ ${Math.round(p.t)} MCS</span> ליד <span class="ltr">T/T<sub>c</sub> = ${p.f}</span>, לעומת <span class="ltr">τ ≈ ${p.far.toFixed(0)}</span> הרחק מעליו.`).join(' ') +
    (isFinite(z) ? ` הגדלת הסריג פי ${b.L / a.L} הגדילה את השיא פי ${(b.t / a.t).toFixed(1)}, כלומר <span class="ltr">τ ∝ L<sup>z</sup></span> עם <span class="ltr">z ≈ ${z.toFixed(1)}</span>. זו הערכה גסה משני גדלים בלבד, ונמוכה מ-z ≈ 2.2 המוכר לדינמיקה מקומית של פרמטר סדר לא-שמור. סביר שבסריגים קטנים כאלה עוד לא רואים את הסקיילינג המלא, ולכן לא כדאי לייחס למספר הזה משקל רב.` : '') +
    ' מתחת למעבר τ עולה שוב (בקור החלפות מתקבלות לעיתים רחוקות, והדינמיקה איטית מסיבה אחרת).' +
    ' <b>המשמעות:</b> ליד T<sub>c</sub> אותה ריצה נותנת הרבה פחות דגימות בלתי-תלויות, ולכן פסי השגיאה רחבים יותר דווקא שם.';
}

// ---------------------------------------------------------------- zoom into the transition region
function zoomHTML() {
  return `<div class="zoom card">
    <div class="hero-head"><h2>זום לקרבת המעבר <span class="pill data">GPU</span></h2>
      <div class="seg zsel"><button data-v="bcc" class="on">פליז β – רציף</button><button data-v="fcc">Cu₃Au – חד</button></div></div>
    <p class="cap zsrc"></p>
    <div class="charts">
      <div class="chartbox tall"><canvas class="z1"></canvas></div>
      <div class="chartbox tall"><canvas class="z2"></canvas></div>
      <div class="chartbox tall"><canvas class="z3"></canvas></div>
      <div class="chartbox tall"><canvas class="z4"></canvas></div>
    </div>
    <div class="zread grid2" style="margin-top:12px"></div>
  </div>`;
}
function zoomSetup(root) {
  const D = R(), [c0, c1, c2, c3, cm] = PAL(), B = css('--s1');   // continuous transition = series blue
  const H = D.hi || {};
  const pick = (hi, fb) => hi || fb;
  const SYS = {
    bcc: { Tc: 6.3544, heat: pick(H.bcc, D.bcc && (D.bcc['16'] || Object.values(D.bcc).pop())), cool: null, name: 'פליז β (bcc)' },
    fcc: { Tc: 1.81, heat: pick(H.fcc_heat, D.fcc_heat && D.fcc_heat['12']), cool: pick(H.fcc_cool, D.fcc_cool && D.fcc_cool['12']), name: 'Cu₃Au (fcc)' },
  };
  const ch = ['.z1', '.z2', '.z3', '.z4'].map(q => new Chart(root.querySelector(q), {}));
  const argmaxA = a => a.reduce((b, v, i) => v > a[b] ? i : b, 0);
  const show = k => {
    const S = SYS[k], h = S.heat, c = S.cool; if (!h) { root.querySelector('.zread').innerHTML = '<p class="cap">נתונים בריצה.</p>'; return; }
    const t = h.T.map(T => T / S.Tc), vl = [{ x: 1, label: 'Tc' }];
    root.querySelector('.zsrc').textContent = `${S.name}, סריג של ${h.N.toLocaleString('en')} אטומים, ${h.replicas} רפליקות בלתי תלויות × ${h.samples} מדידות בכל טמפרטורה. הפס הצבעוני = אי-ודאות סטטיסטית (±1σ).`;
    const reg = [{ x0: 0, x1: 1, color: css('--A'), alpha: .07 }, { x0: 1, x1: 3, color: B, alpha: .05 }];
    // 1: order parameter (+ hysteresis loop)
    const s1 = [];
    if (c) s1.push({ x: t, y: h.psi, y2: c.psi, color: c2, alpha: .14 });
    s1.push({ name: c ? 'חימום ↑' : undefined, x: t, y: h.psi, err: h.psi_err, color: c ? c2 : B, points: true });
    if (c) s1.push({ name: 'קירור ↓', x: t, y: c.psi, err: c.psi_err, color: c0, points: true });
    ch[0].opt = { x: 'T / Tc', y: 'ψ', yr: [0, 1.02], title: 'פרמטר הסדר' };
    ch[0].set(s1, { regions: reg, vlines: vl, legend: 'bl' });
    // 2: energy (+ loop)
    const s2 = [];
    if (c) s2.push({ x: t, y: h.e, y2: c.e, color: c2, alpha: .14 });
    s2.push({ name: c ? 'חימום ↑' : undefined, x: t, y: h.e, err: h.e_err, color: c ? c2 : B, points: true });
    if (c) s2.push({ name: 'קירור ↓', x: t, y: c.e, err: c.e_err, color: c0, points: true });
    ch[1].opt = { x: 'T / Tc', y: 'e / J', title: 'אנרגיה לאתר' };
    ch[1].set(s2, { regions: reg, vlines: vl, legend: 'tl' });
    // 3: specific heat = energy fluctuations
    const s3 = [{ name: c ? 'חימום ↑' : undefined, x: t, y: h.C, err: h.C_err, color: c ? c2 : B, points: true }];
    if (c) s3.push({ name: 'קירור ↓', x: t, y: c.C, err: c.C_err, color: c0, points: true });
    ch[2].opt = { x: 'T / Tc', y: 'C / k_B', title: 'חום סגולי = תנודות האנרגיה' };
    ch[2].set(s3, { regions: reg, vlines: vl, legend: 'tl' });
    // 4: susceptibility = order-parameter fluctuations
    const s4 = [{ name: c ? 'חימום ↑' : undefined, x: t, y: h.chi, err: h.chi_err, color: c ? c2 : B, points: true }];
    if (c) s4.push({ name: 'קירור ↓', x: t, y: c.chi, err: c.chi_err, color: c0, points: true });
    ch[3].opt = { x: 'T / Tc', y: 'χ', title: 'סוספטיביליות = תנודות הסדר' };
    ch[3].set(s4, { regions: reg, vlines: vl, legend: 'tl' });

    // ---- "what do we see" – numbers taken from the data shown
    const kC = argmaxA(h.C), kX = argmaxA(h.chi);
    let html;
    if (!c) {
      const sdMax = Math.max(...h.psi_sd), sdFar = h.psi_sd[0];
      html = `<div class="callout"><b>מה רואים – מעבר רציף</b>
        <ul><li>ψ יורד <b>ברציפות</b>: אין קפיצה, והפס הסטטיסטי צר – הירידה אמיתית ולא רעש.</li>
        <li>החום הסגולי והסוספטיביליות מגיעים לשיא ב-T/Tc = ${t[kC].toFixed(3)} ו-${t[kX].toFixed(3)}. השיא <b>הוא</b> התנודות: סטיית התקן של ψ גדלה פי ${(sdMax / sdFar).toFixed(1)} לעומת קצה החלון.</li>
        <li>אין היסטרזיס: חימום מסדר ושיווי משקל ממצב אקראי נותנים אותה עקומה (פרק 4).</li></ul></div>
        <div class="callout warn"><b>למה השיא לא "אינסופי" ולמה הוא קצת מוזז?</b>
        בסריג סופי אזורים מסודרים לא יכולים לגדול מעבר לגודל הסריג, ולכן ההתבדרות "מעוגלת" לשיא סופי, והשיא נמצא מעט מעל T<sub>c</sub> של סריג אינסופי. בסריגים גדולים יותר השיא גבוה וצר יותר (הגרפים למטה). זה <b>אפקט גודל-סופי</b>, לא שגיאה.</div>`;
    } else {
      const jump = Math.max(...h.e.slice(1).map((v, i) => v - h.e[i])), kJ = h.e.slice(1).map((v, i) => v - h.e[i]).indexOf(jump);
      // loop = where heating and cooling energies differ by more than noise AND by a sizeable fraction of the jump
      // (small low-T differences come from anti-phase boundaries, not from hysteresis)
      const gap = h.e.map((v, i) => Math.abs(c.e[i] - v)), thr = h.e.map((_, i) => Math.max(3 * Math.hypot(h.e_err[i], c.e_err[i]), 0.15 * jump));
      const open = t.filter((_, i) => gap[i] > thr[i]);
      const lo = open.length ? Math.min(...open) : NaN, hi = open.length ? Math.max(...open) : NaN;
      html = `<div class="callout"><b>מה רואים – מעבר מסדר ראשון</b>
        <ul><li>בחימום ψ והאנרגיה <b>קופצים</b> בין T/Tc = ${t[kJ].toFixed(3)} ל-${t[kJ + 1].toFixed(3)}: האנרגיה עולה ב-${jump.toFixed(3)} J לאתר בצעד טמפרטורה אחד. זה <b>החום הכמוס</b>.</li>
        <li>החום הסגולי הוא <b>שיא צר וגבוה</b> במקום הקפיצה (שם המערכת "בולעת" חום בלי להתחמם).</li>
        <li>עקומות החימום והקירור <b>נפרדות</b> בטווח T/Tc ≈ ${isFinite(lo) ? lo.toFixed(3) + '–' + hi.toFixed(3) : '–'} (האזור המוצלל): <b>לולאת היסטרזיס</b>.</li></ul></div>
        <div class="callout warn"><b>מה זה היסטרזיס, ולמה הוא קורה?</b>
        במעבר מסדר ראשון יש לאנרגיה החופשית <b>שני מינימומים</b> (פרק 6), ובין שתי הפאזות יש <b>מחסום</b>: כדי לעבור, צריך ליצור "גרעין" של הפאזה החדשה, ולגרעין יש ממשק שעולה אנרגיה.
        <ul><li><b>חימום ↑:</b> הסגסוגת נשארת מסודרת גם מעט מעל T<sub>c</sub> (<b>חימום-על</b>) עד שגרעין של אי-סדר מצליח להיווצר.</li>
        <li><b>קירור ↓:</b> היא נשארת מופרעת גם מתחת ל-T<sub>c</sub> (<b>קירור-על</b>) עד שגרעין מסודר נוצר.</li>
        <li>הפאזה ה"תקועה" נקראת <b>מטא-יציבה</b>. רוחב הלולאה תלוי בקצב השינוי ובגודל הדגימה: לולאה קיימת כי המחסום אמיתי, אבל רוחבה המדויק אינו תכונה תרמודינמית.</li>
        <li>במעבר רציף <b>אין</b> מחסום (מינימום אחד שזז), ולכן אין לולאה – וזה אחד המבחנים הפשוטים ביותר לסוג המעבר.</li></ul></div>
        <div class="callout"><b>למה בקירור ψ נשאר נמוך גם ב-T נמוך, אבל האנרגיה כמעט זהה?</b>
        בקירור נוצרים כמה תחומים של 4 הווריאנטים, וגבולות ביניהם כמעט "חינמיים" במודל שכנים-ראשונים. האנרגיה נקבעת מקומית (כמעט מושלמת), אבל ψ מתמצע על כל הסריג ויוצא נמוך. לכן ללולאה עדיף להסתכל על <b>האנרגיה</b>.
        מאותה סיבה <b>χ בקירור גבוה מתחת ל-T<sub>c</sub></b>: כל רפליקה נתקעה בתצורת תחומים אחרת, ולכן ψ שונה מאוד בין רפליקות. זו לא תנודה תרמית אלא "זיכרון" של תהליך הקירור – דוגמה לכך שמדד סטטיסטי נכון רק בשיווי משקל.</div>`;
    }
    root.querySelector('.zread').innerHTML = html;
  };
  root.querySelector('.zsel').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    root.querySelectorAll('.zsel button').forEach(x => x.classList.toggle('on', x === b)); show(b.dataset.v); });
  show('bcc');
}

// ---------------------------------------------------------------------------- film strip (chapter 2)
// Equilibrium snapshots from the GPU (research/snapshots.py). Each pixel = which of the two
// checkerboard arrangements that site agrees with: one colour = ordered region.
const STRIP_TXT = { 0.5: 'סדר כמעט מושלם; פגמים בודדים', 0.9: 'פגמים ואיים קטנים בתוך הסדר', 0.97: 'צבע אחד שולט, עם "חורים" גדולים',
  1: 'ב-T<sub>c</sub>: כתמים בכל הגדלים (פרקטל)', 1.05: 'אין צבע ששולט; כתמים בגודל בינוני', 2: 'ערבוב אקראי' };
function stripHTML(compact = false) {
  if (compact) return `<div class="strip-compact"><p class="cap"><b>כך נראה המעבר:</b> שש תמונות משיווי משקל (GPU), מקר (מימין) לחם (משמאל). צבע אחד = אזור מסודר; שני צבעים מעורבבים = אי-סדר. לחצו על תמונה כדי להריץ את הסימולציה באותה טמפרטורה.</p>
  <div class="strip"></div><p class="cap stripcap"></p></div>`;
  return `<h2>איך זה נראה באמת <span class="pill data">GPU</span></h2>
  <p>שש תמונות משיווי משקל של אותה סגסוגת, מהקרה ביותר (מימין) לחמה ביותר (משמאל). <b>כל פיקסל צבוע לפי איזה מבין שני סידורי "לוח השחמט" הוא מתאים</b>:
  אזור בצבע אחד הוא אזור מסודר, ושני צבעים מעורבבים הם אי-סדר. לחצו על תמונה כדי להריץ את הסימולציה החיה באותה טמפרטורה.</p>
  <div class="strip"></div>
  <p class="cap stripcap"></p>`;
}
// draw one GPU snapshot (staggered bits) into a canvas, in the domain colours of the current look
function snapCanvas(fr, L, cv = document.createElement('canvas')) {
  const raw = atob(fr.bits), col = [PALETTE.dom[0], PALETTE.dom[1]]; cv.width = cv.height = L;
  const img = cv.getContext('2d').createImageData(L, L);
  for (let n = 0; n < L * L; n++) {
    const bit = (raw.charCodeAt(n >> 3) >> (7 - (n & 7))) & 1, c = col[bit];
    img.data.set([c[0], c[1], c[2], 255], 4 * n);
  }
  cv.getContext('2d').putImageData(img, 0, 0);
  return cv;
}
// hover on the order-parameter graph: show the lattice at that T/Tc (dense GPU snapshots, square lattice)
function heroSnap(root, ch) {
  const S = R().snapshots_dense || R().snapshots, box = root.querySelector('.hsnap'), cvs = ch && ch.cv;
  if (!S || !box || !cvs) { const h = root.querySelector('.hsnaphint'); if (h) h.hidden = true; return; }
  const pic = box.querySelector('canvas'), lab = box.querySelector('small');
  let shown = -1;
  const hide = () => { box.hidden = true; shown = -1; };
  cvs.addEventListener('mouseleave', hide);
  cvs.addEventListener('mousemove', e => {
    const r = cvs.getBoundingClientRect(), px = e.clientX - r.left, f = ch.xAt(px);
    if (f == null) return hide();
    let k = 0; S.frames.forEach((fr, i) => { if (Math.abs(fr.f - f) < Math.abs(S.frames[k].f - f)) k = i; });
    if (k !== shown) { shown = k; const fr = S.frames[k]; snapCanvas(fr, S.L, pic);
      lab.innerHTML = `<span class="ltr">T/T<sub>c</sub> = ${fr.f}, ψ = ${fr.psi.toFixed(2)}</span><br>סריג ריבועי ${S.L}×${S.L} (GPU)`; }
    box.hidden = false;
    box.style.left = (px > r.width / 2 ? Math.max(4, px - 150) : Math.min(r.width - 142, px + 14)) + 'px';
  });
}
function stripSetup(root, lab) {
  const box = root.querySelector('.strip'), S = R().snapshots; if (!box) return;
  if (!S) { box.innerHTML = '<div class="cap">התמונות עדיין מחושבות על ה-GPU.</div>'; return; }
  for (const fr of S.frames) {
    const cv = snapCanvas(fr, S.L);
    const fig = document.createElement('figure');
    fig.title = 'לחצו כדי להריץ את הסימולציה בטמפרטורה הזו';
    fig.className = 'frame' + (fr.f < 1 ? ' below' : fr.f > 1 ? ' above' : ' at');
    fig.innerHTML = `<figcaption><b class="ltr">T/T<sub>c</sub> = ${fr.f}</b><span class="ltr">ψ = ${fr.psi.toFixed(2)}</span></figcaption><small>${STRIP_TXT[fr.f] || ''}</small>`;
    fig.prepend(cv);
    fig.onclick = () => { lab.setT(fr.f * lab.tc(), true); lab.clickSeg('tab', 'time'); lab.run(); lab.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); };
    box.appendChild(fig);
  }
  root.querySelector('.stripcap').innerHTML = `סריג ${S.L}×${S.L} (${S.L * S.L} אטומים), דינמיקת Kawasaki על ה-GPU. מתחת ל-T<sub>c</sub> ההתחלה מסודרת ומעליה אקראית, כדי שלא יישארו תחומים "מההתחלה".
  מכל טמפרטורה נבחרה הרפליקה עם ψ החציוני מתוך 16, כלומר תמונה <b>טיפוסית</b> ולא מקרית.
  שימו לב למעבר בין 0.97 ל-1.05: הטמפרטורה זזה רק ב-8%, אבל הצבע ששולט נעלם. <b>למה לא תמונות עוד יותר קרובות ל-T<sub>c</sub>?</b>
  שם אורך הקורלציה גדול מהסריג עצמו, וסריג סופי נראה מסודר משני הצדדים. זה אפקט גודל-סופי, לא פיזיקה של חומר אמיתי (ניסינו: בסריג 64 ב-1.01 T<sub>c</sub> יצא ψ ≈ 0.6).`;
}

// ---------------------------------------------------------------------------- entropy (chapter 4)
function entropyHTML() {
  return `<h2>עדות 4: האנטרופיה <span class="pill data">GPU</span></h2>
  <div class="charts"><div class="chartbox tall"><canvas class="gS"></canvas></div><div class="card entxt"></div></div>
  <p class="cap">האנטרופיה לאתר, מחושבת מהאנרגיה הנמדדת: <span class="ltr">dS = dE / T</span>, מסוכם מהטמפרטורה הנמוכה ביותר כלפי מעלה (k<sub>B</sub> = 1).
  מחולקת באנטרופיית הערבוב האידאלית, כך ש-1 = ערבוב אקראי מלא.</p>`;
}
function entropySetup(root) {
  const E = R().entropy, [c0, , c2, , cm] = PAL();
  if (!E || !E.bcc) { noData(root, '.gS'); return; }
  const Tc = { bcc: 6.3544, fcc: 1.81 }, ser = [];
  for (const [k, name, color] of [['bcc', 'פליז β (רציף)', c0], ['fcc', 'Cu₃Au (חד)', c2]]) {
    const e = E[k]; if (!e) continue;
    ser.push({ name, x: e.T.map(t => t / Tc[k]), y: e.S.map(v => v / e.S_mix), color, points: true, width: 2.2 });
  }
  ser.push({ name: 'ערבוב אקראי', x: [0, 1.6], y: [1, 1], color: cm, dash: [6, 4], width: 1.5 });
  chartIn(root, '.gS', { x: 'T / Tc', y: 'S / S_mix', yr: [0, 1.1], xr: [0, 1.6] }, ser, { vlines: [{ x: 1, label: 'Tc' }], legend: 'br' });
  const pct = e => { const v = 100 * (e.S_inf / e.S_mix - 1); return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2); };
  const b = E.bcc, f = E.fcc;
  let h = `<p><b class="ltr">T → 0</b>: <span class="ltr">S = 0</span>. סידור מושלם הוא מצב אחד בלבד.</p>
    <p><b class="ltr">T → ∞</b>: S חייבת להגיע לאנטרופיית הערבוב <span class="ltr">−[x ln x + (1−x) ln(1−x)]</span>.
    פליז β: <span class="ltr">${b.S_inf.toFixed(4)}</span> מול <span class="ltr">ln 2 = ${b.S_mix.toFixed(4)}</span> (<span class="ltr">${pct(b)}%</span>).`;
  if (f) h += ` Cu₃Au: <span class="ltr">${f.S_inf.toFixed(4)}</span> מול <span class="ltr">${f.S_mix.toFixed(4)}</span> (<span class="ltr">${pct(f)}%</span>).`;
  h += `</p><p class="cap">זו בדיקה חזקה של כל עקומת האנרגיה: אין בה שום פרמטר מותאם. מעבר לטמפרטורה הגבוהה ביותר שנמדדה, את ההמשך עד אינסוף משלים טור טמפרטורה-גבוהה. הוא תורם ${b.tail.toFixed(3)} בפליז${f ? ` ו-${f.tail.toFixed(3)} ב-Cu₃Au (כ-${Math.round(100 * f.tail / f.S_mix)}% מהסכום: שם הסריקה נעצרה ב-<span class="ltr">1.5 T<sub>c</sub></span> בלבד, ולכן ההתאמה שם חלשה יותר)` : ''}.</p>`;
  if (f) { const m = f.max_step;
    h += `<div class="callout"><b>מה ההבדל?</b> בפליז האנטרופיה עולה ברציפות, והעלייה רק תלולה ליד T<sub>c</sub>. ב-Cu₃Au היא <b>קופצת</b>:
    בין T=${m.T1.toFixed(2)} ל-${m.T2.toFixed(2)} נוספים <span class="ltr">ΔS ≈ ${m.dS.toFixed(3)}</span> (כ-${Math.round(100 * m.dS / f.S_mix)}% מכל אנטרופיית הערבוב) בצעד אחד.
    זה <b>החום הכמוס</b>: <span class="ltr">L = T<sub>c</sub> ΔS</span>.</div>`; }
  else h += `<div class="cap">נתוני Cu₃Au בכל טווח הטמפרטורות עדיין רצים על ה-GPU.</div>`;
  root.querySelector('.entxt').innerHTML = h;
}

// ---------------------------------------------------------------------------- measured landscape (chapter 6)
function landscapeHTML() {
  return `<h2>ועכשיו מהסימולציה: F(ψ) נמדד <span class="pill data">GPU</span></h2>
  <p>את הצורה של לנדאו אפשר <b>למדוד</b>. סופרים כמה זמן הסגסוגת מבלה בכל ערך של ψ, ואז
  <span class="ltr">F(ψ) = −k<sub>B</sub>T ln P(ψ)</span>: ערך ψ שכיח = בור, ערך נדיר = גבעה.</p>
  <div class="card">
    <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
      <div class="seg lsys"><button data-v="bcc" class="on">פליז β (B2)</button><button data-v="fcc">Cu₃Au (L1₂)</button></div>
      <div class="sl" style="flex:1;min-width:220px"><span>טמפרטורה</span><input type="range" class="lsT" min="0" max="1" step="1" value="0"><output class="olsT"></output></div>
    </div>
    <div class="charts" style="margin-top:8px"><div class="chartbox tall"><canvas class="lsF"></canvas></div><div class="lsverdict"></div></div>
    <p class="cap lscap"></p>
  </div>`;
}
function landscapeSetup(root) {
  const D = R().landscape, sl = root.querySelector('.lsT');
  if (!D || !(D.bcc || D.fcc)) { root.querySelector('.lsys').closest('.card').innerHTML = '<div class="cap" style="padding:12px">המדידה של F(ψ) עדיין רצה על ה-GPU.</div>'; return; }
  const Tc = { bcc: 6.3544, fcc: 1.81 };
  let sys = D.bcc ? 'bcc' : 'fcc';
  if (!D.fcc) root.querySelector('.lsys button[data-v=fcc]').disabled = true;
  const c = new Chart(root.querySelector('.lsF'), { x: 'ψ  (פרמטר סדר)', y: 'F(ψ) / kT', xr: [0, 1] });
  const YMAX = 6;   // k_B T: deeper than this is too rare to measure reliably
  const draw = () => {
    const d = D[sys], row = d.rows[+sl.value], [c0, , c2, c3] = PAL();
    const f = row.T / Tc[sys], near = Math.abs(f - 1) < 0.03;
    root.querySelector('.olsT').innerHTML = `<span class="ltr">T/T<sub>c</sub> = ${f.toFixed(3)}</span>`;
    const y = row.F.map(v => v == null || v / row.T > YMAX ? null : v / row.T);
    const ph = row.phases || [];
    c.set([{ x: d.psi, y, color: sys === 'bcc' ? c0 : c2, points: true, width: 2.5 },
           { x: ph.map(q => d.psi[q.i]), y: ph.map(q => y[q.i]), color: c3, points: true, line: false, r: 7 }], { yr: [0, YMAX] });
    const pct = w => `<span class="ltr">${Math.round(100 * w)}%</span>`;
    let v;
    if (ph.length === 2) {
      const [dis, ord] = ph;
      v = `<div class="callout"><b>שני בורות: שתי הפאזות מתקיימות יחד.</b>
        בור האי-סדר (ψ ≈ ${dis.psi.toFixed(2)}) מחזיק ${pct(dis.w)} מהזמן, ובור הסדר (ψ ≈ ${ord.psi.toFixed(2)}) מחזיק ${pct(ord.w)}.
        ביניהם <b>מחסום</b> של <span class="ltr">ΔF ≈ ${row.barrier_kT.toFixed(1)} k<sub>B</sub>T</span>:
        מצבי הביניים נדירים פי <span class="ltr">e<sup>${row.barrier_kT.toFixed(1)}</sup> ≈ ${Math.exp(row.barrier_kT).toFixed(1)}</span> מתחתית הבור.
        ${Math.abs(dis.w - ord.w) < 0.15 ? 'הבורות כמעט שווים: זו <b>טמפרטורת המעבר של הסריג הזה</b>.' : (dis.w > ord.w ? 'בור האי-סדר עמוק יותר: אנחנו מעט מעל המעבר.' : 'בור הסדר עמוק יותר: אנחנו מעט מתחת למעבר.')}
        המחסום הוא מה שמחזיק את המערכת בפאזה הישנה כשמחממים או מקררים: <b>זה ההיסטרזיס</b>.
        ומה שאין כאן: מצב שבו הבור פשוט זז ברציפות. הסדר "קופץ" מבור לבור, וזה מעבר <b>חד</b>.</div>`;
    } else {
      const m = ph[0] || { psi: 0 };
      // brass: no second phase to split from, so the side is set by T (at Tc the well is half-way)
      const side = sys === 'bcc' ? (Math.abs(f - 1) < 0.005 ? null : f < 1 ? 'מסודרת' : 'מופרעת')
                                 : (m.psi > (row.cut ?? 0.5) ? 'מסודרת' : 'מופרעת');
      v = `<div class="callout"><b>בור אחד</b>, ב-ψ ≈ ${m.psi.toFixed(2)}: ${side ? `הפאזה ה${side} לבדה.` : 'בדיוק ב-T<sub>c</sub> הבור באמצע הדרך בין סדר לאי-סדר.'} `
        + (sys === 'bcc'
          ? `כשמשנים את הטמפרטורה הבור <b>זז ברציפות</b> לעבר ψ = 0, ואין מחסום לעבור: לכן אין היסטרזיס, וזה מעבר <b>רציף</b>.
             ${near ? 'כאן, ליד T<sub>c</sub>, הבור רחב ושטוח: המערכת נעה בקלות על פני טווח רחב של ψ. אלה בדיוק <b>התנודות הגדולות</b> של מעבר רציף.' : 'הזיזו את הטמפרטורה לעבר T<sub>c</sub> וראו איך הבור מתרחב ונעשה שטוח.'}`
          : `ב-Cu₃Au רחוק מהמעבר יש רק פאזה אחת. הזיזו את הטמפרטורה לעבר <span class="ltr">T/T<sub>c</sub> ≈ 1.01–1.02</span> כדי לראות את שני הבורות.`)
        + `</div>`;
      if (sys === 'fcc' && m.sub > 1) v += `<p class="cap"><b>למה הבור המסודר "מחורץ"?</b> בתוך הפאזה המסודרת יש ${m.sub} תת-בורות: מצבים עם <b>גבולות אנטי-פאזה</b> בין תחומים. במודל עם שכנים ראשונים בלבד חלק מהגבולות האלה לא עולים אנרגיה, ולכן הסריג נודד ביניהם. ב-Cu₃Au האמיתי השכנים השניים נותנים להם מחיר קטן (ראו "מה חסר").</p>`;
    }
    const st = row.status || (row.agree ? 'ok' : 'barrier');
    v += `<p class="cap"><b>${st === 'ok' ? '✓' : '⚠'} בדיקת ארגודיות:</b> חצי מהרפליקות התחילו מסודרות וחצי אקראיות.
      חלק הזמן בפאזה המסודרת: <span class="ltr">${row.frac_ord_start.toFixed(2)}</span> (התחלה מסודרת) מול <span class="ltr">${row.frac_rnd_start.toFixed(2)}</span> (התחלה אקראית). `
      + (st === 'ok' ? 'שתי הקבוצות הגיעו לאותה התפלגות, ולכן הצורה אמינה.'
        : st === 'barrier' ? `<b>חלק מההתחלות האקראיות נשארו מופרעות</b> לאורך כל הריצה (${(row.sweeps || d.sweeps).toLocaleString()} צעדים), למרות שהפאזה המסודרת יציבה כאן: זה <b>קירור-על</b>, ועדות ישירה למחסום. הגרף מציג רק את ההתחלות המסודרות.`
        : `שתי הקבוצות נמצאות בפאזה המסודרת, אבל ההתחלות האקראיות יצרו <b>תחומים אנטי-פאזה</b> שמורידים את ψ, ולא הספיקו להעלים אותם. זו מלכודת קינטית בתוך הפאזה המסודרת, לא המחסום בין הפאזות. הגרף מציג רק את ההתחלות המסודרות.`) + `</p>`;
    root.querySelector('.lsverdict').innerHTML = v;
  };
  const pick = k => {
    sys = k; const d = D[k]; sl.max = d.rows.length - 1;
    sl.value = argmax(d.rows.map(r => -Math.abs(r.T / Tc[k] - 1)));      // start at the row closest to Tc
    root.querySelectorAll('.lsys button').forEach(b => b.classList.toggle('on', b.dataset.v === k));
    root.querySelector('.lscap').innerHTML = `${k === 'bcc' ? 'פליז β' : 'Cu₃Au'}: סריג ${d.L} (${d.N} אטומים), ${d.rows.length} טמפרטורות, 1,024 רפליקות ו-${d.sweeps.toLocaleString()} צעדי MC לכל טמפרטורה.
      ψ הוא גודל (תמיד ≥ 0), ולכן בסריג סופי הבור של האי-סדר יושב מעט מעל 0: תנודות אקראיות של הריכוזים בתתי-הסריג, בגודל ‎~1/√N.`;
    draw();
  };
  sl.oninput = draw;
  root.querySelector('.lsys').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) pick(b.dataset.v); });
  pick(sys);
}

// the single simulation window of the page that is on screen
function labSlot() { return document.querySelector('#main .labslot'); }

const SECTIONS = [
// ============================================================================ 0
{ id: 'intro', tq: 'מה זה מעבר פאזה, ואיך רואים אותו?', group: 'פתיחה', title: 'מעבר הפאזה במבט אחד',
  preset: { lattice: 'square', L: 96, xA: 0.5, Tr: 0.85, init: 'ordered', color: 'phase', tab: 'time', autorun: true, band: true, task: "גררו את הטמפרטורה לאט לכיוון T<sub>c</sub>: איים אפורים של אי-סדר מופיעים בתוך הסדר, גדלים, ומעל T<sub>c</sub> משתלטים. כתום וצהוב הם שני סידורי השחמט האפשריים." },
  html: () => `
  <div class="kicker">פרק 0 · פתיחה</div>
  <h1>מעבר פאזה: כשסגסוגת מאבדת את הסדר</h1>
  <p class="lead">כשמחממים פליז (נחושת+אבץ) מעל ‎~740 K האטומים מאבדים את הסדר שלהם – בלי להתיך, בלי לשנות צורה – <b>בהדרגה</b>.
  ב-Cu₃Au אותו דבר קורה ב-‎~663 K, אבל <b>בבת אחת</b>. זה הנושא של הכלי: <b>מעבר הפאזה</b> – איפה הוא קורה, האם הוא חד או חלק, מה קורה לתנודות לידו, ולמה.
  הכול יוצא ממודל אחד פשוט: <b>מודל איזינג</b> + <b>מונטה קרלו</b>.</p>
  <div class="usemode" role="group" aria-label="איך להשתמש בכלי">
    <span class="umlabel">איך להשתמש בכלי:</span>
    <button class="btn small" data-use="forge">ללמוד לבד: עולם הנפחייה (סיפור והישגים)</button>
    <button class="btn small" data-use="classic">ללמוד לבד: מצב קלאסי (מחברת מעבדה)</button>
    <button class="btn small" data-use="lecture">ללמד בכיתה: מצב הרצאה (כתב גדול ותחנות)</button>
  </div>
  <div class="labslot"></div>
  ${heroHTML('שני סוגי מעבר: רציף וחד')}
  ${stripHTML(true)}
  <h2>חמש שאלות על מעבר הפאזה</h2>
  <div class="qgrid">
    <a class="qcard" href="#transition2d"><span class="qn">1</span><b>איפה הוא קורה, ומה משתנה?</b><small>הסדר, האנרגיה, ומה קורה בקור מוחלט ובחום אינסופי · פרק 2</small></a>
    <a class="qcard" href="#order"><span class="qn">2</span><b>חד או חלק?</b><small>קפיצה, חום כמוס, היסטרזיס – פליז מול Cu₃Au · פרק 4</small></a>
    <a class="qcard" href="#fluct"><span class="qn">3</span><b>מה קורה לתנודות ליד T<sub>c</sub>?</b><small>חום סגולי, סוספטיביליות, מעריכים קריטיים · פרק 5</small></a>
    <a class="qcard" href="#landau"><span class="qn">4</span><b>למה מעבר אחד חד והשני רציף?</b><small>לנדאו, שדה ממוצע, תפקיד הממד · פרקים 6–8</small></a>
    <a class="qcard" href="#kinetics"><span class="qn">5</span><b>כמה זמן לוקח לסדר להיווצר?</b><small>תחומים אנטי-פאזה וקצב הגדילה שלהם · פרק 9</small></a>
  </div>
  <details class="deep"><summary>להעמקה: אותו מודל – סגסוגת, מגנט, גז סריג</summary>
  <p>במודל איזינג לכל אתר בסריג יש <b>שני מצבים</b> (σ = ±1) ויש <b>אינטראקציה בין שכנים</b>. המתמטיקה לא "יודעת" מה σ מייצג – לחצו כדי להחליף פירוש:</p>
  <div class="worlds">
    <div class="world on" data-color="species"><b>⚛ סגסוגת</b><small>+1 = Cu, −1 = Zn. J = העדפה כימית. <b>הנושא שלנו.</b></small></div>
    <div class="world" data-color="spin"><b>🧲 מגנט</b><small>+1 = ↑, −1 = ↓. המקור ההיסטורי (1925): מעבר קירי.</small></div>
    <div class="world" data-color="gas"><b>💧 גז סריג</b><small>+1 = מולקולה, −1 = ריק. עיבוי נוזל–גז.</small></div>
    <div class="world" data-color="domain"><b>🎨 תחומים</b><small>צביעה לפי תת-סריג: רואים איזה "לוח שחמט" נבחר בכל אזור.</small></div>
  </div>
  <p class="cap">התוצאות תלויות רק בסריג, בממד ובסימטריה – לא במה ש-σ מייצג. לכן מה שנלמד כאן על מעבר הפאזה בסגסוגות תקף גם למגנטים ולנוזלים באותה מחלקת סימטריה (<b>אוניברסליות</b>, פרק 5).</p>
  </details>
  ${modelBox(MODEL_BOX.base.yes, MODEL_BOX.base.no)}`,
  setup(root, lab) {
    heroSetup(root, lab); stripSetup(root, lab);
    root.querySelectorAll('.world').forEach(w => w.onclick = () => {
      root.querySelectorAll('.world').forEach(x => x.classList.toggle('on', x === w));
      const c = w.dataset.color; lab.clickSeg('color', c);
      if (c === 'spin' && lab.p.L > 24) lab.load({ L: 20, Tr: lab.p.T / lab.tc(), autorun: true });
      if (lab.running === false) lab.run();
    });
  } },

// ============================================================================ 1
{ id: 'model', tq: 'מה קובע את המעבר? התחרות בין אנרגיה (רוצה סדר) לאנטרופיה (רוצה אי-סדר).', group: 'המודל', title: 'סגסוגת כמודל איזינג',
  preset: { lattice: 'square', L: 24, xA: 0.5, Tr: 0.6, init: 'random', color: 'species', tab: 'time', autorun: false , task: "לחצו ⏭ כמה פעמים כדי לראות צעדים בודדים, ואז ▶ הפעל." },
  html: () => `
  <div class="kicker">פרק 1 · המודל</div>
  <h1>מאנרגיות קשר למודל איזינג</h1>
  <p class="lead">לכל זוג שכנים יש אנרגיית קשר: V<sub>AA</sub>, V<sub>BB</sub> או V<sub>AB</sub>. כל מה שמשנה למעבר הוא <b>צירוף אחד</b> שלהן – J.</p>
  <div class="grid2">
    <div class="card">
      <h3 style="margin-top:0">שחקו עם אנרגיות הקשר</h3>
      <div class="ctl" style="border:0;padding:0">
        <div class="sl"><span>V<sub>AA</sub></span><input type="range" class="vAA" min="-2" max="0" step="0.05" value="-1"><output class="oAA"></output></div>
        <div class="sl"><span>V<sub>BB</sub></span><input type="range" class="vBB" min="-2" max="0" step="0.05" value="-1"><output class="oBB"></output></div>
        <div class="sl"><span>V<sub>AB</sub></span><input type="range" class="vAB" min="-2" max="0" step="0.05" value="-1.5"><output class="oAB"></output></div>
      </div>
      <div class="eq">J = (V<sub>AA</sub> + V<sub>BB</sub> − 2V<sub>AB</sub>) / 4 = <b class="oJ"></b></div>
      <div class="callout jverdict"></div>
      <button class="btn primary bapplyJ">החל על הסימולציה ▶</button>
    </div>
    <div class="card">
      <h3 style="margin-top:0">המילון</h3>
      <table class="t">
        <tr><th>מגנט</th><th>סגסוגת</th></tr>
        <tr><td>ספין σ = ±1</td><td>אטום A / B</td></tr>
        <tr><td>J (צימוד)</td><td>העדפה כימית לשכן שונה</td></tr>
        <tr><td>מגנטיזציה</td><td>הרכב x<sub>A</sub> (קבוע!)</td></tr>
        <tr><td>מגנטיזציה מתחלפת</td><td>פרמטר סדר ψ</td></tr>
        <tr><td>שדה h</td><td>פוטנציאל כימי (כאן: ההרכב קבוע)</td></tr>
        <tr><td>היפוך ספין ↑↔↓</td><td>❌ אסור – במקומו <b>שני אטומים מחליפים מקום</b></td></tr>
        <tr><td>T = 0 / T → ∞</td><td>סדר מושלם / פיזור אקראי</td></tr>
      </table>
      <div class="eq">E = J Σ<sub>⟨ij⟩</sub> σ<sub>i</sub>σ<sub>j</sub> + קבוע</div>
      <p class="cap">J &gt; 0: זוג שונה (σσ = −1) מוריד אנרגיה ⇒ <b>סדר</b>. J &lt; 0: זוג זהה עדיף ⇒ <b>הפרדת פאזות</b>.</p>
    </div>
  </div>
  <h2>צעד מונטה קרלו אחד (Kawasaki)</h2>
  <div class="grid2">
    <div>
      <ol>
        <li>בוחרים שני אטומים <b>שונים</b> באקראי.</li>
        <li>מחשבים את שינוי האנרגיה <span class="ltr">ΔE</span> אם יחליפו מקום.</li>
        <li>אם <span class="ltr">ΔE ≤ 0</span> – מחליפים. אחרת מחליפים בהסתברות <span class="ltr">e<sup>−ΔE/k<sub>B</sub>T</sup></span> ("הטלת מטבע").</li>
        <li>חוזרים N פעמים = <b>צעד זמן אחד (MCS)</b>.</li>
      </ol>
      <div class="callout"><b>למה החלפה ולא "היפוך"?</b> במגנט ספין יכול להתהפך. בסגסוגת אטום נחושת לא הופך לאבץ – הם רק מחליפים מקומות. לכן ההרכב נשמר (דינמיקת Kawasaki).</div>
      <p>לחצו <b>"צעד ⏭"</b> בסימולציה כמה פעמים בטמפרטורה נמוכה, ואחר כך <b>"▶ הפעל"</b>.</p>
    </div>
    <div class="labslot"></div>
  </div>
  <h2>אז זו עדיין סימולציית מונטה קרלו של איזינג?</h2>
  <p class="lead"><b>כן – בדיוק.</b> ה"ספין" כאן הוא לא כיוון של מגנט אלא <b>סוג האטום</b> באתר: <span class="ltr">σ = +1</span> פירושו אטום A (נחושת), ו-<span class="ltr">σ = −1</span> פירושו אטום B (אבץ או זהב). לכל אתר עדיין יש בדיוק שתי אפשרויות, והמתמטיקה זהה.</p>
  <table class="t">
    <tr><th>רכיב</th><th>איזינג במגנט</th><th>כאן (סגסוגת)</th></tr>
    <tr><td>המודל</td><td><span class="ltr">H = J Σ σ<sub>i</sub>σ<sub>j</sub></span> על סריג</td><td>אותו המילטוניאן, אותם <span class="ltr">σ = ±1</span> ✔</td></tr>
    <tr><td>המודל הסטטיסטי</td><td>אנסמבל קנוני, <span class="ltr">P ∝ e<sup>−E/k<sub>B</sub>T</sup></span></td><td>זהה ✔</td></tr>
    <tr><td>השיטה</td><td>שרשרת מרקוב (MCMC)</td><td>זהה ✔</td></tr>
    <tr><td>כלל הקבלה</td><td>Metropolis: <span class="ltr">min(1, e<sup>−ΔE/T</sup>)</span></td><td>זהה ✔</td></tr>
    <tr><td>המדידות</td><td>ממוצעים, C, χ, בינדר</td><td>זהה ✔</td></tr>
    <tr><td><b>סוג הצעד</b></td><td>הופכים ספין אחד (Glauber / Metropolis)</td><td><b>מחליפים שני ספינים הפוכים</b> (Kawasaki) – ההרכב נשמר</td></tr>
  </table>
  <div class="grid2">
    <div class="callout good"><b>ההבדל היחיד: סוג הצעד</b>Kawasaki (1966) אינו מודל אחר אלא גרסה סטנדרטית של מונטה קרלו איזינג – <b>"איזינג עם מגנטיזציה שמורה"</b> – שהוצעה בדיוק לסגסוגות. כלל הקבלה הוא עדיין Metropolis ו-detailed balance מתקיים, לכן נדגמת אותה התפלגות בולצמן, רק בהרכב קבוע.</div>
    <div class="callout"><b>למה זה לא "מקלקל" את המעבר?</b>מה שנשמר הוא <b>ההרכב</b> (המגנטיזציה הרגילה). פרמטר הסדר הוא דבר אחר – <b>המגנטיזציה המתחלפת</b> (האם A יושב על תת-הסריג שלו) – והוא חופשי לגמרי להשתנות. לכן המעבר מתרחש באותה טמפרטורה.</div>
  </div>
  <div class="grid2">
    <div class="callout"><b>בלי אינטראקציות (<span class="ltr">J = 0</span>)</b>אין העדפה לשכנים: <b>תמיסה מוצקה אידאלית</b> – המקבילה של פרמגנט אידאלי. אין מעבר בשום טמפרטורה, ψ = 0 תמיד, ואנטרופיית הערבוב היא <span class="ltr">−k<sub>B</sub>[x ln x + (1−x) ln(1−x)]</span>.
      <div style="margin-top:8px"><button class="btn bJ0">נסו: J = 0 ▶</button></div></div>
    <div class="callout"><b>עם אינטראקציות (J ≠ 0)</b><span class="ltr">J &gt; 0</span>: <b>סדר</b> (B2, L1₂) עם מעבר פאזה. <span class="ltr">J &lt; 0</span>: <b>הפרדת פאזות</b>. J<sub>2</sub> (שכנים שניים, ב"הגדרות מתקדמות") משנה את המבנה ואת סוג המעבר.</div>
  </div>
  <details class="deep"><summary>להעמקה: הגזירה – מאנרגיות קשר להמילטוניאן של איזינג</summary><div>
    <p>מגדירים משתנה תפוסה <span class="ltr">c = (1+σ)/2</span> (c=1 אם יושב A, c=0 אם B). האנרגיה של קשר אחד היא:</p>
    <div class="eq ltr">E<sub>ij</sub> = c<sub>i</sub>c<sub>j</sub>V<sub>AA</sub> + (1−c<sub>i</sub>)(1−c<sub>j</sub>)V<sub>BB</sub> + [c<sub>i</sub>(1−c<sub>j</sub>) + c<sub>j</sub>(1−c<sub>i</sub>)]V<sub>AB</sub></div>
    <p>מציבים c = (1+σ)/2 ופותחים סוגריים:</p>
    <div class="eq ltr">E<sub>ij</sub> = ¼(V<sub>AA</sub>+V<sub>BB</sub>−2V<sub>AB</sub>)·σ<sub>i</sub>σ<sub>j</sub> + ¼(V<sub>AA</sub>−V<sub>BB</sub>)·(σ<sub>i</sub>+σ<sub>j</sub>) + קבוע</div>
    <ul>
      <li>האיבר הראשון הוא <b>הצימוד J</b> של איזינג.</li>
      <li>האיבר השני הוא "שדה" שתלוי רק בכמות האטומים מכל סוג. ההרכב קבוע, ולכן הוא קבוע ואינו משפיע על דבר.</li>
    </ul>
  </div></details>
  <details class="deep"><summary>להעמקה: איך יודעים שזה באמת איזינג? (אימות)</summary><div>
    <p>אם הסימולציה לא הייתה איזינג, המספרים לא היו מתאימים לתוצאות הידועות של המודל:</p>
    <ul>
      <li><b>סריג ריבועי, הרכב ½:</b> פרמטר הסדר מתאים לפתרון <b>המדויק של אונסאגר</b> – למשל ψ = 0.911 מול 0.911 ב-T = 2.0.</li>
      <li><b>סריג bcc:</b> חיתוך קומולנט בינדר נותן <span class="ltr">T<sub>c</sub> = 6.354 ± 0.014</span>, בהתאמה לערך הידוע של איזינג על bcc (6.3544).</li>
    </ul>
    <p>כל האימותים מפורטים בפרק "מתחת למכסה".</p>
  </div></details>
  <details class="deep"><summary>להעמקה: למה דווקא e<sup>−ΔE/kT</sup>? (detailed balance)</summary><div>
    <p>רוצים שכל סידור σ יופיע בתדירות בולצמן <span class="ltr">P(σ) ∝ e<sup>−E(σ)/kT</sup></span>. מספיק לדרוש שבשיווי משקל "התנועה" בין כל שני סידורים מאוזנת:
    <span class="ltr">P(a)·W(a→b) = P(b)·W(b→a)</span>. כלל מטרופוליס <span class="ltr">W = min(1, e<sup>−ΔE/kT</sup>)</span> מקיים זאת בדיוק. כך ממוצע לאורך הסימולציה = ממוצע תרמודינמי, בלי לחשב את פונקציית החלוקה Z (סכום על 2<sup>N</sup> סידורים).</p>
  </div></details>
  ${modelBox(['מבנה מסודר שנוצר "לבד" מתוך האנרגיות', 'סדר (J>0) מול הפרדת פאזות (J<0) מאותו פרמטר'],
     ['אינטראקציות רק בין זוגות (ללא רב-גופיות)', 'J לא תלוי בהרכב או בטמפרטורה', 'סריג קשיח – אטומים בגדלים שווים'])}`,
  setup(root, lab) {
    const upd = () => {
      const a = +root.querySelector('.vAA').value, b = +root.querySelector('.vBB').value, c = +root.querySelector('.vAB').value;
      root.querySelector('.oAA').textContent = a.toFixed(2); root.querySelector('.oBB').textContent = b.toFixed(2); root.querySelector('.oAB').textContent = c.toFixed(2);
      const J = (a + b - 2 * c) / 4; root.querySelector('.oJ').textContent = J.toFixed(3); this.J = J;
      const v = root.querySelector('.jverdict');
      v.className = 'callout jverdict ' + (J > 0.01 ? 'good' : J < -0.01 ? 'warn' : '');
      v.innerHTML = J > 0.01 ? '<b>J > 0 ⇒ סדר</b>אטומים שונים "אוהבים" זה את זה: בקירור ייווצר לוח שחמט (כמו פליז β).'
        : J < -0.01 ? '<b>J < 0 ⇒ הפרדת פאזות</b>אטומים זהים מתקבצים: אזור עשיר ב-A ואזור עשיר ב-B (כמו שמן ומים).'
        : '<b>J ≈ 0 ⇒ תמיסה אידאלית</b>אין העדפה: אקראי בכל טמפרטורה (פתרון מדויק, ללא מעבר).';
    };
    root.querySelectorAll('.vAA,.vBB,.vAB').forEach(s => s.oninput = upd); upd();
    root.querySelector('.bJ0').onclick = () => {
      ['.vAA', '.vBB', '.vAB'].forEach(q => root.querySelector(q).value = -1); upd();
      root.querySelector('.bapplyJ').click();
      labSlot().scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    };
    root.querySelector('.bapplyJ').onclick = () => {
      // keep T fixed in units of |J| so the comparison is fair
      const J = this.J, T = 0.6 * 2.269 * Math.max(Math.abs(J), 0.05);
      lab.engine.send('set', { J1: J }); lab.p.J1 = J; lab.setT(T, true); lab.engine.send('randomize'); lab.resetSeries(); lab.run();
    };
  },
  leave(lab) { lab.engine.send('set', { J1: 1 }); lab.p.J1 = 1; } },

// ============================================================================ 2
{ id: 'transition2d', tq: 'איפה המעבר קורה, ומה משתנה בו – מקור מוחלט ועד חום אינסופי?', group: 'מעבר הפאזה', title: 'מעבר הפאזה בדו-ממד',
  preset: { lattice: 'square', L: 48, xA: 0.5, Tr: 1.6, init: 'random', color: 'species', tab: 'time', autorun: true , task: "לחצו על אחד מארבעת הכרטיסים למעלה, או ❄ קירור איטי, ועקבו אחרי ψ בגרף." },
  html: () => `
  <div class="kicker">פרק 2 · מעבר הפאזה</div>
  <h1>אנרגיה מול אנטרופיה</h1>
  <p class="lead">האנרגיה "רוצה" סדר, האנטרופיה "רוצה" אי-סדר. הטמפרטורה היא המשקל של האנטרופיה באנרגיה החופשית
  <span class="ltr">F = E − TS</span>. ב-T<sub>c</sub> הכף מתהפכת: זה מעבר הפאזה.</p>
  ${heroHTML('הגרף של מעבר הפאזה')}
  ${stripHTML()}
  <h2>ארבעה משטרים – לחצו על כרטיס</h2>
  <div class="limits">
    <div class="card" data-tr="0.05"><h4>אפס מוחלט</h4><div class="tt">T → 0</div><p>רק אנרגיה. <b>סדר מושלם</b>, ψ = 1. שני מצבי יסוד שקולים (איזה תת-סריג מקבל את A) – המערכת "בוחרת" אחד: <b>שבירת סימטריה ספונטנית</b>.</p></div>
    <div class="card" data-tr="0.6"><h4>קר</h4><div class="tt">T ≪ Tc</div><p><b>פגמים בודדים</b> מהבהבים בתוך הסדר. מספרם ∝ e<sup>−ΔE/kT</sup>, ולכן ψ ≈ 1 פחות תיקון זעיר.</p></div>
    <div class="card" data-tr="1.0"><h4>ליד המעבר</h4><div class="tt">T ≈ Tc</div><p><b>תנודות ענק</b>: איים מסודרים בכל הגדלים, נוצרים ונעלמים. אין "גודל אופייני" – התמונה פרקטלית.</p></div>
    <div class="card" data-tr="2.2"><h4>חם מאוד</h4><div class="tt">T → ∞</div><p>רק אנטרופיה: <b>תמיסה אקראית</b>, ψ = 0, α₁ → 0. אנטרופיית ערבוב k<sub>B</sub>ln2 לאתר.</p></div>
  </div>
  ${predict('מעל T<sub>c</sub> פרמטר הסדר ψ הוא אפס. האם נשאר בסגסוגת סדר כלשהו?',
    ['לא, הפיזור אקראי לגמרי', 'כן, סדר קצר-טווח: שכנים מעדיפים להיות מסוג שונה', 'כן, סדר ארוך-טווח חלש'], 1,
    'אין סדר ארוך-טווח (ψ = 0), אבל כל אטום עדיין מעדיף שכנים מהסוג השני. זה סדר קצר-טווח, והוא נמדד ב-α₁ &lt; 0. הוא נעלם רק בחום גבוה מאוד, ובניסויי פיזור הוא מופיע כ"ענן" רחב סביב קווי הסופר-סריג. השדה הממוצע לא רואה אותו בכלל.',
    showme('סריג ריבועי ב-1.2 T<sub>c</sub>, עקבו אחרי α₁', { lattice: 'square', L: 48, xA: 0.5, Tr: 1.2, init: 'random', reload: true, tab: 'time', autorun: true }))}
  <div class="labslot"></div>
  <div class="callout"><b>נסו:</b> בחרו "🌡 מול טמפרטורה" ולחצו "סרוק בקירור ↓". הסימולציה תמדוד <span class="ltr">ψ(T)</span> ו-<span class="ltr">C(T)</span> נקודה אחר נקודה ותשווה לפתרון המדויק של אונסאגר (כתום) ולתאוריית השדה הממוצע (מקווקו).</div>
  <h2>מעל T<sub>c</sub>: אין סדר – ויש סדר</h2>
  <p>ממש מעל המעבר ψ = 0 (אין סדר <b>ארוך</b>-טווח), אבל α₁ שלילי: כל אטום עדיין מעדיף שכן מהסוג השני. זה <b>סדר קצר-טווח</b>,
  והוא נמדד בניסוי (פיזור קרני X מפוזר, Cowley 1950 ב-Cu₃Au). שימו לב בגרף "בזמן אמת" ש-α₁ נשאר שלילי גם כש-ψ ≈ 0.</p>
  <details class="deep"><summary>להעמקה: איך מוגדרים ψ ו-α₁</summary><div>
    <div class="eq">ψ² = Σ<sub>k</sub> (c<sub>k</sub> − x)² / Σ<sub>k</sub> (c<sub>k</sub><sup>perfect</sup> − x)²</div>
    <p>c<sub>k</sub> = ריכוז A בתת-סריג k, x = הריכוז הכולל. ψ = 0 כשכל תתי-הסריג זהים, ψ = 1 בסדר מושלם.</p>
    <div class="eq">α₁ = 1 − P(B | שכן של A) / x<sub>B</sub></div>
    <p>פרמטר Warren–Cowley לקליפה הראשונה. 0 = אקראי, שלילי = העדפה לשכן שונה.</p>
  </div></details>
  ${modelBox(['שבירת סימטריה, פגמים תרמיים, סדר קצר-טווח', 'T<sub>c</sub> מדויקת בסריג ריבועי (אונסאגר)'],
     ['סגסוגות אמיתיות הן תלת-ממדיות (פרק 3)', 'אנרגיית פגם אמיתית כוללת הרפיית סריג'])}`,
  setup(root, lab) {
    heroSetup(root, lab); stripSetup(root, lab);
    root.querySelectorAll('.limits .card').forEach(c => c.onclick = () => {
      const tr = +c.dataset.tr; lab.setT(tr * lab.tc(), true);
      if (tr < 0.1) lab.engine.send('order');
      lab.clickSeg('tab', 'time'); lab.run();
      lab.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    });
  } },

// ============================================================================ 3
{ id: 'threed', tq: 'איך נראה המעבר במבנים אמיתיים: B2, ‏L1₂ ו-L1₀?', group: 'מעבר הפאזה', title: 'תלת-ממד: פליז β ו-Cu₃Au',
  preset: { lattice: 'bcc', L: 16, xA: 0.5, Tr: 0.7, init: 'random', color: 'phase', tab: 'time', autorun: true , task: "גררו את הקובייה כדי לסובב. הצבעים הם אזורים מסודרים (כל צבע תחום אחר), והנקודות החיוורות הן התמיסה המוצקה. לחצו 'בלי התמיסה המוצקה' כדי לראות רק את הגרעינים המסודרים." },
  html: () => `
  <div class="kicker">פרק 3 · תלת-ממד</div>
  <h1>שלושה מבנים אמיתיים</h1>
  <p class="lead">פליז β (CuZn) יושב על סריג <b>bcc</b> ומסתדר למבנה <b>B2</b>: נחושת בפינות, אבץ במרכז הקובייה.
  Cu₃Au יושב על סריג <b>fcc</b> ומסתדר ל-<b>L1₂</b>: זהב בפינות, נחושת במרכזי הפאות. ב-CuAu (חצי-חצי) אותו סריג fcc מסתדר ל-<b>L1₀</b>: שכבות של נחושת וזהב לסירוגין. גררו את הסריג כדי לסובב אותו.</p>
  <div class="row" style="display:flex;gap:8px;flex-wrap:wrap">
    ${showme('פליז β <bdi>(bcc, x=½)</bdi>', { lattice: 'bcc', L: 16, xA: 0.5, Tr: 0.7, init: 'random', color: 'phase', autorun: true, task: "גררו את הקובייה כדי לסובב. הצבעים הם אזורים מסודרים (כל צבע תחום אחר), והנקודות החיוורות הן התמיסה המוצקה. לחצו 'בלי התמיסה המוצקה' כדי לראות רק את הגרעינים המסודרים." })}
    ${showme('<bdi>Cu₃Au (fcc, x=¼)</bdi>', { lattice: 'fcc', L: 10, xA: 0.25, Tr: 0.8, init: 'ordered', color: 'species', autorun: true, task: 'זה המבנה המסודר L1₂. לחצו ↺ אקראי: הסדר נבנה מחדש בכמה תחומים, ולכן ψ נשאר נמוך אף שהאנרגיה כמעט מושלמת. בחרו "פאזות" כדי לראות את התחומים בצבעים שונים.' })}
    ${showme('<bdi>CuAu (fcc, x=½)</bdi>', { lattice: 'fcc', L: 10, xA: 0.5, Tr: 0.8, init: 'ordered', color: 'species', autorun: true, task: 'זה המבנה המסודר L1₀: שכבות של Cu ו-Au לסירוגין. לחצו ↺ אקראי: נוצרים תחומים שבהם השכבות בכיוונים שונים (x, y או z), ו-ψ נשאר נמוך.' })}
  </div>
  <div class="labslot"></div>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">B2 (CuZn) <span class="pill smooth">רציף</span></h3>
      <p>2 תתי-סריג, 2 וריאנטים שקולים (Cu "בפינה" או "במרכז"). כל שכן קרוב נמצא על תת-הסריג השני ⇒ אין תסכול.</p>
      <p class="cap">T<sub>c</sub> במודל: 6.354 J (המחקר שלנו: <span class="ltr">6.354 ± 0.014</span>, חיתוך בינדר). ניסוי: ‎~741 K.</p></div>
    <div class="card"><h3 style="margin-top:0">L1₂ (Cu₃Au) <span class="pill sharp">חד</span></h3>
      <p>4 תתי-סריג, 4 וריאנטים. ב-fcc שלושה שכנים יוצרים משולש – אי אפשר שכולם יהיו "שונים" ⇒ <b>תסכול</b>.</p>
      <p class="cap">T<sub>c</sub> במודל: ‎≈1.81 J (ספרות; המחקר שלנו מראה קפיצה סביב 1.82–1.86). ניסוי: ‎~663 K.</p></div>
  </div>
  <div class="card"><h3 style="margin-top:0">L1₀ (CuAu, ‏x=½) <span class="pill sharp">חד</span></h3>
    <p>אותו סריג fcc, אבל חצי-חצי: שני תתי-סריג מתמלאים ב-Cu ושניים ב-Au ⇒ <b>שכבות</b> של נחושת וזהב לסירוגין.
    השכבות יכולות לרוץ בכיוון x, y או z – לכן יש כאן 6 וריאנטים של סדר, וגם כאן יש תסכול.</p>
    <p>מעבר חד עם חום כמוס גדול – בערך כפול מ-Cu₃Au. <b>מה חסר:</b> במציאות התא נדחס בכיוון השכבות והופך לטטרגונלי; כאן הסריג קשיח.</p>
    <details class="deep"><summary>להעמקה: מה מדדנו, ומה המודל לא מראה</summary>
    <p><b>מה מדדנו על ה-GPU</b> (512 רפליקות, חצי מתחילות מסודרות וחצי אקראיות): בסריג של 6,912 אטומים, ב-T = 1.74 J
    הרפליקות שהתחילו מסודרות <b>נשארות מסודרות</b> (ψ ≈ 0.89) ואלה שהתחילו אקראיות <b>נשארות מופרעות</b> (ψ ≈ 0.10).
    שני מצבים יציבים באותה טמפרטורה, עם פער אנרגיה של כ-0.42 J לאתר – כפול מ-Cu₃Au. זה מעבר מסדר ראשון עם חום כמוס גדול, בין 1.71 ל-1.77 J,
    בהתאמה לערך הספרות (<span class="ltr">1.735 J</span>).</p>
    <p><b>מה המודל לא מראה:</b> במציאות השכבות מקרבות את המישורים, והתא הקובי <b>נדחס בכיוון אחד</b> והופך לטטרגונלי (c/a ≈ 0.93).
    כאן הסריג קשיח, ולכן אין עיוות. התחומים בכיוונים שונים הם במציאות "תאומים" שכל אחד מהם נדחס בכיוון אחר – מבנה שרואים במיקרוסקופ.
    בנוסף, CuAu אמיתי עובר דרך פאזת ביניים, CuAu II (מבנה עם מחזור ארוך, ‏<span class="ltr">~658–683 K</span>), שמודל שכנים-ראשונים לא מייצר.
    אותו סדר L1₀ קיים ב-FePt וב-CoPt, ושם דווקא העיוות הטטרגונלי נותן את האנאיזוטרופיה המגנטית החזקה שמשמשת להקלטה מגנטית.</p>
    </details>
    <p class="cap">T<sub>c</sub> במודל: <span class="ltr">≈1.735 J</span> (ספרות; המחקר שלנו: קפיצה בין 1.71 ל-1.77). ניסוי: ‎~683 K.</p></div>
  <div class="callout"><b>טיפ:</b> עברו לצביעת "תחומים" ו"רק המיעוט". כל צבע = וריאנט אחר של הסדר. אחרי קירור מהיר רואים כמה תחומים שנפגשים ב<b>גבולות אנטי-פאזה</b> – בדיוק מה שרואים במיקרוסקופ אלקטרונים ב-Cu₃Au.
    <br><b>למה ψ נמוך אחרי התחלה אקראית ב-fcc?</b> כל תחום מסודר בפני עצמו, אבל בווריאנט אחר, ו-ψ מתמצע על כל הסריג. במודל שכנים-ראשונים הגבולות בין התחומים כמעט "חינמיים", ולכן הם לא נעלמים. האנרגיה (ולא ψ) מראה שהסגסוגת כמעט מסודרת לגמרי.</div>
  <h2>דיאגרמת פאזות: מה קורה כשמשנים את ההרכב <span class="pill data">GPU</span></h2>
  <p>עד עכשיו ההרכב היה "מדויק" (¼ או ½). כאן סרקנו הרכבים שונים, ובכל אחד מדדנו את הטמפרטורה שבה הסדר נעלם. כך נבנית <b>דיאגרמת פאזות T–x</b>, כמו בספרי הסגסוגות.</p>
  <div class="charts"><div class="chartbox tall pdclick"><canvas class="pd1"></canvas></div><div class="chartbox tall pdclick"><canvas class="pd2"></canvas></div></div>
  <p class="cap"><b>לחצו על נקודה בדיאגרמה</b> (הרכב וטמפרטורה), והסימולציה למטה תרוץ שם. למשל: מתחת לכיפה רואים סדר, מעליה אי-סדר, ובין הכיפות של fcc (סביב x ≈ 0.35–0.4) הסדר חלש.</p>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">fcc (Cu–Au): שתי כיפות</h3>
      <p>כיפה סביב x=¼ (Cu₃Au, ‏L1₂), כיפה סביב x=½ (CuAu, ‏L1₀), ועמק ביניהן. זו הצורה של הדיאגרמה הניסיונית של Cu–Au – מתוך פרמטר אחד, J.</p>
      <p class="cap"><b>מה לא מתאים:</b> בניסוי הכיפה של CuAu (‏~683 K) מעט גבוהה מזו של Cu₃Au (‏~663 K); במודל הסדר הפוך (1.735 מול 1.81). ובניסוי הכיפה של CuAu₃ ב-x=¾ נמוכה בהרבה, בזמן שבמודל שכנים-ראשונים x ו-1−x סימטריים לגמרי. שני ההבדלים דורשים אינטראקציות רחוקות יותר והבדל בגודל האטומים.</p></div>
    <div class="card"><h3 style="margin-top:0">bcc (B2): כיפה אחת</h3>
      <p>השיא בהרכב השווה, וירידה ככל שמתרחקים ממנו: פחות זוגות "שונים" שאפשר לסדר.</p>
      <p class="cap">השדה הממוצע (מקווקו, <span class="ltr">4x(1−x)·T<sub>c</sub></span>) <b>מעריך יתר</b>, והפער גדל ככל שמתרחקים מ-½: <span class="pdgap"></span></p></div>
  </div>
  <div class="callout warn"><b>חשיבה ביקורתית:</b> הסריג כאן קטן (L=8) ורשת הטמפרטורות גסה, כך שזו <b>מפה איכותית</b>. נקודות <b>חלולות</b>: בהרכבים האלה הסדר לא התפתח במלואו גם בקור (ψ&lt;0.7), כי מתחת לקו יש בפועל תערובת של שתי פאזות, ולכן ה-T<sub>c</sub> שם פחות אמין. הקריטריון: הטמפרטורה שבה ψ יורד לחצי מערכו בקור.</div>
  ${modelBox(['מבנה B2 ו-L1₂ נכון מתוך J בלבד', 'תסכול ב-fcc ותחומים אנטי-פאזה', 'צורת דיאגרמת הפאזות של Cu–Au (שתי כיפות)'],
     ['CuAu האמיתי מתעוות לטטרגונלי – הסריג כאן קשיח', 'אנרגיית גבולות אנטי-פאזה תלויה בשכנים שניים (J₂)', 'אי-סימטריה בין x ל-1−x (CuAu₃) חסרה', 'T בקלווין רק בכיול: נקודה ניסויית אחת למבנה'])}`,
  setup(root, lab) {
    const D = R(), [c0, c1, c2, , cm] = PAL(), P = D.phase_diagram;
    if (!P) { noData(root, '.pd1'); noData(root, '.pd2'); return; }
    const pts = (arr, ok) => arr.filter(p => (p.psi_low >= 0.7) === ok && isFinite(p.T_psi));
    const ser = (arr, col) => [
      { name: 'מונטה קרלו (L=8)', x: pts(arr, true).map(p => p.x), y: pts(arr, true).map(p => p.T_psi), color: col, points: true, line: false },
      { name: 'פחות אמין', x: pts(arr, false).map(p => p.x), y: pts(arr, false).map(p => p.T_psi), color: col, points: true, hollow: true, line: false }];
    if (P.fcc) chartIn(root, '.pd1', { x: 'x (חלק המיעוט)', y: 'T_c / J', xr: [0.1, 0.55], yr: [0.8, 2.0], title: 'fcc: כיפות L1₂ ו-L1₀' },
      [...ser(P.fcc, c2), { name: 'ספרות (מדויק יותר)', x: [0.25, 0.5], y: [1.81, 1.735], color: c0, points: true, line: false }], { legend: 'tl' });
    else noData(root, '.pd1');
    if (P.bcc) {
      const xs = [...Array(41).keys()].map(i => 0.1 + i * 0.01);
      chartIn(root, '.pd2', { x: 'x (חלק המיעוט)', y: 'T_c / J', xr: [0.1, 0.55], yr: [0, 7], title: 'bcc: כיפת B2' },
        [...ser(P.bcc, c2), { name: 'שדה ממוצע 4x(1−x)·Tc', x: xs, y: xs.map(x => 4 * x * (1 - x) * 6.3544), color: cm, dash: [6, 4] },
         { name: 'ערך מדויק (x=½)', x: [0.5], y: [6.3544], color: c0, points: true, line: false }], { legend: 'tl' });
      const q = P.bcc.find(p => Math.abs(p.x - 0.2) < 1e-6);
      if (q) root.querySelector('.pdgap').textContent = `ב-x=0.2 הוא מנבא ${(4 * 0.2 * 0.8 * 6.3544).toFixed(2)}, ונמדד ${q.T_psi.toFixed(2)}.`;
    } else noData(root, '.pd2');
    // click on the diagram: run the live simulation at that composition and temperature
    [['.pd1', 'fcc', 8], ['.pd2', 'bcc', 10]].forEach(([sel, lattice, L]) => {
      const cv = root.querySelector(sel), ch = cv && cv.__chart; if (!ch) return;
      cv.style.cursor = 'crosshair'; cv.tabIndex = 0;
      cv.setAttribute('aria-label', cv.getAttribute('aria-label') + '. לחיצה מריצה את הסימולציה בנקודה הזו');
      cv.addEventListener('click', e => {
        const r = cv.getBoundingClientRect(), x = ch.xAt(e.clientX - r.left), T = ch.yAt(e.clientY - r.top);
        if (x == null || T == null || T <= 0) return;
        const xA = Math.min(0.5, Math.max(0.1, Math.round(x * 20) / 20));
        lab.mount(labSlot(), { lattice, L, xA, J1: 1, J2: 0, T, init: 'random', color: 'domain', tab: 'time', reload: true, autorun: true,
          task: `${lattice === 'fcc' ? 'fcc' : 'bcc'}, x = ${xA}, T = ${T.toFixed(2)} J. מתחת לכיפה הסדר יופיע (תחומים בצבע אחיד), מעליה לא.` });
        lab.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      });
    });
  } },

// ============================================================================ 4
{ id: 'order', tq: 'האם המעבר חד או חלק – ואיך מבחינים ביניהם?', group: 'מעבר הפאזה', title: 'חד או חלק?', star: true,
  preset: { lattice: 'fcc', L: 12, xA: 0.25, Tr: 1.08, init: 'ordered', color: 'phase', tab: 'hist', autorun: true , task: "לחצו 🔥 חימום איטי ושימו לב מתי ψ צונח. ואז ❄ קירור איטי: האם הסדר חוזר באותה טמפרטורה? או הריצו את הלולאה המלאה למעלה." },
  html: () => `
  <div class="kicker">פרק 4 · הלב של הכלי</div>
  <h1>מעבר מסדר ראשון מול מעבר רציף</h1>
  <p class="lead">אותו מודל, אותה דינמיקה – ושני סוגי מעבר שונים. הנה שלוש "עדויות" שמבחינות ביניהם, מנתוני ה-GPU (סריגים גדולים, 256 רפליקות).</p>
  ${heroHTML('שני סוגי המעבר על גרף אחד')}
  <table class="t">
    <tr><th></th><th>מסדר ראשון – "חד" <span class="pill sharp">Cu₃Au</span></th><th>רציף – "חלק" <span class="pill smooth">CuZn</span></th></tr>
    <tr><td>פרמטר סדר <span class="ltr">ψ(T)</span></td><td><b>קופץ</b> מ-‎~0.7 לאפס</td><td>יורד <b>ברציפות</b> לאפס</td></tr>
    <tr><td>אנרגיה <span class="ltr">E(T)</span></td><td><b>קופצת</b> ⇒ חום כמוס <span class="ltr">L = T<sub>c</sub>ΔS</span></td><td>רציפה (רק השיפוע מתבדר)</td></tr>
    <tr><td>חימום מול קירור</td><td><b>היסטרזיס</b>: קירור-על וחימום-על</td><td>אותה עקומה</td></tr>
    <tr><td>היסטוגרמת אנרגיה ב-T<sub>c</sub></td><td><b>שתי פסגות</b> (דו-קיום)</td><td>פסגה אחת רחבה</td></tr>
    <tr><td>אורך קורלציה ξ</td><td>סופי</td><td>מתבדר: <span class="ltr">ξ ∝ |T−T<sub>c</sub>|<sup>−ν</sup></span></td></tr>
    <tr><td>איך המעבר קורה</td><td>ניקלואציה: גרעין של הפאזה החדשה צומח</td><td>כל המערכת משתנה יחד; תנודות בכל הגדלים</td></tr>
  </table>
  <h2>עדות 1: פרמטר הסדר <span class="pill data">GPU</span></h2>
  <div class="charts"><div class="chartbox tall"><canvas class="g1a"></canvas></div><div class="chartbox tall"><canvas class="g1b"></canvas></div></div>
  <p class="cap">ציר x מנורמל: T/T<sub>c</sub>. ב-bcc העקומה יורדת בהדרגה, וכשהסריג גדל היא מתחדדת לעבר צורת ‎(1−T/T<sub>c</sub>)<sup>β</sup>. ב-fcc יש צניחה חדה בחלון צר.</p>
  <h2>עדות 2: היסטרזיס <span class="pill data">GPU</span></h2>
  <div class="charts"><div class="chartbox tall"><canvas class="g2a"></canvas></div><div class="chartbox tall"><canvas class="g2b"></canvas></div></div>
  <p class="cap">חימום מתחיל מסדר מושלם, קירור מתחיל מאי-סדר. במעבר חד המערכת "נתקעת" בפאזה הישנה מעבר ל-T<sub>c</sub> (מצב מטא-יציב), ולכן שתי העקומות נפרדות. ב-bcc אין לולאה.</p>
  <div class="callout warn"><b>חשיבה ביקורתית: למה בקירור ψ נשאר ‎~0.64 ב-fcc גם בטמפרטורה נמוכה?</b>
  בקירור נוצרים כמה תחומים (4 וריאנטים) ונפגשים בגבולות אנטי-פאזה. במודל עם שכנים ראשונים בלבד לסוג מסוים של גבולות כמעט אין עלות אנרגטית, ולכן הם לא נעלמים.
  האנרגיה כמעט זהה לסדר מושלם, אבל ψ הממוצע על כל הסריג נמוך. מסקנה: בקירור <b>האנרגיה</b> היא המדד האמין להיסטרזיס, לא ψ.</div>
  <h2>עדות 3: היסטוגרמת האנרגיה <span class="pill data">GPU</span></h2>
  <div class="charts"><div class="chartbox tall"><canvas class="g3a"></canvas></div><div class="chartbox tall"><canvas class="g3b"></canvas></div></div>
  <p class="cap">ההתפלגות P(e) בטמפרטורה שבה החום הסגולי מקסימלי. שתי פסגות = שתי פאזות מתקיימות יחד (חלק מהרפליקות מסודרות וחלק לא); המרחק ביניהן ≈ החום הכמוס. ה"מישור" שבין הפסגות ב-L=12 הוא סידורים שבהם שתי הפאזות חיות זו לצד זו עם ממשק ביניהן.</p>
  <div class="callout"><b>מבחן "החד האמיתי":</b> בסריג סופי גם מעבר רציף יכול להציג שתי פסגות. ההבחנה: כשמגדילים את הסריג, במעבר חד המרחק בין הפסגות <b>נשאר</b>, ובמעבר רציף הוא <b>מתכווץ לאפס</b>. לכן אנחנו משווים כמה גדלים.</div>
  ${entropyHTML()}
  <h2>עדות 5: החום הכמוס לא נעלם כשהסריג גדל <span class="pill data">GPU</span></h2>
  <p>המבחן הקפדני ביותר. בסריג קטן גם מעבר רציף יכול להיראות כמו קפיצה. לכן הרצנו את Cu₃Au בשלושה גדלים, עד 16,384 אטומים. בכל טמפרטורה חצי מהרפליקות התחילו מסודרות וחצי אקראיות, וכל רפליקה סווגה לפי הסדר שלה. בטווח שבו שתי הפאזות חיות זו לצד זו, <b>הפרש האנרגיה ביניהן הוא החום הכמוס</b>.</p>
  <div class="charts"><div class="chartbox tall"><canvas class="lh1"></canvas></div><div class="chartbox tall"><canvas class="lh2"></canvas></div></div>
  <div class="callout good lhtext"></div>
  <details class="deep"><summary>להעמקה: השוואה לניסוי, ולמה זה המבחן הנכון</summary><div>
    <p><b>למה זה מכריע:</b> במעבר רציף שתי ה"פאזות" מתמזגות ב-T<sub>c</sub>, וכל הפרש שנראה בסריג קטן <b>קטן</b> כשהסריג גדל, עד אפס. במעבר מסדר ראשון ההפרש נשאר סופי. ב-Cu₃Au ההפרש לא קטן – הוא אפילו עולה מעט, כי בסריג קטן הפאזות "מתערבבות" ומטשטשות את הפער.</p>
    <p><b>בקלווין:</b> עם הכיול <span class="ltr">T<sub>c</sub> ≈ 663 K</span>, החום הכמוס במודל הוא <span class="lhK"></span> לכל מול אטומים (יחידת Cu₃Au מכילה 4 אטומים). ערכים ניסויים שפורסמו לאנתלפיית אי-הסדר הם כמה kJ/mol, והם כוללים גם את השינוי ההדרגתי סביב המעבר ותרומות של ויברציות. לכן ההשוואה היא בסדר גודל בלבד, ותלויה בבסיס (מול אטומים או מול Cu₃Au). הכיול נשען על נקודה ניסויית אחת (T<sub>c</sub>), ולכן גם המספר בקלווין הוא הערכה.</p></div></details>
  <h2>נסו בעצמכם <span class="pill livep">חי</span></h2>
  <p>הסימולציה מוכנה ב-Cu₃Au קצת מעל T<sub>c</sub>, מתחילה מסדר מושלם ומציגה היסטוגרמה. נסו: חממו לאט / קררו לאט ושימו לב לטמפרטורה שבה הסדר נעלם בכל כיוון.</p>
  ${predict('חיממנו את Cu₃Au עד שהסדר נעלם. עכשיו מקררים אותו לאט. באיזו טמפרטורה הסדר יחזור?',
    ['בדיוק ב-T<sub>c</sub>, כמו בחימום', 'מעל T<sub>c</sub>', 'מתחת ל-T<sub>c</sub>'], 2,
    'במעבר חד יש מחסום בין שתי הפאזות, וצריך "גרעין" של הפאזה המסודרת כדי להתחיל. לכן הסגסוגת נשארת מופרעת גם מתחת ל-T<sub>c</sub> (קירור-על), והסדר חוזר רק נמוך יותר. זו ההיסטרזיס. במעבר רציף אין מחסום, והסדר חוזר באותה טמפרטורה.',
    showme('Cu₃Au בקירור איטי מעל T<sub>c</sub>', { lattice: 'fcc', L: 12, xA: 0.25, Tr: 1.12, init: 'random', reload: true, color: 'phase', tab: 'time', autorun: true, ramp: -1 }))}
  <div class="row" style="display:flex;gap:8px;flex-wrap:wrap">
    ${showme('Cu₃Au בחימום (מסדר)', { lattice: 'fcc', L: 12, xA: 0.25, Tr: 0.9, init: 'ordered', reload: true, color: 'phase', tab: 'time', autorun: true })}
    ${showme('פליז β ליד Tc', { lattice: 'bcc', L: 10, xA: 0.5, Tr: 1.0, init: 'ordered', reload: true, tab: 'hist', autorun: true })}
  </div>
  <h2>היסטרזיס בסימולציה החיה: לולאה מלאה <span class="pill livep">חי</span></h2>
  <p>לחיצה אחת מריצה את כל הניסוי: מתחילים מסגסוגת מסודרת ב-<span class="ltr">0.8·T<sub>c</sub></span>, מחממים לאט עד <span class="ltr">1.25·T<sub>c</sub></span>, ומקררים <b>באותו קצב</b> חזרה. הגרף מראה איזה חלק מהאטומים יושב בפאזה המסודרת, בדרך למעלה (אדום) ובדרך למטה (כחול). הסריג מוצג במצב "פאזות": כל אזור מסודר בצבע של התחום שלו, והתמיסה המוצקה חיוורת.</p>
  <div class="row" style="display:flex;gap:8px;flex-wrap:wrap">
    <button class="btn bloop" data-loop="fcc">🔁 לולאה ב-Cu₃Au (מעבר חד)</button>
    <button class="btn bloop" data-loop="bcc">🔁 לולאה בפליז β (מעבר רציף)</button>
  </div>
  <div class="charts one"><div class="chartbox tall"><canvas class="loopc"></canvas></div></div>
  <p class="cap looptext">עוד לא הרצתם לולאה. הריצו את שתיהן והשוו: באחת הענפים נפרדים, ובשנייה הם כמעט מתלכדים.</p>
  <details class="deep"><summary>איך מודדים "חלק הפאזה המסודרת"?</summary><div>
    <p>לכל אטום סופרים את אטומי המיעוט על כל תת-סריג בסביבה שלו: האטום עצמו, השכנים הראשונים והשניים, ואז ממוצע נוסף על השכנים הראשונים (בסך הכול כ-50 עד 250 אתרים). מהספירה מחשבים סדר מקומי <span class="ltr">ψ<sub>loc</sub></span>: כמה תת-סריג אחד (או שניים, ב-CuAu) "מעדיף" את המיעוט, ביחס לסדר מושלם. אם <span class="ltr">ψ<sub>loc</sub> &gt; 0.5</span> האטום שייך לפאזה המסודרת, והצבע שלו לפי התת-סריג המועדף (הווריאנט). אחרת הוא בתמיסה המוצקה.</p>
    <p><b>מגבלות:</b> הסף 0.5 והגודל של הסביבה הם בחירה. מעל T<sub>c</sub> נשארים כ-10%–20% אטומים "מסודרים": אלה אשכולות קטנים של סדר קצר-טווח ותנודות, לא פאזה אמיתית. לכן מסתכלים על <b>המעבר</b> של העקומה בין הערך הגבוה לנמוך, ולא על הערך המוחלט שלה. הנקודה שבה העקומה חוצה את 1/2 משמשת להגדרת הטמפרטורה שבה הסדר נעלם או חוזר.</p></div></details>
  <div class="callout"><b>למה יש לולאה? (היסטרזיס במעבר הפוך)</b>
  <ol>
    <li><b>שני עמקים ומחסום ביניהם.</b> במעבר חד לאנרגיה החופשית יש שני מינימומים: סדר ואי-סדר (פרק 6, האיבר המעוקב של לנדאו). ב-T<sub>c</sub> הם בדיוק באותו עומק, ובין שניהם יש מחסום.</li>
    <li><b>חימום-על.</b> מעל T<sub>c</sub> אי-הסדר כבר עדיף, אבל כדי לעבור אליו צריך להיווצר בתוך הגביש המסודר <b>גרעין</b> של הפאזה החדשה. לגרעין יש ממשק עם הסביבה, והממשק עולה אנרגיה (פרופורציונלי לשטח, r²), בעוד הרווח פרופורציונלי לנפח (r³). גרעין קטן מהגודל הקריטי מתכווץ חזרה. לכן הסדר "מחזיק" מעבר ל-T<sub>c</sub>: מצב מטא-יציב.</li>
    <li><b>קירור-על.</b> בדרך חזרה אותו דבר הפוך: התמיסה המוצקה נשארת גם מתחת ל-T<sub>c</sub>, עד שנוצר גרעין מסודר גדול מספיק. בסגסוגת זה איטי עוד יותר, כי אטומים צריכים <b>לנדוד</b> כדי להסתדר (החלפות קוואסאקי).</li>
    <li><b>מה רואים בתלת-ממד.</b> בקירור מופיעים בתוך התמיסה המוצקה החיוורת גרעינים צבעוניים שגדלים. צבעים שונים הם וריאנטים שונים של אותו סדר, והם נפגשים בגבולות אנטי-פאזה. לכן ψ של כל הסריג יכול להישאר נמוך גם כשרוב האטומים כבר בפאזה מסודרת. בגלל זה הגרף מראה את <b>חלק הפאזה המסודרת</b>, ולא את ψ.</li>
    <li><b>במעבר רציף אין מחסום</b>, ולכן שני הענפים כמעט מתלכדים. פער קטן שנשאר נובע רק מכך שהמערכת לא מספיקה להתעדכן (האטה קריטית ליד T<sub>c</sub>), והוא קטן כשמאטים את הקצב.</li>
  </ol>
  <b>מה רוחב הלולאה אומר:</b> הוא תלוי בקצב ובגודל הסריג. בקצב איטי יותר או בסריג גדול יותר עם יותר מקומות לגרעין הוא קטן, אבל במעבר חד הוא לא נעלם בזמן סופי. ה-T<sub>c</sub> האמיתי נמצא <b>בין</b> שני הענפים. בסגסוגות אמיתיות קצב הניקלואציה תלוי גם בחללים ובמאמצים אלסטיים, שאינם במודל.</div>
  <h2>האם הלולאה אמיתית? 256 רפליקות, כמה קצבים וגדלים <span class="pill data">GPU</span></h2>
  <p>הלולאה החיה היא <b>ריצה אחת</b>, והרוחב שלה משתנה מהרצה להרצה. כדי לדעת מה אמיתי, הרצנו את אותו ניסוי על ה-GPU עם 256 רפליקות בלתי תלויות, בכמה קצבים ובשני גדלי סריג. הקצב נמדד בצעדי מונטה קרלו לכל <span class="ltr">0.01·T<sub>c</sub></span>: מספר גדול יותר = חימום וקירור איטיים יותר. ממצעים את האנרגיה על כל הרפליקות, ומוצאים את הטמפרטורה שבה הממוצע עובר את האמצע בין הערך המסודר לערך המופרע, בחימום ובקירור. רוחב הלולאה הוא ההפרש. האנרגיה טובה כאן יותר מ-ψ: בקירור של Cu₃Au נוצרים כמה תחומים שמבטלים זה את זה ב-ψ, אבל האנרגיה של כל תחום כבר מסודרת.</p>
  <div class="charts"><div class="chartbox tall"><canvas class="hy1"></canvas></div><div class="chartbox tall"><canvas class="hy2"></canvas></div></div>
  <div style="overflow-x:auto"><table class="t hyt"><tr><th>מערכת</th><th>סריג</th><th>קצב</th><th>חימום: T/T<sub>c</sub></th><th>קירור: T/T<sub>c</sub></th><th>רוחב הלולאה</th><th>חזרו לסדר</th></tr><tbody class="hytab"></tbody></table></div>
  <p class="cap">בפליז האנרגיה משתנה בהדרגה ולא בקפיצה, ולכן נקודת האמצע שלה נמצאת מעט מתחת ל-T<sub>c</sub> (כ-0.95). זה לא משנה את המדידה: מה שחשוב הוא ההפרש בין ענף החימום לענף הקירור. ± = שגיאת תקן מ-bootstrap: בוחרים 300 פעמים 256 רפליקות עם החזרה ומחשבים מחדש. "חזרו לסדר" = כמה רפליקות מתוך 256 חזרו לאנרגיה של הפאזה המסודרת עד 0.8·T<sub>c</sub>. כשחלק מהרפליקות לא חזרו, הקירור הממוצע נראה מוקדם מדי, ולכן הרוחב האמיתי <b>גדול</b> מהמוצג. אם פחות ממחצית חזרו, הממוצע לא עובר את האמצע ומוצג "לא חזר".</p>
  <details class="deep"><summary>למה ממוצע ולא רפליקה בודדת?</summary><div><p>ניסינו קודם למדוד את הרוחב בכל רפליקה לבד ולמצע. ליד T<sub>c</sub> האנרגיה של רפליקה בודדת מתנודדת סביב האמצע, ולכן "החצייה הראשונה" קורית מוקדם מדי בשני הכיוונים. בפליז זה נתן רוחב <b>שלילי</b> קטן (<span class="ltr">−0.004·T<sub>c</sub></span>), שאין לו משמעות פיזיקלית. זו הטיה של השיטה, לא של הפיזיקה. המעבר לחצייה של העקומה הממוצעת מבטל את התנודות לפני שמחפשים את החצייה.</p></div></details>
  <div class="callout hytext">נתוני ה-GPU עדיין לא נטענו.</div>
  <div class="labslot"></div>
  <details class="deep"><summary>להעמקה: הסיווג התרמודינמי (אהרנפסט)</summary><div>
    <p>במעבר מסדר ראשון <b>הנגזרות הראשונות</b> של האנרגיה החופשית (E, S, ψ) קופצות. במעבר רציף הן רציפות, אבל <b>הנגזרות השניות</b> (חום סגולי C = ∂E/∂T, סוספטיביליות χ) מתבדרות.
    למה מבנה מסוים בוחר סוג מסוים – בפרק 6 (לנדאו).</p></div></details>
  ${modelBox(['סוג המעבר: B2 רציף, L1₂ חד – בהתאם לניסוי', 'היסטרזיס, מצבים מטא-יציבים, דו-קיום פאזות'],
     ['גודל החום הכמוס בניסוי מושפע גם מוויברציות ומאמצים', 'קינטיקת ניקלואציה אמיתית תלויה בחללים ובמאמצים אלסטיים'])}`,
  setup(root, lab) {
    heroSetup(root, lab);
    latentSetup(root);
    loopSetup(root, lab); hystStats(root);
    const D = R(), [c0, c1, c2, c3, cm] = PAL();
    const TcB = 6.3544, TcF = 1.81;
    // evidence 1
    if (D.bcc) {
      const cols = [cm, c1, c0];
      chartIn(root, '.g1a', { x: 'T / Tc', y: 'ψ', yr: [0, 1], title: 'bcc · פליז β (B2) – רציף' },
        Object.values(D.bcc).map((s, i) => ({ name: `L=${s.L} (${s.N} אטומים)`, x: s.T.map(t => t / TcB), y: s.psi, err: s.psi_err, color: cols[i], points: true })),
        { vlines: [{ x: 1, label: 'Tc' }], legend: 'bl' });
    } else noData(root, '.g1a');
    if (D.fcc_heat) {
      const cols = [cm, c2];
      chartIn(root, '.g1b', { x: 'T / Tc', y: 'ψ', yr: [0, 1], title: 'fcc · Cu₃Au (L1₂) – חד' },
        Object.values(D.fcc_heat).map((s, i) => ({ name: `L=${s.L} (${s.N} אטומים)`, x: s.T.map(t => t / TcF), y: s.psi, err: s.psi_err, color: cols[i], points: true })),
        { vlines: [{ x: 1, label: 'Tc' }], legend: 'bl' });
    } else noData(root, '.g1b');
    // evidence 2: hysteresis in energy
    const hyst = (heat, cool, Tc) => {
      const out = [];
      const Lh = Object.keys(heat || {}), Lc = Object.keys(cool || {});
      const L = Lc.length ? Lc[Lc.length - 1] : Lh[Lh.length - 1];
      if (heat && heat[L]) out.push({ name: `חימום ↑ (L=${L})`, x: heat[L].T.map(t => t / Tc), y: heat[L].e, color: c2, points: true });
      if (cool && cool[L]) out.push({ name: `קירור ↓ (L=${L})`, x: cool[L].T.map(t => t / Tc), y: cool[L].e, color: c0, points: true });
      return out;
    };
    if (D.fcc_heat && D.fcc_cool) chartIn(root, '.g2b', { x: 'T / Tc', y: 'e / J', title: 'fcc · Cu₃Au: לולאת היסטרזיס' }, hyst(D.fcc_heat, D.fcc_cool, TcF), { vlines: [{ x: 1, label: 'Tc' }], legend: 'tl' });
    else noData(root, '.g2b');
    if (D.bcc) {
      const s = D.bcc[Object.keys(D.bcc).pop()];
      chartIn(root, '.g2a', { x: 'T / Tc', y: 'e / J', title: 'bcc · פליז β: אין לולאה' },
        [{ name: `L=${s.L}`, x: s.T.map(t => t / TcB), y: s.e, err: s.e_err, color: c0, points: true }], { vlines: [{ x: 1, label: 'Tc' }], legend: 'br' });
    } else noData(root, '.g2a');
    // evidence 3: histograms at max C
    const histSer = (block, cols) => Object.values(block).map((s, i) => {
      const k = argmax(s.C), ed = s.hist_edges, x = ed.slice(0, -1).map((v, j) => (v + ed[j + 1]) / 2);
      return { name: `L=${s.L}, T=${s.T[k].toFixed(3)}`, x, y: s.hist[k], color: cols[i], width: 2.2 };
    });
    if (D.bcc) chartIn(root, '.g3a', { x: 'e / J', y: 'P(e)', title: 'bcc: פסגה אחת' }, histSer(D.bcc, [cm, c1, c0])); else noData(root, '.g3a');
    if (D.fcc_heat) chartIn(root, '.g3b', { x: 'e / J', y: 'P(e)', title: 'fcc: שתי פסגות (דו-קיום)' }, histSer(D.fcc_heat, [cm, c2])); else noData(root, '.g3b');
    entropySetup(root);
  } },

// ============================================================================ 5
{ id: 'fluct', tq: 'מה קורה לתנודות ממש ב-T<sub>c</sub>?', group: 'מעבר הפאזה', title: 'תנודות וקרבת המעבר',
  preset: { lattice: 'square', L: 96, xA: 0.5, Tr: 1.01, init: 'random', color: 'domain', tab: 'time', autorun: true , task: "הסריג נמצא ממש ב-T<sub>c</sub>: שימו לב לאיים בכל הגדלים. הזיזו מעט את הטמפרטורה למעלה ולמטה." },
  html: () => `
  <div class="kicker">פרק 5 · תנודות</div>
  <h1>מה קורה ממש ב-T<sub>c</sub>?</h1>
  <p class="lead">בדרך כלל תנודות זניחות במערכת גדולה (∝ 1/√N). ליד מעבר רציף אין "עלות" לשנות את הסדר, ולכן נוצרים איים מסודרים <b>בכל הגדלים</b> – עד גודל הסריג כולו.
  כאן מתקרבים לחלון הצר סביב T<sub>c</sub>, עם הרבה דגימות כדי שהרעש לא יסתיר את הפיזיקה.</p>
  ${zoomHTML()}
  <h2>לראות את התנודות בעיניים <span class="pill livep">חי</span></h2>
  <p>סריג 96×96 ממש ב-T<sub>c</sub>, בצביעת תחומים: איים מסודרים בכל הגדלים, נוצרים ונעלמים.</p>
  <div class="labslot"></div>
  <h2>כך רואים את זה במעבדה: דיפרקציה <span class="pill livep">חי</span></h2>
  <p>במעבדה לא רואים אטומים בודדים. מאירים את הגביש בקרני X, נויטרונים או אלקטרונים, ומודדים את תבנית הפיזור: <b>התמרת פורייה של הסריג</b>.
  הלשונית "🔬 דיפרקציה" בחלון הסימולציה מחשבת אותה מהסריג החי.</p>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">מה רואים בתבנית</h3>
      <ul>
        <li><b>נקודות Bragg</b> של הסריג הבסיסי (עיגולים לבנים): קיימות תמיד, בכל טמפרטורה.</li>
        <li><b>נקודת סופר-סריג</b> (עיגול ירוק): קיימת רק כשיש סדר. מתחת ל-T<sub>c</sub> היא חדה, ועוצמתה פרופורציונית ל-ψ². כך מודדים ψ(T) בניסוי.</li>
        <li><b>פיזור קריטי</b>: מעל T<sub>c</sub> הנקודה לא נעלמת מיד אלא נמרחת לכתם רחב. הכתם הוא האיים המסודרים הזמניים, <b>ורוחבו הוא 1/ξ</b>.</li>
      </ul></div>
    <div class="card"><h3 style="margin-top:0">אורך המתאם ξ</h3>
      <p>ξ הוא הגודל האופייני של האיים המסודרים. צורת הכתם מתאימה ל<b>אורנשטיין–צרניקה</b>:</p>
      <div class="eq">S(Q + q) ≈ S(Q) / (1 + ξ² q²)</div>
      <p>הסימולציה מתאימה את הנוסחה לנקודות שסביב השיא, ומשרטטת את ξ מול T. ב-T<sub>c</sub> ‏ξ מתבדר (<span class="ltr">ξ ∝ |t|<sup>−ν</sup></span>), ובסריג סופי הוא נעצר בגודל הסריג.</p></div>
  </div>
  <div class="scen">
    ${showme('סריג ריבועי, מעל T<sub>c</sub>', { lattice: 'square', L: 96, xA: 0.5, Tr: 1.15, init: 'random', reload: true, color: 'domain', tab: 'diff', autorun: true, task: 'הלשונית "דיפרקציה" פתוחה למטה. הורידו את הטמפרטורה לאט לכיוון Tc: הכתם במרכז מתחדד ו-ξ גדל.' })}
    ${showme('<bdi>Cu₃Au</bdi> בתלת-ממד', { lattice: 'fcc', L: 12, xA: 0.25, Tr: 0.8, init: 'ordered', reload: true, color: 'phase', tab: 'diff', autorun: true, task: 'מישור (h k 0): נקודות הסופר-סריג (100) ו-(110) של L1₂. חממו מעל Tc: הן נעלמות כמעט בבת אחת.' })}
    ${showme('פליז β בתלת-ממד', { lattice: 'bcc', L: 16, xA: 0.5, Tr: 0.8, init: 'ordered', reload: true, color: 'phase', tab: 'diff', autorun: true, task: 'מישור (h k 0): נקודת הסופר-סריג (100) של B2. חממו לאט: היא נחלשת בהדרגה ונמרחת.' })}
  </div>
  <div class="callout good"><b>בדקנו מול הפתרון המדויק:</b> בסריג הריבועי (L = 96) ξ שנמדד מהכתם הוא 1.50 ב-1.5·T<sub>c</sub> ו-3.17 ב-1.2·T<sub>c</sub>, מול 1.50 ו-3.22 של אונסאגר. במצב המסודר (0.7·T<sub>c</sub>) עוצמת הנקודה היא 0.962, מול ψ² = 0.961 של יאנג.
    <br><b>הסתייגות:</b> צמוד ל-T<sub>c</sub> הערך רועש. האיים גדולים ומשתנים לאט (האטה קריטית), ולכן התמונות העוקבות דומות זו לזו והממוצע מתבסס על מעט מידע בלתי-תלוי.</div>
  <h2>תלות בגודל הסריג: חום סגולי = תנודות האנרגיה</h2>
  ${predict('מגדילים את הסריג פי 4. מה יקרה לשיא של החום הסגולי ליד T<sub>c</sub>?',
    ['יישאר אותו דבר', 'יגדל ויהיה צר יותר', 'יקטן ויתרחב'], 1,
    'החום הסגולי הוא תנודות האנרגיה, וליד T<sub>c</sub> התנודות מוגבלות רק בגודל הסריג. סריג גדול יותר מאפשר איים גדולים יותר, ולכן השיא גדל ומתחדד. בסריג אינסופי הוא מתבדר. הגרף שמתחת מראה את זה בנתוני ה-GPU.')}
  <div class="eq">C = (⟨E²⟩ − ⟨E⟩²) / (k<sub>B</sub>T²)          χ = N(⟨ψ²⟩ − ⟨ψ⟩²) / (k<sub>B</sub>T)</div>
  <p>זה <b>משפט תנודה–דיסיפציה</b>: גודל התגובה (כמה חום צריך כדי לחמם) שווה לגודל התנודות הספונטניות. וזה גם בדיוק <b>איך הסימולציה מחשבת</b> את C ו-χ – מהשונות של הדגימות.</p>
  <div class="charts"><div class="chartbox tall"><canvas class="f1"></canvas></div><div class="chartbox tall"><canvas class="f2"></canvas></div></div>
  <p class="cap">נתוני GPU, bcc (פליז β), שלושה גדלי סריג. השיא גדל עם L: בגבול אינסופי C ו-χ <b>מתבדרים</b>. זה סימן ההיכר של מעבר רציף.</p>
  <h2>מציאת T<sub>c</sub> בלי לרמות: קומולנט בינדר</h2>
  <div class="charts"><div class="chartbox tall"><canvas class="f3"></canvas></div>
    <div class="card"><div class="eq">U = 1 − ⟨ψ⁴⟩ / (3⟨ψ²⟩²)</div>
    <p>מתחת ל-T<sub>c</sub> ‏U → 2/3, מעל T<sub>c</sub> ‏U → 0. בדיוק ב-T<sub>c</sub> הערך לא תלוי בגודל הסריג, ולכן <b>העקומות של גדלים שונים נחתכות</b> ב-T<sub>c</sub>.</p>
    <table class="t"><tr><th>זוג גדלים</th><th>חיתוך</th><th>ספרות</th></tr><tbody class="btab"></tbody></table>
    <p class="cap">אי-ודאות סטטיסטית של כל חיתוך: <span class="ltr">±0.014</span> (bootstrap על הרפליקות). שתי העקומות כמעט מקבילות ליד החיתוך, ולכן רעש קטן ב-U מזיז אותו הרבה.</p></div></div>
  <h2>מעריכים קריטיים ואוניברסליות</h2>
  <div class="eq">ψ ∝ (T<sub>c</sub>−T)<sup>β</sup>     C ∝ |t|<sup>−α</sup>     χ ∝ |t|<sup>−γ</sup>     ξ ∝ |t|<sup>−ν</sup></div>
  <table class="t"><tr><th>מחלקה</th><th>β</th><th>γ</th><th>ν</th><th>α</th><th>דוגמאות</th></tr>
    <tr><td>איזינג 2D (מדויק)</td><td class="num">1/8</td><td class="num">7/4</td><td class="num">1</td><td class="num">0 (log)</td><td>שכבות ספוחות</td></tr>
    <tr><td>איזינג 3D</td><td class="num">0.326</td><td class="num">1.237</td><td class="num">0.630</td><td class="num">0.110</td><td><b>פליז β</b>, נוזל–גז, תערובות</td></tr>
    <tr><td>Potts-3 2D (מדויק)</td><td class="num">1/9</td><td class="num">13/9</td><td class="num">5/6</td><td class="num">1/3</td><td>משולשי ⅓, Kr על גרפיט</td></tr>
    <tr><td>שדה ממוצע</td><td class="num">1/2</td><td class="num">1</td><td class="num">1/2</td><td class="num">0 (jump)</td><td>Bragg–Williams</td></tr></table>
  <h2>מדידת המעריכים: האם פליז באמת "איזינג תלת-ממדי"? <span class="pill data">GPU</span></h2>
  <p>ממש ב-T<sub>c</sub> הסדר והסוספטיביליות תלויים בגודל הסריג כחוק חזקה: <span class="ltr">ψ ∝ L<sup>−β/ν</sup></span>, <span class="ltr">χ ∝ L<sup>γ/ν</sup></span>. בגרף לוגריתמי אלה קווים ישרים, <b>והשיפוע הוא המעריך</b>. מדדנו ארבעה גדלים, עד 16,000 אטומים.</p>
  <div class="charts"><div class="chartbox tall"><canvas class="ex1"></canvas></div><div class="chartbox tall"><canvas class="ex2"></canvas></div></div>
  <table class="t"><tr><th>מעריך</th><th>נמדד (GPU)</th><th>איזינג 3D</th><th>שדה ממוצע</th></tr><tbody class="extab"></tbody></table>
  <details class="deep"><summary>בדיקת רגישות: מה קורה כשמשנים את הגדלים שנכנסים להתאמה?</summary><div>
    <p>מעריך שנמדד מחוק חזקה תלוי בגדלים שבחרנו: בסריג קטן יש תיקונים שלא נכללים בחוק החזקה הפשוט. לכן חזרנו על ההתאמה בלי הסריג הקטן ביותר, ובלי הגדול ביותר.</p>
    <table class="t"><tr><th>גדלים בהתאמה</th><th>β/ν</th><th>γ/ν</th></tr><tbody class="exsens"></tbody></table>
    <p class="exsenstext"></p></div></details>
  <p class="cap">± = סטיית תקן אחת, מ-jackknife (מחיקת גודל סריג אחד בכל פעם). ההתאמה היא חוק חזקה טהור, בלי תיקוני סקיילינג, ולכן יש גם שגיאה שיטתית קטנה שלא כלולה במספר.</p>
  <div class="callout good"><b>התוצאה:</b> שני המעריכים מתאימים לאיזינג התלת-ממדי בתוך פס השגיאה. השדה הממוצע נפסל דרך β/ν: הוא מנבא 1, כמעט כפול.
    <br><b>חשיבה ביקורתית:</b> ב-γ/ν שתי התאוריות קרובות (1.964 מול 2), וההבדל קטן מפס השגיאה שלנו – כלומר γ/ν לבדו <b>לא מכריע</b>, ו-β/ν כן. שגיאה: jackknife על הגדלים; תיקונים של סריג קטן יכולים להזיז את התוצאה מעט.</div>
  <div class="callout good"><b>אוניברסליות:</b> המעריכים תלויים רק בממד ובסימטריה. לכן פליז β ונקודה קריטית של נוזל–גז (CO₂, Xe) חולקים את אותו β ≈ 0.33 – ניבוי של מודל צעצוע שמתאים לניסוי.</div>
  <h2>למה אוניברסליות? זום אאוט (קבוצת הרנורמליזציה) <span class="pill livep">חי</span></h2>
  <p>הרעיון של קדנוף ווילסון: מסתכלים על הסריג מרחוק. מחליפים כל ריבוע של 3×3 אטומים ב"בלוק" אחד שמקבל את הצבע של הרוב, וחוזרים על זה. הלשונית "🔍 זום אאוט" עושה את זה על הסריג החי, בארבע רמות.</p>
  <div class="grid3">
    <div class="card"><h3 style="margin-top:0">מתחת ל-T<sub>c</sub></h3><p>כל זום אאוט מוחק עוד איים קטנים. הבלוקים זורמים ל<b>סדר מלא</b>: |m| עולה לכיוון 1.</p></div>
    <div class="card"><h3 style="margin-top:0">מעל T<sub>c</sub></h3><p>האיים קטנים מ-ξ, ובלוק גדול מ-ξ הוא ממוצע של אזורים לא קשורים. הבלוקים זורמים ל<b>אקראיות</b>.</p></div>
    <div class="card"><h3 style="margin-top:0">בדיוק ב-T<sub>c</sub></h3><p>ξ אינסופי: יש איים בכל הגדלים, ולכן התמונה <b>נראית אותו דבר בכל קנה מידה</b>. זו <b>נקודת שבת</b> של הזום אאוט.</p></div>
  </div>
  <div class="scen">
    ${showme('זום אאוט ב-T<sub>c</sub>', { lattice: 'square', L: 81, xA: 0.5, Tr: 1.0, init: 'random', reload: true, color: 'domain', tab: 'rg', autorun: true, task: 'הלשונית "זום אאוט" פתוחה למטה. חכו כמה שניות, ואז נסו גם 0.9·Tc ו-1.1·Tc: כל טמפרטורה נשמרת כקו בגרף.' })}
  </div>
  <p><b>למה זה מסביר אוניברסליות:</b> בזום אאוט הפרטים הקטנים (צורת הסריג, J₂ קטן, סוג האטומים) נמחקים. מה שקובע לאן הבלוקים זורמים ליד נקודת השבת הוא רק הממד והסימטריה של הסדר. לכן כל המערכות עם אותו ממד ואותה סימטריה מקבלות את אותם מעריכים.</p>
  <div class="callout"><b>מה מדדנו</b> (L = 81, ממוצע על 40 תמונות): ב-0.85·T<sub>c</sub> ‏|m| עולה מ-0.75 ל-0.92 בשלוש רמות. ב-1.2·T<sub>c</sub> הוא יורד מ-0.03 לרעש של סריג אקראי. ב-T<sub>c</sub> הוא כמעט לא זז (0.22 עד 0.35, ובחלקו זה רעש של מעט בלוקים).
    <br><b>הסתייגות:</b> ברמה האחרונה יש רק 3×3 בלוקים, ולכן גם סריג אקראי לגמרי נותן |m| ≈ 0.27. הקו המקווקו בגרף מראה את הרעש הזה.</div>
  <h2>האטה קריטית: למה צריך יותר דגימות ממש ליד המעבר <span class="pill data">GPU</span></h2>
  <p>ליד T<sub>c</sub> האיים המסודרים גדולים, וכדי "לסדר מחדש" אי גדול צריך הרבה צעדים. לכן מדידות עוקבות דומות זו לזו, ומספר הדגימות <b>הבלתי-תלויות</b> קטן.
  מודדים את זה בזמן האוטוקורלציה τ: כמה צעדי מונטה קרלו (MCS) עוברים עד שהמערכת "שוכחת" את מצבה. מספר הדגימות הבלתי-תלויות הוא בערך <span class="ltr">N / 2τ</span>.</p>
  <div class="charts"><div class="chartbox tall"><canvas class="ac1"></canvas></div></div>
  <p class="cap actext"></p>
  <details class="deep"><summary>להעמקה: איך מחשבים τ</summary><div><p>מהסדרה ψ(t) בשיווי משקל מחשבים את פונקציית האוטוקורלציה ρ(t), וסוכמים τ<sub>int</sub> = ½ + Σ ρ(t) עד חלון שבו t ≥ 6τ (שיטת החלון של Sokal), כי ההמשך הוא רק רעש.
  זמן הרלקסציה גדל כמו ξ<sup>z</sup>, וב-T<sub>c</sub> הוא מוגבל בגודל הסריג: <span class="ltr">τ ∝ L<sup>z</sup></span>. זו גם הסיבה שבסריג 96 ליד T<sub>c</sub> הריצה הראשונה שלנו לא הגיעה לשיווי משקל (פרק 10).</p></div></details>
  ${modelBox(['התבדרות C ו-χ, מעריכים קריטיים, אוניברסליות', 'פרקטליות של איים ליד T<sub>c</sub>'],
     ['בניסוי ההתבדרות "מעוגלת" על ידי אי-הומוגניות ואי-סדר', 'מעריכים מדויקים דורשים סריגים גדולים מאוד וניתוח סקיילינג'])}`,
  setup(root) {
    zoomSetup(root);
    expSetup(root);
    acSetup(root);
    const D = R(), [c0, c1, c2, c3, cm] = PAL(), cols = [cm, c1, c0];
    if (!D.bcc) { ['.f1', '.f2', '.f3'].forEach(s => noData(root, s)); return; }
    const runs = Object.values(D.bcc), vl = { vlines: [{ x: 6.3544, label: 'Tc' }] };
    chartIn(root, '.f1', { x: 'T / J', y: 'C / k_B', title: 'חום סגולי' }, runs.map((s, i) => ({ name: `L=${s.L}`, x: s.T, y: s.C, color: cols[i], points: true })), vl);
    chartIn(root, '.f2', { x: 'T / J', y: 'χ', title: 'סוספטיביליות של הסדר' }, runs.map((s, i) => ({ name: `L=${s.L}`, x: s.T, y: s.chi, color: cols[i], points: true })), vl);
    chartIn(root, '.f3', { x: 'T / J', y: 'U', title: 'קומולנט בינדר – נקודת החיתוך = Tc' }, runs.map((s, i) => ({ name: `L=${s.L}`, x: s.T, y: s.U, color: cols[i], points: true })), { ...vl, legend: 'bl' });
    const cross = (a, b) => { const d = a.U.map((u, k) => u - b.U[k]); for (let k = 0; k < d.length - 1; k++) if (d[k] * d[k + 1] < 0) return a.T[k] + (a.T[k + 1] - a.T[k]) * d[k] / (d[k] - d[k + 1]); return NaN; };
    root.querySelector('.btab').innerHTML = runs.slice(0, -1).map((a, i) => { const b = runs[i + 1], x = cross(a, b);
      return `<tr><td>L=${a.L} × L=${b.L}</td><td class="num">${x.toFixed(4)}</td><td class="num">6.3544</td></tr>`; }).join('');
  } },


// ============================================================================ tune: change the model in the same window
{ id: 'tune', tq: 'מה קורה למעבר כשמשנים את המודל עצמו: את סימן הקשר, את השדה החיצוני ואת הממד?', title: 'שלושה כפתורים במודל',
  preset: { lattice: 'square', L: 64, xA: 0.5, J1: -1, Tr: 0.7, init: 'random', color: 'species', tab: 'time', autorun: true, adv: true,
    task: 'A–A נמשכים: האטומים נפרדים לאזור נחושת ולאזור אבץ, במקום לוח שחמט. נסו את הכפתורים מתחת לסימולציה.' },
  html: () => `
  <h1>שלושה כפתורים במודל: הקשר, השדה והממד</h1>
  <p class="lead">עד כאן שינינו רק את הטמפרטורה. כאן משנים את <b>המודל עצמו</b>, באותו חלון סימולציה, ורואים מה קורה למעבר. כל כפתור טוען את הדוגמה לחלון; את אותם פרמטרים אפשר לשנות ידנית ב"הגדרות מתקדמות".</p>
  <div class="labslot"></div>

  <h2>1. הסימן של J: סידור או הפרדת פאזות</h2>
  <div class="scen">
    <button class="btn showme" data-preset='{"lattice":"square","L":64,"xA":0.5,"J1":1,"Tr":0.7,"init":"random","color":"domain","tab":"time","autorun":true,"task":"A–B נמשכים: נוצר לוח שחמט, ותחומים בשני צבעים מתאחדים."}'>J &gt; 0: ‏A–B נמשכים (סידור)</button>
    <button class="btn showme" data-preset='{"lattice":"square","L":64,"xA":0.5,"J1":-1,"Tr":0.7,"init":"random","color":"species","tab":"time","autorun":true,"task":"A–A נמשכים: שני אזורים, אחד עשיר בנחושת ואחד עשיר באבץ."}'>J &lt; 0: ‏A–A נמשכים (הפרדה)</button>
    <button class="btn showme" data-preset='{"lattice":"square","L":64,"xA":0.3,"J1":-1,"Tr":0.6,"init":"random","color":"species","tab":"time","autorun":true,"task":"הרכב 0.3: טיפות עשירות ב-A בתוך מטריצה עשירה ב-B, שגדלות לאט."}'>J &lt; 0, הרכב 0.3 (טיפות)</button>
  </div>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">מה משתנה</h3>
      <p><b>J &gt; 0</b>: לכל אטום עדיף שכן מהסוג השני, ולכן נוצר <b>סדר</b> (פליז β, Cu₃Au). פרמטר הסדר הוא ההבדל בין שני תת-הסריגים.</p>
      <p><b>J &lt; 0</b>: לכל אטום עדיף שכן מאותו סוג, ולכן הסגסוגת <b>נפרדת לשתי פאזות</b> בהרכבים שונים: "פער מסיסות", כמו ב-Au–Ni. פרמטר הסדר הוא ההבדל בהרכב בין שני האזורים.</p></div>
    <div class="card"><h3 style="margin-top:0">מה נשאר אותו דבר</h3>
      <p>בסריג ריבועי (ובכל סריג שבנוי משני תת-סריגים) אפשר להפוך את סימן J פשוט "בשמות": מחליפים A↔B בכל אתר של תת-סריג אחד. לכן <b>T<sub>c</sub> והמעריכים זהים</b> (2.269 בסריג ריבועי, בהרכב ½), והעקומה במפת המעבר היא שוב העקומה של יאנג.</p>
      <p>מה שכן שונה הוא <b>הקינטיקה</b>: בהפרדה ההרכב של כל אזור חייב לזרום בדיפוזיה, והאזורים גדלים לאט (בערך כמו t<sup>1/3</sup>), לאט יותר מתחומי סידור (t<sup>1/2</sup>).</p></div>
  </div>

  <h2>2. שדה חיצוני: מה "השדה" של סגסוגת?</h2>
  <p>במגנט, השדה המגנטי h מעדיף כיוון אחד של הספינים. בסגסוגת האנלוג המדויק הוא <b>ההפרש בפוטנציאל הכימי</b> <span class="ltr">h = (μ<sub>A</sub> − μ<sub>B</sub>)/2</span>: הסגסוגת במגע עם מאגר שממנו אטום יכול להפוך מ-A ל-B ובחזרה, וההרכב כבר לא קבוע. ההמילטוניאן מקבל את האיבר <span class="ltr">−h Σσ<sub>i</sub></span>, בדיוק כמו במגנט.</p>
  <div class="scen">
    <button class="btn showme" data-preset='{"lattice":"square","L":48,"xA":0.5,"J1":-1,"dyn":"flip","h":0,"Tr":0.7,"init":"random","color":"species","tab":"time","autorun":true,"task":"h = 0: כל הדגימה בוחרת לבד להיות עשירה ב-A או ב-B (שבירת סימטריה ספונטנית). עקבו אחרי x_A בגרף."}'>h = 0: בחירה ספונטנית</button>
    <button class="btn showme" data-preset='{"lattice":"square","L":48,"xA":0.5,"J1":-1,"dyn":"flip","h":0.15,"Tr":0.7,"init":"random","color":"species","tab":"time","autorun":true,"task":"h קטן וחיובי: השדה בוחר את הצד, והדגימה הופכת עשירה ב-A."}'>h &gt; 0: השדה בוחר צד</button>
  </div>
  <div class="card"><h3 style="margin-top:0">לולאת היסטרזיס בשדה <span class="pill data">חי</span></h3>
    <p>הכפתור מזיז את h לאט מ-1.5− ל-1.5+ ובחזרה, ומודד את ההרכב x<sub>A</sub>: זו בדיוק לולאת המגנוט <span class="ltr">M(H)</span> של מגנט. מתחת ל-T<sub>c</sub> הדגימה "זוכרת" את הצד שלה, ונוצרת לולאה. מעל T<sub>c</sub> אין לולאה.</p>
    <div class="scen"><button class="btn primary bhloop" data-r="0.7">הריצו לולאה ב-0.7·T<sub>c</sub></button><button class="btn bhloop" data-r="1.3">הריצו לולאה ב-1.3·T<sub>c</sub></button></div>
    <div class="charts"><div class="chartbox tall"><canvas class="hl"></canvas></div><p class="cap hltext">הלולאה תופיע כאן.</p></div></div>
  <div class="callout warn"><b>ומה עם שדה מגנטי או חשמלי אמיתי?</b> נחושת, זהב ואבץ אינם מגנטיים, ולכן לשדה מגנטי אין כמעט השפעה על הסידור הכימי שלהם. שדה חשמלי נחסם בתוך מתכת (מיסוך) ולא מגיע לאטומים בפנים. מה שכן משפיע בסגסוגת אמיתית הוא <b>מאמץ ולחץ</b>, אבל הם משנים את גודל הסריג, וזה מחוץ למודל איזינג עם סריג קשיח. לכן ה"שדה" של המודל שלנו הוא הפוטנציאל הכימי.</div>

  <h2>3. הממד: שרשרת, שכבות וגביש</h2>
  <div class="scen">
    <button class="btn showme" data-preset='{"lattice":"chain","L":256,"xA":0.5,"Tr":0.5,"init":"ordered","color":"species","tab":"time","autorun":true,"task":"שרשרת: כל שורה היא השרשרת ברגע אחד, והזמן יורד למטה. גבולות בין תחומים נודדים, והסדר לא שורד."}'>שרשרת (1D)</button>
    <button class="btn showme" data-preset='{"lattice":"layered","L":16,"xA":0.5,"J2":0,"Tr":0.8,"init":"random","color":"domain","tab":"time","autorun":true,"task":"שכבות בלי קשר ביניהן: כל שכבה מסתדרת לבד, כמו דו-ממד."}'>שכבות נפרדות (J⊥ = 0)</button>
    <button class="btn showme" data-preset='{"lattice":"layered","L":16,"xA":0.5,"J2":0.1,"Tr":0.8,"init":"random","color":"domain","tab":"time","autorun":true,"task":"קשר חלש בין שכבות: השכבות מתחילות להסכים זו עם זו."}'>קשר חלש (J⊥ = 0.1)</button>
    <button class="btn showme" data-preset='{"lattice":"sc","L":16,"xA":0.5,"Tr":0.8,"init":"random","color":"domain","tab":"time","autorun":true,"task":"גביש קובי פשוט: הקשר זהה בכל הכיוונים."}'>גביש (J⊥ = J)</button>
  </div>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">שרשרת: אין מעבר בכלל</h3>
      <p>בשרשרת חד-ממדית גבול אחד בין תחומים עולה אנרגיה קבועה (2J), אבל יש N מקומות לשים אותו, כלומר רווח אנטרופיה <span class="ltr">ln N</span>. בכל T &gt; 0 האנטרופיה מנצחת, ולכן <b>אין סדר ארוך-טווח ואין T<sub>c</sub></b> (איזינג, 1925). החום הסגולי הוא גבעה חלקה, <span class="ltr">C = (J/T)² / cosh²(J/T)</span>, בלי שום שיא חד. נסו סריקה בלשונית "סריקת T".</p></div>
    <div class="card"><h3 style="margin-top:0">שכבות: מדו-ממד לתלת-ממד</h3>
      <p>בסריג השכבות J⊥ הוא הקשר בין שכבות סמוכות. מדדנו את שיא החום הסגולי (סריג 12, הערכה ולא T<sub>c</sub> מדויק):</p>
      <table class="t"><tr><th>J⊥ / J</th><td>0</td><td>0.03</td><td>0.1</td><td>0.3</td><td>1</td></tr>
        <tr><th>שיא C ב-T</th><td class="num">2.30</td><td class="num">2.40</td><td class="num">2.70</td><td class="num">3.10</td><td class="num">4.30</td></tr></table>
      <p class="cap">הערכים המדויקים בשני הקצוות: 2.269 (דו-ממד) ו-4.511 (קובי פשוט). כבר קשר חלש מעלה את המעבר, והופך אותו לתלת-ממדי: ליד T<sub>c</sub> התנודות מתפשטות לאורך שכבות רבות.</p></div>
  </div>
  <div class="callout"><b>קשר ל-MXene:</b> חומרים שכבתיים כמו פאזות MAX ו-MXene הם בדיוק המקרה של "שכבות". למשל ב-Mo₂TiAlC₂ הסדר הכימי הוא בין שכבות (Ti בשכבה האמצעית). כשמפרידים את השכבות ל-MXene, הקשר ביניהן נחלש מאוד, ותנודות דו-ממדיות הופכות לחשובות יותר.</div>
  ${modelBox(['הפרדת פאזות ופער מסיסות מאותו המילטוניאן (J < 0)', 'השדה h כפוטנציאל כימי: לולאת היסטרזיס כמו במגנט', 'אין מעבר בשרשרת; מעבר מדו-ממד לתלת-ממד בשכבות'],
     ['שדה מגנטי, שדה חשמלי ומאמץ אמיתיים', 'הרכב שתלוי בקינטיקה של המאגר (כאן ההחלפה עם המאגר מיידית)', 'T<sub>c</sub> של השכבות הוא הערכה מסריג אחד'])}`,
  setup(root, lab) {
    const [c0, , c2, , cm] = PAL();
    const ch = chartIn(root, '.hl', { x: 'h  (שדה = הפרש פוטנציאל כימי)', y: 'x_A  (הרכב)', yr: [0, 1], xr: [-1.6, 1.6], title: 'לולאת היסטרזיס בשדה' }, []);
    let run = null;
    const stop = () => { if (run) { clearInterval(run.timer); run = null; } };
    this.leave = () => stop();
    root.querySelectorAll('.bhloop').forEach(b => b.onclick = () => {
      stop();
      const r = +b.dataset.r, hs = [];
      for (let k = 0; k <= 30; k++) hs.push(-1.5 + 3 * k / 30);
      for (let k = 29; k >= 0; k--) hs.push(-1.5 + 3 * k / 30);
      lab.mount(labSlot(), { lattice: 'square', L: 32, xA: 0.5, J1: -1, dyn: 'flip', h: -1.5, Tr: r, init: 'random', color: 'species', tab: 'time', reload: true, autorun: true,
        task: `הלולאה רצה ב-${r}·Tc: השדה h עולה ואחר כך יורד. צפו מתי הדגימה "מתהפכת".` });
      const pts = { up: [], dn: [] }; let i = 0, acc = [];
      run = { timer: null };
      lab.listen(m => { if (run && m.x !== undefined && m.running) acc.push(m.x); });
      run.timer = setInterval(() => {
        if (!labSlot() || !lab.el.isConnected) return stop();
        if (acc.length >= 2) {      // average only the settled second half of the step
          const h = hs[i], tail = acc.slice(acc.length >> 1), x = tail.reduce((a, v) => a + v, 0) / tail.length;
          (i <= 30 ? pts.up : pts.dn).push([h, x]); acc = []; i++; }
        if (i >= hs.length) { stop(); finish(r); }
        else { lab.p.h = hs[i]; lab.engine.send('set', { h: hs[i] }); }
        draw();
      }, 400);
      const draw = () => ch.set([
        { name: 'h עולה', x: pts.up.map(p => p[0]), y: pts.up.map(p => p[1]), color: c0, points: true },
        { name: 'h יורד', x: pts.dn.map(p => p[0]), y: pts.dn.map(p => p[1]), color: c2, points: true }], { legend: 'tl' });
      const finish = r => {
        // the field where x passes 1/2, interpolated between the two neighbouring steps
        const cross = arr => { for (let k = 1; k < arr.length; k++) { const [h0, x0] = arr[k - 1], [h1, x1] = arr[k];
          if ((x0 - 0.5) * (x1 - 0.5) <= 0 && x1 !== x0) return h0 + (h1 - h0) * (0.5 - x0) / (x1 - x0); } return null; };
        const hu = cross(pts.up), hd = cross(pts.dn), w = hu !== null && hd !== null ? Math.abs(hu - hd) : null;
        root.querySelector('.hltext').innerHTML = w === null ? 'הלולאה הסתיימה.'
          : `ההרכב עבר את ½ ב-h ≈ ${hu.toFixed(2)} בעלייה וב-h ≈ ${hd.toFixed(2)} בירידה. ` + (r < 1
            ? `<b>לולאה ברוחב ${w.toFixed(2)}</b>: מתחת ל-T<sub>c</sub> יש שתי פאזות יציבות (עשירה ב-A ועשירה ב-B), והמעבר מאחת לשנייה דורש גרעין, כמו בהיסטרזיס של Cu₃Au.`
            : `<b>רוחב ${w.toFixed(2)}, כמעט אפס</b>: מעל T<sub>c</sub> יש פאזה אחת, וההרכב עוקב אחרי השדה בצורה חלקה. הרוחב הקטן שנשאר הוא פיגור של המדידה, כי השדה זז בקצב סופי.`);
      };
      root.querySelector('.hltext').textContent = 'הלולאה רצה…';
    });
  } },

// ============================================================================ 6
{ id: 'landau', tq: 'למה מעבר אחד חד והשני רציף?', group: 'למה?', title: 'תורת לנדאו',
  preset: null,
  html: () => `
  <div class="kicker">פרק 6 · למה?</div>
  <h1>סימטריה קובעת את סוג המעבר</h1>
  <p class="lead">לנדאו (1937): ליד המעבר אפשר לכתוב את האנרגיה החופשית כטור חזקות בפרמטר הסדר η. <b>אילו איברים מותרים</b> בטור – זה עניין של סימטריה בלבד.</p>
  <div class="eq">F(η) = a(T − T<sub>0</sub>) η² − b η³ + c η⁴</div>
  <div class="grid2">
    <div class="card">
      <div class="ctl" style="border:0;padding:0">
        <div class="sl"><span>טמפרטורה</span><input type="range" class="lT" min="0.6" max="1.8" step="0.005" value="1.3"><output class="olT"></output></div>
        <div class="sl"><span>איבר מעוקב b</span><input type="range" class="lb" min="0" max="1.5" step="0.01" value="0"><output class="olb"></output></div>
      </div>
      <div class="row" style="display:flex;gap:8px;margin:8px 0"><button class="btn small lB2">B2 (b = 0)</button><button class="btn small lL12">L1₂ (b > 0)</button><button class="btn small lplay">▶ הנפש קירור</button></div>
      <div class="chartbox tall"><canvas class="lF"></canvas></div>
      <p class="cap">הנקודה = המינימום (המצב שהמערכת בוחרת). </p>
    </div>
    <div class="card">
      <div class="chartbox tall"><canvas class="lEta"></canvas></div>
      <div class="callout lverdict"></div>
    </div>
  </div>
  ${landscapeHTML()}
  <h2>למה ב-B2 אין איבר מעוקב וב-L1₂ יש?</h2>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">B2: η → −η</h3><p>להחליף את שני תתי-הסריג (Cu בפינות ↔ Cu במרכז) נותן מצב שקול בדיוק. לכן F(η) = F(−η), וכל חזקה אי-זוגית אסורה: <b>b = 0 ⇒ רציף</b>.</p></div>
    <div class="card"><h3 style="margin-top:0">L1₂: ארבעה וריאנטים</h3><p>פרמטר הסדר הוא בעל שלושה רכיבים (η₁,η₂,η₃). הסימטריה של fcc <b>מתירה</b> את הצירוף η₁η₂η₃ – איבר מעוקב. ואיבר מעוקב תמיד גורם ל<b>קפיצה</b>: מעבר מסדר ראשון.</p></div>
  </div>
  <div class="callout warn"><b>אבל זהירות:</b> לנדאו הוא תאוריית שדה ממוצע – הוא מתעלם מתנודות. בדו-ממד התנודות יכולות לנצח את האיבר המעוקב: בסריג המשולשי בכיסוי ⅓ יש איבר מעוקב, ובכל זאת המעבר רציף (פרק 8).</div>
  ${modelBox(['איזינג נותן את הסימטריה הנכונה ⇒ סוג מעבר נכון בתלת-ממד'], ['לנדאו עצמו לא נותן מספרים (a, b, c) – רק צורה', 'מתעלם מתנודות: נכשל ליד T<sub>c</sub> ובדו-ממד'])}`,
  setup(root) {
    const lT = root.querySelector('.lT'), lb = root.querySelector('.lb');
    const cF = new Chart(root.querySelector('.lF'), { x: 'η  (פרמטר סדר)', y: 'F(η)', yr: [-0.08, 0.14] });
    const cE = new Chart(root.querySelector('.lEta'), { x: 'T / T₀', y: 'η במינימום', yr: [0, 1.2], title: 'פרמטר הסדר כפונקציה של הטמפרטורה' });
    const draw = () => {
      const T = +lT.value, b = +lb.value; root.querySelector('.olT').textContent = T.toFixed(3); root.querySelector('.olb').textContent = b.toFixed(2);
      const xs = [...Array(241).keys()].map(k => -0.6 + k / 240 * 1.9);
      const m = Theory.landauMin(T, b);
      const Ts = [...Array(301).keys()].map(k => 0.6 + k / 300 * 1.2), mins = Ts.map(t => Theory.landauMin(t, b).eta);
      const [c0, , c2] = PAL();
      cF.set([{ x: xs, y: xs.map(e => Theory.landau(e, T, b)), color: c0, width: 2.5 },
        { x: [m.eta], y: [m.F], color: c2, points: true, line: false, r: 7 }]);
      const T1 = 1 + b * b / 4;
      cE.set([{ x: Ts, y: mins, color: c0, width: 2.5 }, { x: [T], y: [m.eta], color: c2, points: true, line: false, r: 6 }],
        { vlines: [{ x: b > 0 ? T1 : 1, label: b > 0 ? 'T₁ (קפיצה)' : 'T₀' }] });
      root.querySelector('.lverdict').innerHTML = b < 0.005
        ? '<b>b = 0 ⇒ מעבר רציף</b>המינימום זז ברציפות מ-0 כשמקררים מתחת ל-T₀. η ∝ (T₀−T)<sup>1/2</sup> (β = ½ של שדה ממוצע).'
        : `<b>b > 0 ⇒ מעבר מסדר ראשון</b>מופיע מינימום שני, והוא הופך לעמוק יותר ב-T₁ = T₀ + b²/(4ac) = ${T1.toFixed(3)}. η <b>קופץ</b> מ-0 ל-${(b / 2).toFixed(2)}. בין שני המינימומים יש מחסום ⇒ היסטרזיס.`;
    };
    lT.oninput = lb.oninput = draw;
    landscapeSetup(root);
    root.querySelector('.lB2').onclick = () => { lb.value = 0; draw(); };
    root.querySelector('.lL12').onclick = () => { lb.value = 1.2; draw(); };
    root.querySelector('.lplay').onclick = () => {
      let T = 1.75; clearInterval(this._a);
      this._a = setInterval(() => { T -= 0.004; lT.value = T; draw(); if (T < 0.7) clearInterval(this._a); }, 25);
    };
    draw();
  },
  leave() { clearInterval(this._a); } },

// ============================================================================ 7
{ id: 'meanfield', tq: 'למה התאוריה הפשוטה טועה במיקום ובסוג המעבר?', group: 'למה?', title: 'איפה השדה הממוצע נכשל',
  preset: { lattice: 'bcc', L: 10, xA: 0.5, Tr: 1.0, init: 'random', color: 'species', tab: 'scan', autorun: false , task: "פתחו '🌡 מול טמפרטורה' ולחצו 'סרוק בקירור'." },
  html: () => `
  <div class="kicker">פרק 7 · תאוריה מול סימולציה</div>
  <h1>Bragg–Williams: אותו מודל, בלי תנודות</h1>
  <p class="lead">תאוריית Bragg–Williams (1934) פותרת את <b>אותו</b> מודל איזינג בהנחה אחת: כל אטום "רואה" רק את <b>הממוצע</b> של שכניו. בלי תנודות ובלי סדר קצר-טווח. כמה זה עולה?</p>
  <div class="row" style="display:flex;gap:8px;flex-wrap:wrap" >
    <div class="seg mfsel"><button data-v="bcc" class="on">bcc (פליז β)</button><button data-v="fcc">fcc (Cu₃Au)</button><button data-v="square">ריבועי 2D</button></div>
  </div>
  <div class="charts" style="margin-top:10px"><div><div class="chartbox tall"><canvas class="m1"></canvas></div><div class="hero-keys mfkey"></div></div><div class="card mftext"></div></div>
  <table class="t"><tr><th>מערכת</th><th>T<sub>c</sub> שדה ממוצע</th><th>T<sub>c</sub> מונטה קרלו / מדויק</th><th>הגזמה</th><th>סוג (שדה ממוצע)</th><th>סוג (אמיתי)</th></tr>
    <tr><td>ריבועי 2D</td><td class="num">4.00</td><td class="num">2.269</td><td class="num">+76%</td><td>רציף</td><td>רציף <span class="ok">✓</span></td></tr>
    <tr><td>bcc (CuZn)</td><td class="num">8.00</td><td class="num">6.354</td><td class="num">+26%</td><td>רציף</td><td>רציף <span class="ok">✓</span></td></tr>
    <tr><td>fcc ¼ (Cu₃Au)</td><td class="num">3.28</td><td class="num">1.81</td><td class="num">+81%</td><td>חד</td><td>חד <span class="ok">✓</span></td></tr>
    <tr><td>משולשי ⅓ (2D)</td><td class="num">2.73</td><td class="num">‎≈1.37</td><td class="num">+99%</td><td>חד</td><td><b>רציף</b> <span class="no">✗</span></td></tr></table>
  <h2>למה הטעות גדלה דווקא במקומות המעניינים?</h2>
  <ul>
    <li><b>סדר קצר-טווח "גונב" אנרגיה:</b> מעל T<sub>c</sub> כבר יש העדפה מקומית לשכן שונה (α₁ &lt; 0). התאוריה לא רואה אותה, ולכן חושבת שאי-הסדר "יקר" יותר ממה שהוא – ומנבאת מעבר בטמפרטורה גבוהה מדי.</li>
    <li><b>תסכול (fcc):</b> במשולש של שכנים אי אפשר שכל הזוגות יהיו שונים. הקורלציות המקומיות מסובכות במיוחד, והממוצע מפספס אותן לגמרי.</li>
    <li><b>ממד נמוך (2D):</b> לכל אטום פחות שכנים ⇒ הממוצע פחות מייצג ⇒ התנודות חזקות יותר.</li>
  </ul>
  <div class="callout"><b>המלצה מעשית:</b> שדה ממוצע טוב לאינטואיציה ולסוג המעבר בתלת-ממד – לא למספרים. כיול J מתוך T<sub>c</sub> ניסיוני בעזרת Bragg–Williams נותן J שגוי ב-26%–80%. למספרים: מונטה קרלו, או שיטת CVM (Kikuchi) שמתחשבת בקורלציות בתוך אשכולות.</div>
  <p>נסו בסימולציה: "🌡 סריקת טמפרטורה" → "סרוק בקירור". הקו המקווקו הוא Bragg–Williams לאותה מערכת.</p>
  <div class="labslot"></div>
  ${modelBox(['איזינג + מונטה קרלו כולל את כל התנודות של המודל', 'ההשוואה מבודדת את תפקיד התנודות בלבד (אותו מודל!)'],
     ['גם מונטה קרלו "מושלם" לא יתאים לניסוי בלי כיול J ותוספות פיזיקליות'])}`,
  setup(root, lab) {
    const D = R(), [c0, c1, c2, c3, cm] = PAL(); const c = new Chart(root.querySelector('.m1'), { x: 'T / J', y: 'ψ', yr: [0, 1.02] });
    const SYS = {
      bcc: { n: 2, z: 8, x: 0.5, Tc: 6.3544, Tbw: 8, data: D.bcc, lab: { lattice: 'bcc', L: 10, xA: 0.5 },
        txt: 'פליז β: אין תסכול ⇒ הטעות "רק" 26% ב-T<sub>c</sub>. הצורה הכללית (ירידה רציפה) נכונה, אבל ליד T<sub>c</sub> הסימולציה יורדת חד יותר (β ≈ 0.33 ולא ½).' },
      fcc: { n: 4, z: 12, x: 0.25, Tc: 1.81, Tbw: 3.28, data: D.fcc_heat, lab: { lattice: 'fcc', L: 8, xA: 0.25 },
        txt: 'Cu₃Au: שתי התאוריות מסכימות שהמעבר <b>חד</b> – אבל השדה הממוצע מגזים ב-81% ב-T<sub>c</sub>. התסכול בסריג fcc מוריד את T<sub>c</sub> כמעט בחצי.' },
      square: { n: 2, z: 4, x: 0.5, Tc: 2.269, Tbw: 4, data: D.square, lab: { lattice: 'square', L: 48, xA: 0.5 }, exact: true,
        txt: 'דו-ממד: כאן יש פתרון מדויק (אונסאגר, כתום). השדה הממוצע מגזים ב-76% – ככל שהממד נמוך, התנודות חשובות יותר.' },
    };
    const show = (k, load = true) => {
      const s = SYS[k], Ts = [...Array(200).keys()].map(i => 0.3 * s.Tc + i / 199 * (1.15 * s.Tbw - 0.3 * s.Tc));
      const ser = [{ name: 'שדה ממוצע (BW)', x: Ts, y: Theory.bwCurve(Ts, s.n, s.z, s.x).map(b => b.psi), color: cm, dash: [6, 4], width: 2.2 }];
      if (s.exact) ser.push({ name: 'מדויק (אונסאגר)', x: Ts, y: Ts.map(Theory.yang), color: c2, width: 1.8 });
      // prefer the wide-range scan (whole temperature axis); otherwise the narrow window around Tc
      const W = D.wide || {}, wide = k === 'bcc' ? W.bcc : k === 'fcc' ? W.fcc_heat : null;
      // square: the short L=96 run is not equilibrated near Tc (see "under the hood"); use the long run or L=48
      const sq = k === 'square' && ((D.square_long && D.square_long.heat) || (D.square && D.square['48']));
      const r = wide || sq || (s.data && s.data[Object.keys(s.data).pop()]);
      if (r) ser.push({ name: 'מונטה קרלו', x: r.T, y: r.psi, color: c0, points: true, line: false });
      c.set(ser, { vlines: [{ x: s.Tc, label: 'Tc (MC)' }, { x: s.Tbw, label: 'Tc (BW)' }], legend: 'none' });
      // legend below the chart: no corner of this plot is free of data
      const key = root.querySelector('.mfkey');
      if (key) key.innerHTML = ser.filter(x => x.name).map(x => `<span><i style="background:${x.color}${x.dash ? ';height:2px' : ''}"></i>${x.name}</span>`).join('');
      root.querySelector('.mftext').innerHTML = `<p>${s.txt}</p><p class="cap">נקודות: נתוני GPU ${wide ? 'על כל טווח הטמפרטורות' : 'בטווח הצר שנמדד סביב T<sub>c</sub>'}. קו מקווקו: פתרון נומרי של Bragg–Williams (מזעור F = E − TS על פני ריכוזי תתי-הסריג).</p>`;
      if (load) { lab.load({ ...s.lab, Tr: 1.0, autorun: false }); lab.clickSeg('tab', 'scan'); }   // not on page load: the page's own scenario stays in the window
    };
    root.querySelector('.mfsel').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      root.querySelectorAll('.mfsel button').forEach(x => x.classList.toggle('on', x === b)); show(b.dataset.v); });
    show('bcc', false);
  } },

// ============================================================================ 8
{ id: 'dimension', tq: 'איך הממד משנה את סוג המעבר?', group: 'למה?', title: 'הממד משנה הכול',
  preset: { lattice: 'triangular', L: 36, xA: 1 / 3, Tr: 0.8, init: 'random', color: 'domain', tab: 'time', autorun: true , task: "לחצו ❄ קירור איטי וצפו בשלושת צבעי התחומים." },
  html: () => `
  <div class="kicker">פרק 8 · דו-ממד מול תלת-ממד</div>
  <h1>כשהתנודות מנצחות את לנדאו</h1>
  <p class="lead">סריג משולשי בכיסוי ⅓ (למשל אטומי קריפטון על משטח גרפיט): המבנה המסודר <span class="ltr">√3×√3</span> יש לו <b>3 וריאנטים</b> – בדיוק כמו בסימטריה של L1₂, יש איבר מעוקב בלנדאו. שדה ממוצע מנבא מעבר <b>חד</b>.</p>
  <div class="labslot"></div>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">מה קורה באמת</h3>
      <p>בדו-ממד המודל שייך למחלקת <b>Potts עם 3 מצבים</b>, שמעברו <b>רציף</b> (Baxter, פתרון מדויק). התנודות בדו-ממד חזקות מספיק כדי "למחוק" את האיבר המעוקב.</p>
      <p>הניסוי מסכים: מעבר Kr/גרפיט רציף, עם מעריך α = 0.34±0.01 (תחזית Potts-3: ⅓).</p></div>
    <div class="card"><h3 style="margin-top:0">הלקח</h3>
      <p>אותה סימטריה (איבר מעוקב):</p>
      <ul><li>תלת-ממד (Cu₃Au) ⇒ <b>חד</b></li><li>דו-ממד (משולשי ⅓) ⇒ <b>רציף</b></li></ul>
      <p class="cap">ככל שהממד נמוך יותר, תאוריות "ממוצע" מאבדות תוקף. זה המניע להשתמש בסימולציה ולא רק בתאוריה.</p></div>
  </div>
  <div class="charts"><div class="chartbox tall"><canvas class="d1"></canvas></div><div class="chartbox tall"><canvas class="d2"></canvas></div></div>
  <p class="cap">נתוני GPU לסריג המשולשי בשלושה גדלים: הסדר נעלם סביב T ≈ 1.33–1.36 – הרבה מתחת למה שהשדה הממוצע (מקווקו) מנבא.</p>
  <h2>ההכרעה: חד או רציף? שלושה גדלי סריג <span class="pill data">GPU</span></h2>
  <p>בסריג יחיד הירידה של ψ נראית תלולה, ומעבר רציף ומעבר חד חלש נראים דומים. לכן הרצנו L = 24, 48, 72 (עד 5,184 אטומים), בחימום ובקירור.</p>
  <div class="charts"><div class="chartbox tall"><canvas class="d3"></canvas></div>
    <div class="card"><table class="t"><tr><th>גודל</th><th>C<sub>max</sub></th><th>גדל פי</th><th>אילו היה חד (∝L²)</th><th>Potts-3 (∝L<sup>0.4</sup>)</th></tr><tbody class="ctab"></tbody></table>
    <p class="cap tritext"></p></div></div>
  <div class="callout good"><b>המסקנה: המעבר רציף</b>, כפי ש-Potts-3 מנבא וכפי שנמדד ב-Kr על גרפיט – למרות שלנדאו (איבר מעוקב) מנבא מעבר חד. שימו לב: מסריג אחד (L=48) לא היה אפשר להכריע.</div>
  <details class="deep"><summary>להעמקה: Mermin–Wagner ומה מותר בדו-ממד</summary><div><p>בדו-ממד סדר ארוך-טווח של סימטריה <b>רציפה</b> אסור (Mermin–Wagner). כאן הסימטריה <b>בדידה</b> (3 וריאנטים), ולכן סדר מותר – אבל התנודות עדיין חזקות מספיק כדי לשנות את סוג המעבר.</p></div></details>
  ${modelBox(['סוג המעבר בדו-ממד (Potts-3) – תואם לניסוי Kr/גרפיט'], ['אינטראקציה עם המשטח (פוטנציאל מחזורי) מוכנסת רק דרך הסריג', 'שכבות ספוחות אמיתיות יכולות גם "להתיך" (לא רק סדר–אי-סדר)'])}`,
  setup(root) {
    const D = R(), [c0, , c2, , cm] = PAL();
    if (!D.tri) { noData(root, '.d1'); noData(root, '.d2'); return; }
    const s = D.tri[Object.keys(D.tri)[0]], Ts = [...Array(150).keys()].map(i => 0.9 + i / 149 * 2.0);
    const Z = D.tri_sizes, Ls = Z ? Object.keys(Z.sizes).sort((a, b) => a - b) : [], cols = [cm, c0, c2];
    const szs = Ls.map((L, i) => ({ L: +L, d: Z.sizes[L], col: cols[i % 3] }));
    chartIn(root, '.d1', { x: 'T / J', y: 'ψ', yr: [0, 1.02], title: 'משולשי ⅓: פרמטר סדר' },
      [...(szs.length ? szs.map(o => ({ name: `L=${o.L}`, x: o.d.T, y: o.d.psi_heat, color: o.col, points: true }))
                      : [{ name: 'מונטה קרלו GPU', x: s.T, y: s.psi, err: s.psi_err, color: c0, points: true }]),
       { name: 'Bragg–Williams', x: Ts, y: Theory.bwCurve(Ts, 3, 6, 1 / 3).map(b => b.psi), color: cm, dash: [6, 4] }], { legend: 'bl' });
    chartIn(root, '.d2', { x: 'T / J', y: 'C / k_B', title: 'חום סגולי' },
      szs.length ? szs.map(o => ({ name: `L=${o.L}`, x: o.d.T, y: o.d.C, color: o.col, points: true })) : [{ x: s.T, y: s.C, color: c2, points: true }]);
    if (!szs.length) { noData(root, '.d3'); return; }
    chartIn(root, '.d3', { x: 'T / J', y: 'U', title: 'קומולנט בינדר: החיתוך = Tc' },
      szs.map(o => ({ name: `L=${o.L}`, x: o.d.T, y: o.d.U, color: o.col, points: true })), { legend: 'bl' });
    const cm_ = szs.map(o => Math.max(...o.d.C));
    root.querySelector('.ctab').innerHTML = szs.map((o, i) => i === 0 ? `<tr><td>L=${o.L}</td><td class="num">${cm_[0].toFixed(2)}</td><td>–</td><td>–</td><td>–</td></tr>` :
      `<tr><td>L=${o.L}</td><td class="num">${cm_[i].toFixed(2)}</td><td class="num">×${(cm_[i] / cm_[i - 1]).toFixed(2)}</td><td class="num">×${((o.L / szs[i - 1].L) ** 2).toFixed(2)}</td><td class="num">×${((o.L / szs[i - 1].L) ** 0.4).toFixed(2)}</td></tr>`).join('');
    const cr = (Z.crossings || []).map(c => `${c[2].toFixed(3)} (L=${c[0]}×${c[1]})`).join(', ');
    const gaps = szs.map(o => o.d.max_heat_cool_gap).filter(g => g !== undefined);
    const big = szs[szs.length - 1], longRun = big && big.d.long;
    const r72 = szs.length > 1 ? cm_[cm_.length - 1] / cm_[cm_.length - 2] : NaN, potts = szs.length > 1 ? (big.L / szs[szs.length - 2].L) ** 0.4 : NaN;
    root.querySelector('.tritext').innerHTML = `<b>החום הסגולי גדל לאט</b> – הרבה מתחת לקצב L² של מעבר חד, וקרוב לקצב של Potts-3. ` +
      (longRun ? `<br><b>בדיקת שיווי משקל ב-L=${big.L}:</b> בריצה הראשונה (${(big.d.short_n_eq || 4000).toLocaleString('en')} MCS לשיווי משקל) השיא היה ${big.d.short_Cmax ? big.d.short_Cmax.toFixed(2) : '–'} ופער חימום–קירור ${big.d.short_gap ? big.d.short_gap.toFixed(3) : '–'} J – חשוד. הרצנו שוב פי 10 יותר זמן (${big.d.n_eq.toLocaleString('en')} MCS): השיא עלה ל-${cm_[cm_.length - 1].toFixed(2)}, הפער ירד ל-${big.d.max_heat_cool_gap.toFixed(3)} J, וחימום וקירור נותנים כעת אותו ψ. כלומר הריצה הקצרה <b>לא</b> הגיעה לשיווי משקל, בגלל האטה קריטית (פרק 5). אחרי התיקון היחס בין L=${szs[szs.length - 2].L} ל-L=${big.L} הוא ×${r72.toFixed(2)}, קרוב ל-×${potts.toFixed(2)} של Potts-3.`
               : `(ב-L=72 מעט פחות; ייתכן שהסריג הגדול לא הגיע לשיווי משקל מלא ליד T<sub>c</sub>, בגלל האטה קריטית.)`) + `
      <br><b>חיתוכי בינדר:</b> ${cr} ⇒ <span class="ltr">T<sub>c</sub> ≈ ${(Z.crossings || []).length ? (Z.crossings.reduce((a, c) => a + c[2], 0) / Z.crossings.length).toFixed(2) : '–'}</span> (מרווח הטמפרטורות 0.025, ולכן הדיוק בערך ±0.02).
      <br><b>היסטרזיס:</b> פער האנרגיה בין חימום לקירור ${gaps.map(g => g.toFixed(3)).join(', ')} J – פי 30 ויותר קטן מהחום הכמוס של Cu₃Au (‏~0.33). במעבר חד הפער היה נשאר; כאן הוא קטן, ובסריג הגדול הוא עוד קטֵן כשהריצה ארוכה יותר. לכן אין סימן למעבר מסדר ראשון: מה שנראה בריצה קצרה כהיסטרזיס היה תחומים של שלושת הווריאנטים שלא הספיקו להתאחד.`;
  } },

// ============================================================================ 9
{ id: 'kinetics', tq: 'כמה זמן לוקח לסדר להיווצר אחרי שחוצים את T<sub>c</sub>?', group: 'זמן', title: 'קינטיקה: איך מגיעים לסדר',
  preset: { lattice: 'square', L: 96, xA: 0.5, Tr: 3, init: 'random', color: 'domain', tab: 'time', autorun: false , task: "לחצו ⚡ הקפאה וצפו בתחומים גדלים. נסו גם ⚙ הגדרות מתקדמות ← דינמיקה: החלפת שכנים." },
  html: () => `
  <div class="kicker">פרק 9 · מימד הזמן</div>
  <h1>מה קורה כשמקררים מהר?</h1>
  <p class="lead">תרמודינמיקה אומרת <b>מה</b> המצב הסופי; קינטיקה אומרת <b>כמה זמן</b> לוקח להגיע אליו. לחצו "⚡ הקפאה" וצפו בסדר נוצר בהרבה מקומות בבת אחת.</p>
  <div class="labslot"></div>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">תחומים אנטי-פאזה</h3>
      <p>כל אזור "בוחר" וריאנט משלו (צבע בצביעת התחומים). היכן שאזורים נפגשים נוצר <b>גבול אנטי-פאזה</b>. הגבולות עולים אנרגיה ולכן מתכווצים לאט: גודל התחום גדל כמו <span class="ltr">ℓ ∝ t<sup>1/2</sup></span> (Allen–Cahn).</p></div>
    <div class="card"><h3 style="margin-top:0">שני סוגי "זמן" בסימולציה</h3>
      <p><b>החלפה גלובלית:</b> כל אטום יכול להחליף מקום עם כל אטום – לא פיזיקלי, אבל מגיע לשיווי משקל מהר. מתאים לתרמודינמיקה.</p>
      <p><b>החלפת שכנים:</b> רק שכנים מחליפים – כמו דיפוזיה. מתאים לקינטיקה. (⚙ הגדרות → דינמיקה)</p></div>
  </div>
  <div class="callout warn"><b>מה חסר:</b> בסגסוגת אמיתית אטומים זזים דרך <b>חללים</b> (vacancies), וקצב הדיפוזיה תלוי באנרגיית שפעול. לכן "צעד מונטה קרלו" אינו שנייה; כדי לתרגם לזמן אמיתי צריך מודל קינטי משלים.</div>
  <h2>השוואת הקפאות: לאן מקררים, ובאיזו דרך</h2>
  <p>כל כפתור מריץ ניסוי אחד (סריג 128×128, הרכב ½, <b>החלפת שכנים</b> כמו בדיפוזיה) ומוסיף את התוצאה כקו לגרפים. כך משווים על אותם צירים: הקפאה לעומק שונה, קירור איטי לאותה טמפרטורה, וחימום מהיר של גביש מסודר. הסריג מוצג כאן ליד הכפתורים, כך שאפשר לעבור מניסוי לניסוי בלי לגלול.</p>
  <div class="qkrow">
  <figure class="qkview"><canvas class="qkmini" role="img" aria-label="הסריג של הניסוי הנוכחי"></canvas><figcaption class="cap qkstat" aria-live="polite">בחרו ניסוי.</figcaption></figure>
  <div class="scen qkbtns">
    <button class="btn bq" data-k="q20">הקפאה ל-0.2·T<sub>c</sub></button>
    <button class="btn bq" data-k="q50">הקפאה ל-0.5·T<sub>c</sub></button>
    <button class="btn bq" data-k="q80">הקפאה ל-0.8·T<sub>c</sub></button>
    <button class="btn bq" data-k="q95">הקפאה ל-0.95·T<sub>c</sub></button>
    <button class="btn bq" data-k="s20">קירור איטי ל-0.2·T<sub>c</sub></button>
    <button class="btn bq" data-k="h150">גביש מסודר לחום 1.5·T<sub>c</sub></button>
    <button class="btn bqclr">ניקוי הגרפים</button>
  </div></div>
  <div class="charts"><div class="chartbox tall"><canvas class="qk1"></canvas></div><div class="chartbox tall"><canvas class="qk2"></canvas></div></div>
  <div class="card"><table class="t"><tr><th>ניסוי</th><th>ψ בסוף</th><th>אנרגיה עודפת בסוף</th><th>מה רואים</th></tr><tbody class="qktab"><tr><td colspan="4" class="cap">עוד לא הורץ ניסוי.</td></tr></tbody></table>
    <p class="cap">אנרגיה עודפת = האנרגיה לאתר מעל הסדר המושלם (‎−2J בסריג ריבועי). בטמפרטורה נמוכה רובה יושב בגבולות בין תחומים; קרוב ל-T<sub>c</sub> ומעליו חלק גדול ממנה הוא תנודות תרמיות רגילות, ולכן משווים אותה רק בין ניסויים שמסתיימים באותה טמפרטורה.</p></div>
  <details class="deep"><summary>מה רואים, ולמה (מדוד: 5 הרצות לכל ניסוי)</summary><div>
    <ul>
      <li><b>חימום מהיר של גביש מסודר:</b> ψ יורד מתחת ל-0.2 בתוך כ-10 צעדים. לאבד סדר קל: כל אטום יכול לקפוץ למקום ה"לא נכון" לבד.</li>
      <li><b>הקפאה ל-0.5·T<sub>c</sub>:</b> בניית סדר איטית בהרבה. האנרגיה העודפת יורדת מ-0.6 אחרי 10 צעדים, ל-0.27 אחרי 100, ול-0.13 אחרי 1,500. סדר מקומי נוצר מהר בכל מקום, ואחר כך התחומים מתאחדים לאט, כי צריך להזיז את הגבולות ביניהם.</li>
      <li><b>הקפאה רדודה (0.95·T<sub>c</sub>):</b> הכוח המניע קטן והתנודות גדולות. אחרי 1,500 צעדים ψ הוא בממוצע 0.58, בעוד שבשיווי משקל הוא 0.83 (יאנג).</li>
      <li><b>הקפאה עמוקה (0.2·T<sub>c</sub>):</b> צעד שמעלה אנרגיה כמעט לא מתקבל, אבל צעד שלא משנה אנרגיה תמיד מתקבל. לכן הגבולות עדיין זזים והתחומים מתאחדים. מה שנשאר תקוע הם <b>אטומים בודדים במקום הלא נכון</b>: אנרגיה עודפת של כ-0.11 בסוף, למרות שבשיווי משקל היא כמעט אפס.</li>
      <li><b>קירור איטי לאותה טמפרטורה:</b> בממוצע מעט פחות פגמים מהקפאה (0.093 מול 0.112), אבל ההבדל קטן מהפיזור בין הרצות. בסריג הקטן הזה הדרך משנה בעיקר את המסלול (הקווים בגרף), ופחות את המצב בסוף. בגביש אמיתי, גדול בהרבה ועם דיפוזיה איטית, הקפאה משאירה רשת עדינה של גבולות אנטי-פאזה שרואים במיקרוסקופ אלקטרונים.</li>
    </ul>
    <p class="cap"><b>זהירות עם ψ:</b> בסוף ניסוי ψ הוא לרוב כ-0.97 (תחום אחד) או כ-0.1–0.2 (שני תחומים גדולים בווריאנטים הפוכים, שמתקזזים), לפי מזל. לכן כדאי להסתכל גם על התמונה ועל האנרגיה העודפת. שיווי המשקל בסוף זהה לכל הדרכים לאותה טמפרטורה; ההבדל הוא <b>קינטי</b>, לא תרמודינמי.</p>
  </div></details>
  ${modelBox(['היווצרות תחומים, גבולות אנטי-פאזה, התגבשות (coarsening)', 'השוואה בין הקפאה לעומקים שונים, קירור איטי וחימום מהיר'], ['זמן פיזיקלי (שניות) ומנגנון החללים', 'אנרגיית גבולות תלויה בשכנים שניים ובמאמצים'])}`,
  setup(root, lab) {
    // quench comparison: each experiment runs in the page's simulation window and adds one line to the two charts
    const RUNS = {
      q20: { name: 'הקפאה ל-0.2', T0: 3, T1: 0.2, col: '--muted', n: 1500 },
      q50: { name: 'הקפאה ל-0.5', T0: 3, T1: 0.5, col: '--s1', n: 1500 },
      q80: { name: 'הקפאה ל-0.8', T0: 3, T1: 0.8, col: '--s3', n: 1500 },
      q95: { name: 'הקפאה ל-0.95', T0: 3, T1: 0.95, col: '--s2', n: 1500 },
      s20: { name: 'קירור איטי ל-0.2', T0: 1.3, T1: 0.2, col: '--muted', dash: [6, 4], n: 2000, slow: true },
      h150: { name: 'מסודר לחום 1.5', T0: 0.3, T1: 1.5, col: '--bad', n: 1500, ordered: true },
    };
    const o1 = { x: 'צעדי מונטה קרלו (MCS) מתחילת הניסוי', y: 'ψ  (סדר ארוך-טווח)', yr: [0, 1.02], title: 'סדר מול זמן' },
          o2 = { x: 'צעדי מונטה קרלו (MCS) מתחילת הניסוי', y: 'אנרגיה עודפת לאתר / J', yr: [0, 2.05], title: 'אנרגיה עודפת מול זמן (בעיקר גבולות)' };
    const c1 = chartIn(root, '.qk1', o1, []), c2 = chartIn(root, '.qk2', o2, []);
    let done = [], cur = null;
    const verdict = (r, psi, ex) => r.k === 'h150' ? (psi < 0.2 ? 'הסדר קרס' : 'הסדר עוד לא קרס')
      : r.k === 'q95' ? 'הסדר עוד נבנה לאט (ליד T<sub>c</sub>)'
      : psi > 0.8 ? 'תחום אחד גדול'
      : r.T1 <= 0.5 && ex < 0.17 ? 'כמעט הכול מסודר, בשני תחומים הפוכים (ψ מתקזז)' : 'תחומים שעוד מתאחדים';
    const draw = () => {
      const all = cur ? [...done, cur] : done, s = r => ({ name: r.name, x: r.t, color: css(r.col), dash: r.dash, width: 2 });
      c1.set(all.map(r => ({ ...s(r), y: r.psi })), { legend: 'br' });
      c2.set(all.map(r => ({ ...s(r), y: r.ex })), { legend: 'tr' });
      root.querySelector('.qktab').innerHTML = done.length ? done.map(r => { const n = r.psi.length - 1;
        return `<tr><td><i style="display:inline-block;width:14px;height:3px;vertical-align:middle;background:${css(r.col)}"></i> ${r.name}·T<sub>c</sub></td><td class="num">${r.psi[n].toFixed(2)}</td><td class="num">${r.ex[n].toFixed(3)}</td><td>${verdict(r, r.psi[n], r.ex[n])}</td></tr>`; }).join('')
        : '<tr><td colspan="4" class="cap">עוד לא הורץ ניסוי.</td></tr>';
    };
    lab.listen(m => {
      if (!cur || !m.running || m.t === cur.last) return;
      if (cur.t0 === null) cur.t0 = m.t;
      cur.last = m.t; cur.t.push(m.t - cur.t0); cur.psi.push(m.psi); cur.ex.push(m.e + 2);
      const tt = m.t - cur.t0;
      stat.innerHTML = `${cur.name}·T<sub>c</sub>: ${Math.min(tt, cur.n).toLocaleString()} / ${cur.n.toLocaleString()} צעדים · ψ = ${m.psi.toFixed(2)}`;
      if (tt >= cur.n) { lab.pause(); stat.innerHTML = `${cur.name}·T<sub>c</sub>: הסתיים. בחרו ניסוי נוסף.`; done = done.filter(r => r.k !== cur.k).concat(cur); cur = null; mark(null); }
      draw();
    });
    // a live copy of the simulation window beside the buttons, so switching experiments never scrolls the page
    const mini = root.querySelector('.qkmini'), stat = root.querySelector('.qkstat');
    const mark = k => root.querySelectorAll('.bq').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k ? 'true' : 'false'));
    const copy = () => { if (!mini.isConnected) return; requestAnimationFrame(copy);
      const dpr = window.devicePixelRatio || 1, W = mini.clientWidth, H = mini.clientHeight;
      if (!W) return;
      if (mini.width !== Math.round(W * dpr) || mini.height !== Math.round(H * dpr)) { mini.width = Math.round(W * dpr); mini.height = Math.round(H * dpr); this._qkIdle = false; }
      const src = lab.r2 && lab.r2.cv;
      if (!this._qkOn || !src || !src.width) {          // nothing running yet: say what the box is for, instead of an empty square
        if (this._qkIdle) return; this._qkIdle = true;
        const g = mini.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        g.fillStyle = css('--muted'); g.font = '14px ' + getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.direction = 'rtl';
        g.fillText('כאן יופיע הסריג', W / 2, H / 2 - 9); g.fillText('של הניסוי שתבחרו', W / 2, H / 2 + 12);
        g.setTransform(1, 0, 0, 1, 0, 0); return; }
      this._qkIdle = false;
      const g = mini.getContext('2d'), sw = src.width, sh = src.height, side = Math.min(sw, sh);
      g.imageSmoothingEnabled = false; g.clearRect(0, 0, mini.width, mini.height);
      g.drawImage(src, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, mini.width, mini.height); };
    copy();
    root.querySelectorAll('.bq').forEach(b => b.onclick = () => {
      const k = b.dataset.k, R = RUNS[k];
      lab.mount(labSlot(), { lattice: 'square', L: 128, xA: 0.5, local: true, Tr: R.T0, init: R.ordered ? 'ordered' : 'random', color: 'domain', tab: 'time', reload: true, autorun: false,
        task: `${R.name}·Tc: צפו בתחומים בחלון, והקו מתווסף לגרפים למטה.` });
      cur = null;
      setTimeout(() => {      // the new lattice is ready: jump (or ramp) to the target and start counting
        cur = { k, ...R, t: [], psi: [], ex: [], t0: null, last: -1 };
        if (R.slow) { lab.run(); lab.ramp(-1, { lo: R.T1 * lab.tc(), hi: R.T0 * lab.tc(), mcs: 1000 }); }   // 1000 MCS down to the target, then 1000 MCS there
        else { lab.setT(R.T1 * lab.tc(), true); lab.run(); }
      }, 250);
      this._qkOn = true; mark(k); stat.innerHTML = `${R.name}·T<sub>c</sub>: מתחיל…`;
    });
    root.querySelector('.bqclr').onclick = () => { done = []; cur = null; mark(null); this._qkOn = false; this._qkIdle = false; stat.textContent = 'בחרו ניסוי.'; draw(); };
    this.leave = () => { cur = null; this._qkOn = false; this._qkIdle = false; };
  } },

// ============================================================================ 10
{ id: 'hood', tq: 'איך יודעים שהמספרים על המעבר נכונים?', group: 'מאחורי הקלעים', title: 'מתחת למכסה: שיטה ואימות',
  preset: null,
  html: () => `
  <div class="kicker">פרק 10 · שיטה, אימות וחשיבה ביקורתית</div>
  <h1>איך יודעים שהסימולציה נכונה?</h1>
  <h2>1. השיטה הסטטיסטית</h2>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">האנסמבל הקנוני</h3><p>סגסוגת בטמפרטורה T והרכב קבוע. כל סידור σ מופיע בהסתברות בולצמן:</p>
      <div class="eq">P(σ) = e<sup>−E(σ)/k<sub>B</sub>T</sup> / Z          ⟨A⟩ = Σ<sub>σ</sub> A(σ) P(σ)</div>
      <p>הבעיה: ל-1,000 אטומים יש יותר מ-10<sup>300</sup> סידורים. אי אפשר לסכום.</p></div>
    <div class="card"><h3 style="margin-top:0">מונטה קרלו בשרשרת מרקוב (MCMC)</h3><p>מייצרים סדרת סידורים שבה כל סידור מופיע בתדירות בולצמן (detailed balance), ואז <b>ממוצע לאורך הסדרה = ממוצע תרמודינמי</b>. הצעד: Kawasaki–Metropolis (פרק 1).</p></div>
  </div>
  <h2>2. איך מקבלים מספר אמין</h2>
  <table class="t"><tr><th>שלב</th><th>מה עשינו</th><th>למה</th></tr>
    <tr><td>שיווי משקל</td><td>זורקים את תחילת כל ריצה; מגיעים משני הכיוונים (חימום מסדר / קירור מאקראי)</td><td>שהתוצאה לא תלויה בהתחלה</td></tr>
    <tr><td>ממוצעים</td><td>256 רפליקות בלתי תלויות על GPU × מאות דגימות בזמן</td><td>הקטנת רעש סטטיסטי</td></tr>
    <tr><td>פסי שגיאה</td><td>סטיית תקן בין רפליקות / √R</td><td>רפליקות בלתי תלויות ⇒ אין בעיית אוטוקורלציה ביניהן</td></tr>
    <tr><td>גודל סופי</td><td>3 גדלי סריג לכל מערכת, חיתוך בינדר</td><td>בסריג סופי אין מעבר חד; מחלצים את הגבול האינסופי</td></tr>
    <tr><td>היסטוגרמות</td><td>שומרים את כל הדגימות, לא רק ממוצע</td><td>זיהוי סוג המעבר</td></tr>
    <tr><td>אקראיות</td><td>מחולל נפרד לכל רפליקה (xorshift64*, splitmix64 seed); בדפדפן xoshiro128**</td><td>רפליקות בלתי תלויות, שחזוריות</td></tr></table>
  <h3>נסו בעצמכם: למה צריך הרבה דגימות, ובמיוחד ליד T<sub>c</sub> <span class="pill livep">חי</span></h3>
  <p>הכפתור מריץ בדפדפן סריג ריבועי 24×24 בשלוש טמפרטורות: הרחק מתחת ל-T<sub>c</sub>, ב-T<sub>c</sub>, והרחק מעליה. בכל טמפרטורה יש 8 ריצות בלתי תלויות (כל אחת עם זרע אקראי אחר), ועוד ריצה ארוכה אחת (16,384 צעדים) לחישוב השגיאה בשיטת הבלוקים.</p>
  <div class="row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:center"><button class="btn bstat">הרץ את הניסוי (כמה שניות)</button> <span class="cap statmsg"></span></div>
  <div class="charts"><div class="chartbox tall"><canvas class="st1"></canvas></div><div class="chartbox tall"><canvas class="st2"></canvas></div></div>
  <div class="callout sttext">לחצו על הכפתור. שמאל: ψ של כל ריצה (נקודות) והממוצע עם שגיאת התקן. ימין: שגיאת התקן מריצה ארוכה אחת כפונקציה של אורך הבלוק. הנקודה השמאלית היא השגיאה ה"נאיבית", שמתעלמת מהקשר בין דגימות עוקבות.</div>
  <details class="deep"><summary>להעמקה: שיטת הבלוקים</summary><div>
    <p>דגימות עוקבות באותה ריצה קשורות זו לזו, כי כל צעד משנה רק חלק מהאטומים. לכן הנוסחה <span class="ltr">σ/√n</span> מקטינה את השגיאה. בשיטת הבלוקים מחלקים את הסדרה לבלוקים באורך b, מחשבים ממוצע לכל בלוק, ואת השגיאה מהפיזור בין ממוצעי הבלוקים. כשהבלוק ארוך מזמן האוטוקורלציה τ, הממוצעים כמעט בלתי תלויים, והשגיאה מגיעה ל"מישור": זו השגיאה האמיתית. היחס בין המישור לשגיאה הנאיבית הוא בערך <span class="ltr">√(2τ)</span>, והשגיאה עצמה בערך <span class="ltr">σ·√(2τ/n)</span>. ליד T<sub>c</sub> גם σ (התנודות) וגם τ (האטה קריטית, פרק 5) גדולים, ולכן שם השגיאה הכי גדולה. בטמפרטורה נמוכה τ של ψ יכול להיות גדול גם הוא, כי בהחלפות אטומים הסדר משתנה רק דרך אירועים נדירים, אבל שם σ זעיר, והשגיאה המוחלטת קטנה.</p></div></details>
  <h2>3. אימות מול תוצאות ידועות</h2>
  <table class="t"><tr><th>בדיקה</th><th>סימולציה</th><th>ערך ידוע</th><th></th></tr>
    <tr><td>ללא אינטראקציות (J=0): מגנטיזציה</td><td>tanh(h/T)</td><td>tanh(h/T)</td><td class="ok">✓</td></tr>
    <tr><td>2D ריבועי: ψ(T=2.0) (Onsager/Yang)</td><td class="num">0.911</td><td class="num">0.911</td><td class="ok">✓</td></tr>
    <tr><td>2D ריבועי: חיתוך בינדר 48×96 (ריצה ארוכה, אחרי תיקון)</td><td class="num sqbinder">2.263</td><td class="num">2.2692</td><td class="ok">✓</td></tr>
    <tr><td>2D ריבועי: אנרגיה (GPU, L=64)</td><td class="num">−1.7463</td><td class="num">−1.7456</td><td class="ok">✓</td></tr>
    <tr><td>3D קובי פשוט: T<sub>c</sub> מחיתוך בינדר (L=16×24)</td><td class="num">4.511</td><td class="num">4.5115</td><td class="ok">✓</td></tr>
    <tr><td>bcc (פליז β): T<sub>c</sub> מחיתוך בינדר</td><td class="num">6.354 ± 0.014</td><td class="num">6.3544</td><td class="ok">✓</td></tr>
    <tr><td>fcc ¼ (Cu₃Au): מעבר חד עם היסטרזיס</td><td class="num">1.82–1.86</td><td class="num">1.81 ± 0.03</td><td class="ok">✓</td></tr>
    <tr><td>fcc ¼: חום כמוס נשאר סופי כשהסריג גדל (L=8→16)</td><td class="num">0.32 → 0.35</td><td class="num">סופי (סדר ראשון)</td><td class="ok">✓</td></tr>
    <tr><td>fcc ½ (CuAu): מעבר חד</td><td class="num">1.71–1.77</td><td class="num">1.735</td><td class="ok">✓</td></tr>
    <tr><td>bcc: מעריך β/ν (L=8–20)</td><td class="num">0.529 ± 0.028</td><td class="num">0.518</td><td class="ok">✓</td></tr>
    <tr><td>bcc: מעריך γ/ν (L=8–20)</td><td class="num">1.959 ± 0.043</td><td class="num">1.964</td><td class="ok">✓</td></tr>
    <tr><td>משולשי ⅓: סוג המעבר (L=24–72)</td><td class="num">רציף</td><td class="num">Potts-3: רציף</td><td class="ok">✓</td></tr>
    <tr><td>GPU מול CPU: אותה דינמיקה</td><td class="num">0.083</td><td class="num">0.089</td><td class="ok">✓</td></tr></table>
  <h2>4. חשיבה ביקורתית: מה השתבש, ואיך גילינו</h2>
  <div class="callout warn"><b>תחומים אנטי-פאזה בהתחלה אקראית.</b> בטמפרטורה נמוכה רפליקות שהתחילו אקראיות נתקעו עם כמה תחומים, ו-ψ נראה נמוך מהאמת (0.75 במקום 0.96). <b>תיקון:</b> מגיעים לשיווי משקל משני הכיוונים, ומשווים.</div>
  <div class="callout warn"><b>האטה קריטית בסריג גדול.</b> בסריג 96×96 חיתוך בינדר יצא 2.308 במקום 2.269 – הסטייה <b>גדלה</b> עם הסריג, הפוך מהצפוי. האבחנה: ליד T<sub>c</sub> זמן הרלקסציה גדל כמו L², והריצה הייתה קצרה מדי. <b>תיקון:</b> ריצה ארוכה פי 7.5 משני הכיוונים. <span class="sqfix"></span>
  <br><b>הלקח:</b> בלי ערך מדויק להשוואה היינו מדווחים על T<sub>c</sub> = 2.31 בביטחון.</div>
  <div class="callout warn"><b>ψ בקירור של fcc.</b> גבולות אנטי-פאזה "חינמיים" במודל שכנים-ראשונים ⇒ ψ נמוך למרות שהאנרגיה כמעט מושלמת. <b>מסקנה:</b> להשתמש באנרגיה כמדד להיסטרזיס.</div>
  <div class="callout warn"><b>דיוק מדומה.</b> חיתוך בינדר בין L=12 ל-L=16 יצא 6.3544, בדיוק כמו בספרות. הערכת שגיאה (bootstrap על הרפליקות) נותנת <span class="ltr">±0.014</span>,
  וריצה חוזרת עם מנוע אחר נתנה <span class="ltr">6.33 ± 0.01</span>. כלומר ההתאמה בארבע ספרות הייתה במזל, והדיוק האמיתי הוא כ-0.2%. <b>הלקח:</b> מספר בלי פס שגיאה לא אומר כמה לסמוך עליו.</div>
  <div class="callout"><b>מנוע מקבילי: איך בדקנו שלא שבר כלום.</b> כדי לנצל את ה-GPU, כל הטמפרטורות רצות עכשיו יחד (כל רפליקה עם טמפרטורה משלה). עם אותו seed, הרפליקות נותנות תוצאה <b>זהה עד הספרה האחרונה</b> למנוע הקודם, והתחלה מסודרת ואקראית מסכימות.</div>
  <div class="callout"><b>כיוון שנבדק ונזנח: אפקט מפמבה.</b> בדקנו אם מגנט חם מגיע לשיווי משקל מהר יותר מפושר (סריגים 32–128, עד 4,096 רפליקות). לא נמצא אפקט מובהק, והיתרון של התחלה ליד T<sub>c</sub> הוא אפקט גודל-סופי. הכיוון נזנח כי מפמבה אינו מעבר פאזה. (הקוד בארכיון.)</div>
  <h2>5. כלים</h2>
  <table class="t"><tr><th>שלב</th><th>כלי</th></tr>
    <tr><td>מחקר</td><td>Python, NumPy, Numba (CPU), numba-cuda על GPU (RTX 4050): רפליקה לכל ליבה, ‎~5×10⁹ ניסיונות/שנייה</td></tr>
    <tr><td>הכלי הזה</td><td>HTML + JavaScript בלבד: חישוב ב-Web Worker, תלת-ממד ב-WebGL, גרפים ב-Canvas. ללא ספריות חיצוניות.</td></tr>
    <tr><td>קוד</td><td><a href="https://github.com/netanel1707-yemen/alloy-ordering-lab" target="_blank">github.com/netanel1707-yemen/alloy-ordering-lab</a></td></tr></table>
  <h2>6. מקורות</h2>
  <ul class="cap" style="font-size:.92em">
    <li>Onsager, Phys. Rev. 65, 117 (1944); Yang, Phys. Rev. 85, 808 (1952) – פתרון מדויק בדו-ממד.</li>
    <li>Bragg &amp; Williams, Proc. R. Soc. A 145, 699 (1934) – תאוריית השדה הממוצע לסגסוגות.</li>
    <li>Landau, Zh. Eksp. Teor. Fiz. 7, 19 (1937) – תורת מעברי פאזה.</li>
    <li>Cowley, Phys. Rev. 77, 669 (1950) – סדר קצר-טווח ב-Cu₃Au.</li>
    <li>Binder, Z. Phys. B 43, 119 (1981) – קומולנט בינדר.</li>
    <li>Frontera et al., arXiv:cond-mat/9604150 – fcc A₃B, T<sub>c</sub> = 1.81.</li>
    <li>Stübel &amp; Janke, arXiv:1810.05006 – fcc x=½, T<sub>0</sub> = 1.735.</li>
    <li>Kämmerer et al., Phys. Rev. B 53, 2345 (1996) – אנטיפרומגנט איזינג על fcc.</li>
    <li>Ferrenberg, Xu &amp; Landau, Phys. Rev. E 97, 043301 (2018) – מעריכי איזינג 3D.</li>
    <li>Ferrenberg, Landau &amp; Wong, PRL 69, 3382 (1992) – בדיקת מחוללים אקראיים בעזרת איזינג.</li>
    <li>Baxter, Exactly Solved Models (1982) – מודל Potts.</li>
  </ul>`,
  setup(root) {
    const D = R(), B = (D.stats || {}).binder_sq;
    if (B) root.querySelector('.sqbinder').innerHTML = `<span class="ltr">${B.Tc.toFixed(3)} ± ${B.err.toFixed(3)}</span>`;
    statPanel(root);
    if (D.square_long && D.square_long.heat && D.square_long.cool) {
      const h = D.square_long.heat, c = D.square_long.cool;
      const k = h.T.reduce((b, t, i) => Math.abs(t - 2.25) < Math.abs(h.T[b] - 2.25) ? i : b, 0);
      const s48 = D.square && D.square['48'];
      let cr = NaN;
      if (s48) { const u = h.T.map(t => { const j = s48.T.findIndex(x => Math.abs(x - t) < 1e-6); return j < 0 ? NaN : s48.U[j]; }), d = u.map((x, i) => x - h.U[i]);
        for (let i = 0; i < d.length - 1; i++) if (d[i] * d[i + 1] < 0) { cr = h.T[i] + (h.T[i + 1] - h.T[i]) * d[i] / (d[i] - d[i + 1]); break; } }
      root.querySelector('.sqfix').innerHTML = `<b>תוצאה:</b> ב-T=${h.T[k].toFixed(3)} חימום ψ=${h.psi[k].toFixed(3)}, קירור ψ=${c.psi[k].toFixed(3)}, מדויק ${Theory.yang(h.T[k]).toFixed(3)}: חימום וקירור מסכימים, כלומר הגענו לשיווי משקל.` +
        (isFinite(cr) ? (B ? ` חיתוך בינדר 48×96 אחרי התיקון: <b><span class="ltr">${B.Tc.toFixed(3)} ± ${B.err.toFixed(3)}</span></b> (bootstrap על הרפליקות, 400 דגימות חוזרות; רווח סמך 95%: <span class="ltr">${B.lo.toFixed(3)}–${B.hi.toFixed(3)}</span>). הערך המדויק 2.269 <b>בתוך</b> רווח הסמך, כלומר הפער שנשאר (קודם 2.308) הוא רעש סטטיסטי ולא שגיאה שיטתית.`
          : ` חיתוך בינדר 48×96 אחרי התיקון: <b>${cr.toFixed(3)}</b> (מדויק 2.269; קודם 2.308).`) : '');
    } else {
      root.querySelector('.sqfix').innerHTML = 'עד שהריצה הארוכה תושלם, הכלי משתמש בהשוואות לאונסאגר רק בסריג 48×48, שמתאים לפתרון המדויק.';
    }
  } },

// ============================================================================ 11
{ id: 'summary', tq: 'מה למדנו על מעבר הפאזה, ומה ממליצים?', group: 'מאחורי הקלעים', title: 'סיכום והמלצות',
  preset: null,
  html: () => `
  <div class="kicker">פרק 11 · סיכום</div>
  <h1>מה למדנו</h1>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">תשובה לשאלה</h3>
      <p><b>למה פליז β מתסדר ברציפות ו-Cu₃Au בקפיצה?</b></p>
      <ol><li><b>סימטריה:</b> ל-B2 שני וריאנטים ⇒ F(η)=F(−η) ⇒ אין איבר מעוקב ⇒ רציף. ל-L1₂ ארבעה וריאנטים ⇒ איבר מעוקב מותר ⇒ חד.</li>
      <li><b>הסימולציה מאשרת:</b> קפיצה, היסטרזיס ושתי פסגות ב-fcc; ירידה רציפה, התבדרות C ו-χ וחיתוך בינדר ב-bcc.</li>
      <li><b>הממד קובע אם לנדאו צודק:</b> בדו-ממד (משולשי ⅓) אותה סימטריה נותנת מעבר רציף.</li></ol></div>
    <div class="card"><h3 style="margin-top:0">המלצות</h3>
      <ol><li>לא לסמוך על שדה ממוצע למספרים: טעות של 26%–80% ב-T<sub>c</sub>, ושגיאה בסוג המעבר בדו-ממד.</li>
      <li>במונטה קרלו: תמיד להגיע לשיווי משקל משני הכיוונים, להשוות כמה גדלי סריג, ולאמת מול תוצאה מדויקת לפני שסומכים על תוצאה חדשה.</li>
      <li>לזהות מעבר חד לפי <b>כמה</b> עדויות יחד (קפיצה, היסטרזיס, היסטוגרמה) – ולבדוק שהן לא נעלמות בסריג גדול.</li>
      <li>להמשך: מודלים משלימים – J<sub>2</sub> ו-CVM לכיול, עיוות סריג, חללים לקינטיקה אמיתית.</li></ol></div>
  </div>
  ${modelBox(MODEL_BOX.base.yes, MODEL_BOX.base.no)}`,
  setup() {} },
];

// pages: each shows several sections around ONE simulation window
const CHAPTERS = [
  { id: 'intro', title: 'מעבר הפאזה', secs: ['intro', 'model', 'transition2d', 'threed', 'order', 'fluct', 'kinetics'] },
  { id: 'tuning', title: 'מה משנה את המעבר', secs: ['tune', 'landau', 'meanfield', 'dimension'] },
  { id: 'hood', title: 'שיטה, אימות וסיכום', secs: ['hood', 'summary'] },
].map(pg => ({ ...pg, sections: pg.secs.map(id => SECTIONS.find(x => x.id === id)) }));
