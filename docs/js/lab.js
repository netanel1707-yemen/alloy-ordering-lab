/*
 * The live laboratory: one simulation (Web Worker) + lattice view + controls + live charts.
 * A single Lab instance is moved between chapters (lab.mount(slot, preset)).
 */

// Reference transition temperatures (units of J) for the presets of this tool.
function tcRef(lattice, x) {
  const near = (a, b) => Math.abs(a - b) < 0.02;
  if (lattice === 'square' && near(x, 0.5)) return { Tc: 2 / Math.log(1 + Math.SQRT2), src: 'אונסאגר (מדויק)' };
  if (lattice === 'sc' && near(x, 0.5)) return { Tc: 4.5115, src: 'ספרות' };
  if (lattice === 'bcc' && near(x, 0.5)) return { Tc: 6.3544, src: 'ספרות + המחקר שלנו' };
  if (lattice === 'fcc' && near(x, 0.25)) return { Tc: 1.81, src: 'ספרות (מסדר ראשון)' };
  if (lattice === 'fcc' && near(x, 0.5)) return { Tc: 1.735, src: 'ספרות (מסדר ראשון)' };
  if (lattice === 'triangular' && near(x, 1 / 3)) return { Tc: 1.37, src: 'המדידה שלנו (L=48), בקירוב' };
  return null;
}
// Like atoms attracting (J1 < 0): phase separation; at x = 1/2 its critical point is the ferromagnet's Tc.
// On lattices made of two sublattices (square, sc, bcc) it equals the ordering Tc exactly; on fcc and triangular it does not.
const TC_SEP = { square: 2 / Math.log(1 + Math.SQRT2), triangular: 4 / Math.log(3), sc: 4.5115, bcc: 6.3546, fcc: 9.7944 };
// The reference values are for the pure nearest-neighbour model with |J1| = 1 (T in units of |J1|).
function tcRefFor(p) {
  if (p.J2 !== 0 || ['chain', 'layered'].includes(p.lattice)) return null;
  if (p.J1 > 0) return tcRef(p.lattice, p.xA);
  if (p.J1 < 0 && Math.abs(p.xA - 0.5) < 0.02 && TC_SEP[p.lattice]) return { Tc: TC_SEP[p.lattice], src: 'ספרות (נקודה קריטית של הפרדת הפאזות)' };
  return null;
}
// layered lattice: specific-heat peak of an L = 12 run (tools/layered_cpeak.js) vs R = J_perp / J; only a scale for the slider
const LAYER_TC = [[0, 2.30], [0.01, 2.40], [0.03, 2.40], [0.1, 2.70], [0.3, 3.10], [1, 4.30]];
function layerTc(R) { const t = LAYER_TC, r = Math.max(0, Math.min(1, R));
  for (let i = 1; i < t.length; i++) if (r <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (r - t[i - 1][0]) / (t[i][0] - t[i - 1][0]);
  return t[t.length - 1][1]; }

// Kelvin calibration (one experimental point per structure): only to give a feeling of scale.
function kelvin(lattice, x) {
  if (lattice === 'bcc' && Math.abs(x - 0.5) < 0.02) return { K: 741 / 6.3544, name: 'CuZn' };
  if (lattice === 'fcc' && Math.abs(x - 0.25) < 0.02) return { K: 663 / 1.81, name: 'Cu₃Au' };
  if (lattice === 'fcc' && Math.abs(x - 0.5) < 0.02) return { K: 683 / 1.735, name: 'CuAu' };
  return null;
}

const INTERP = {
  species: { A: 'אטום A (Cu)', B: 'אטום B (Zn / Au)' },
  domain: { A: 'מיעוט, צבוע לפי תת-סריג', B: 'רוב (חיוור)' },
  phase: { A: 'פאזה מסודרת (כל צבע = תחום אחר)', B: 'תמיסה מוצקה (מופרעת)' },
  spin: { A: 'ספין ↑', B: 'ספין ↓' },
  gas: { A: 'מולקולה', B: 'אתר ריק' },
};

class Lab {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'lab';
    this.el.innerHTML = `
      <div class="lab-view">
        <canvas class="c2d"></canvas><canvas class="c3d" style="display:none"></canvas>
        <div class="vtools">
          <div class="seg" data-k="color" title="איך לצבוע את האתרים">
            <button data-v="species" class="on">אטומים</button>
            <button data-v="domain">תחומים</button>
            <button data-v="phase" title="כל אזור מסודר בצבע של התחום שלו; התמיסה המוצקה (המופרעת) חיוורת">פאזות</button>
            <button data-v="spin" hidden>ספינים</button>
            <button data-v="gas" hidden>גז סריג</button>
          </div>
          <div class="seg only3d" data-k="hide"><button data-v="0" class="on">הכול</button><button data-v="1">רק המיעוט</button><button data-v="2" title="מסתיר את התמיסה המוצקה: נשארים רק הגרעינים המסודרים">בלי התמיסה המוצקה</button></div>
        </div>
        <span class="live off">⏸ מושהה</span>
        <div class="legend"><span class="lgA" style="--c:var(--A)"></span><span class="lgB" style="--c:var(--B)"></span></div>
        <div class="hint3d only3d">גררו לסיבוב · גלגלת להגדלה</div>
      </div>
      <div class="lab-side">
        <div class="task" hidden></div>
        <div class="readout">
          <div class="big" title="הטמפרטורה ביחס לטמפרטורת המעבר. מתחת ל-1: פאזה מסודרת"><label>T / T<sub>c</sub></label><b class="rTr">–</b><small class="rT"></small></div>
          <div class="big" title="סדר ארוך-טווח: 1 = סדר מושלם, 0 = אין סדר"><label class="lpsi">סדר ψ</label><b class="rpsi">–</b><i class="bar"><i class="barfill"></i></i></div>
          <div title="צעדי מונטה קרלו: ניסיון החלפה אחד לכל אטום"><label>זמן (MCS)</label><b class="rt">0</b></div>
        </div>
        <p class="perfnote cap" hidden></p>
        <div class="minor">אנרגיה לאתר <b class="re">–</b> · סדר מקומי α₁ <b class="ra">–</b> <span class="rxw" hidden>· הרכב x<sub>A</sub> <b class="rx">–</b></span> · <span title="איזה חלק מהאטומים יושב באזור מסודר (ולא בתמיסה המוצקה). נמדד מהסביבה של כל אטום">פאזה מסודרת <b class="rof">–</b></span> <span class="kel"></span></div>
        <div class="tmap" title="מפת המעבר: עקומת שיווי המשקל של המערכת הזו, והמקום של הסימולציה עליה">
          <div class="tmap-head"><b>מפת המעבר</b><span class="tmap-type"></span></div>
          <div class="tmap-box"><canvas class="cmap"></canvas></div>
          <div class="tmap-cap"></div>
        </div>
        <div class="ctl">
          <div class="row">
            <button class="btn primary bplay">▶ הפעל</button>
            <button class="btn bstep" title="צעד מונטה קרלו אחד">⏭</button>
            <span class="spacer"></span>
            <div class="seg" data-k="start" title="מאיפה להתחיל">
              <button class="brand">↺ אקראי</button><button class="bord">▦ מסודר</button>
            </div>
          </div>
          <div class="tslider">
            <div class="tlab"><span>❄ קר</span><b>טמפרטורה <output class="oT"></output></b><span>חם 🔥</span></div>
            <input type="range" class="sT" min="0" max="1000" value="500" aria-label="טמפרטורה">
            <div class="tc-scale"><i class="tcmark">T<sub>c</sub></i></div>
          </div>
          <div class="seg wide" data-k="ramp">
            <button class="bcool" title="הורדה הדרגתית של הטמפרטורה">❄ קירור איטי</button>
            <button class="bheat" title="העלאה הדרגתית של הטמפרטורה">🔥 חימום איטי</button>
            <button class="bquench" title="ערבוב ואז קירור פתאומי ל-0.4·Tc">⚡ הקפאה</button>
          </div>
          <p class="rampnote cap" role="status" hidden></p>
          <details class="adv"><summary>⚙ הגדרות מתקדמות</summary>
            <div class="sl"><span>מהירות</span><input type="range" class="sSpeed" min="0.1" max="3" step="0.1" value="1"><output class="oS">×1</output></div>
            <div class="row">
              <label>סריג <select class="selLat">
                <option value="square">ריבועי 2D</option><option value="triangular">משולשי 2D</option>
                <option value="sc">קובי פשוט 3D</option><option value="bcc">bcc 3D (פליז β)</option><option value="fcc">fcc 3D (Cu₃Au)</option>
                <option value="chain">שרשרת 1D</option><option value="layered">שכבות 3D (צימוד בין שכבות)</option></select></label>
              <label>גודל <select class="selL"></select></label>
              <label>הרכב x<sub>A</sub> <select class="selX"></select></label>
            </div>
            <div class="row">
              <label>דינמיקה <select class="selDyn"><option value="global">החלפה גלובלית (שיווי משקל מהיר)</option><option value="local">החלפת שכנים (דיפוזיה)</option><option value="flip">מערכת פתוחה: מגע עם מאגר (μ)</option></select></label>
            </div>
            <div class="row"><span class="cap">סוג הקשר</span>
              <div class="seg" data-k="sign" title="הסימן של J₁: מי נמשך למי">
                <button data-v="1" class="on">A–B נמשכים: סידור</button><button data-v="-1">A–A נמשכים: הפרדת פאזות</button></div></div>
            <div class="sl rowH" hidden><span>Δμ (השדה h)</span><input type="range" class="sH" min="-3" max="3" step="0.05" value="0"><output class="oH">0</output></div>
            <div class="sl"><span class="lJ2">J₂ / J₁</span><input type="range" class="sJ2" min="-0.5" max="0.5" step="0.05" value="0"><output class="oJ2">0</output></div>
            <div class="cap cJ2">J₂ = אינטראקציה עם שכן שני (0 = מודל השכנים הקרובים בלבד).</div>
          </details>
        </div>
      </div>
      <div class="lab-charts">
        <div class="charttabs">
          <div class="seg" data-k="tab"><button data-v="time" class="on">📈 לאורך זמן</button><button data-v="scan">🌡 מול טמפרטורה</button><button data-v="hist">📊 התפלגות אנרגיה</button></div>
          <span class="scanbtns" style="display:none">
            <button class="btn small bscanC">סרוק בקירור ↓</button>
            <button class="btn small bscanH">סרוק בחימום ↑</button>
            <span class="scanstat cap"></span>
          </span>
        </div>
        <div class="charts">
          <div class="chartbox"><canvas class="ch1"></canvas></div>
          <div class="chartbox"><canvas class="ch2"></canvas></div>
        </div>
        <div class="cap chcap"></div>
      </div>`;
    const q = s => this.el.querySelector(s);
    this.q = q;
    this.r2 = new Render2D(q('.c2d'));
    this.r3 = new Render3D(q('.c3d'));
    this.ch1 = new Chart(q('.ch1'), {}); this.ch2 = new Chart(q('.ch2'), {});
    this.chMap = new Chart(q('.cmap'), { x: 'T / Tc', y: 'ψ', xr: [0, 2.2], yr: [0, 1.05] });
    this.engine = new Engine(m => this.onMsg(m));
    this.p = { lattice: 'square', L: 48, xA: 0.5, J1: 1, J2: 0, T: 1.5, init: 'random', local: false, dyn: 'exchange', h: 0, seed: 7 };
    this.tab = 'time'; this.series = []; this.ehist = []; this.scanPts = []; this.running = false;
    this.bind();
  }

  // ------------------------------------------------------------------ wiring
  bind() {
    const q = this.q;
    this.el.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const k = seg.dataset.k, v = b.dataset.v;
      if (k === 'start' || k === 'ramp') return;
      if (k === 'sign') { this.load({ J1: +v }); return; }
      seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      if (k === 'color') this.setColor(v);
      if (k === 'hide') { this.r3.hide = +v; if (v === '2' && this.r3.mode !== 'phase') this.clickSeg('color', 'phase'); this.draw(); }
      if (k === 'tab') this.setTab(v);
    }));
    q('.bplay').onclick = () => this.running ? this.pause() : this.run();
    q('.bstep').onclick = () => this.engine.send('step', { n: 1 });
    q('.brand').onclick = () => { this.engine.send('randomize'); this.resetSeries(); };
    q('.bord').onclick = () => { this.engine.send('order'); this.resetSeries(); };
    q('.sT').oninput = () => { this.setT(this.sliderT(), false); };
    q('.sSpeed').oninput = e => { q('.oS').textContent = '×' + e.target.value; this.engine.send('set', { speed: +e.target.value }); };
    q('.bheat').onclick = () => this.ramp(+1);
    q('.bcool').onclick = () => this.ramp(-1);
    q('.bquench').onclick = () => { const tc = this.tc(); this.engine.send('randomize'); this.resetSeries(); this.setT(0.4 * tc, true); this.run(); };
    q('.selLat').onchange = e => { const lat = e.target.value; this.load({ lattice: lat, ...this.defaultsFor(lat), Tr: 0.8 }); };
    q('.selL').onchange = e => { q('.perfnote').hidden = true; this.load({ L: +e.target.value }); };
    q('.selX').onchange = e => this.load({ xA: +e.target.value });
    q('.selDyn').onchange = e => { const v = e.target.value;
      if (v === 'flip' || this.p.dyn === 'flip') return this.load({ dyn: v === 'flip' ? 'flip' : 'exchange', local: v === 'local', h: 0 });
      this.p.local = v === 'local'; this.engine.send('set', { local: this.p.local }); };
    q('.sH').oninput = e => { q('.oH').textContent = (+e.target.value).toFixed(2); this.p.h = +e.target.value; this.engine.send('set', { h: this.p.h }); };
    q('.sJ2').oninput = e => { q('.oJ2').textContent = e.target.value; this.p.J2 = +e.target.value; this.engine.send('set', { J2: this.p.J2 });
      if (this.p.lattice === 'layered') this.updateTSlider(); };
    q('.bscanC').onclick = () => this.scan('cool');
    q('.bscanH').onclick = () => this.scan('heat');
  }

  defaultsFor(lat) {
    return {
      square: { L: 64, xA: 0.5 }, triangular: { L: 36, xA: 1 / 3 }, sc: { L: 16, xA: 0.5 },
      bcc: { L: 16, xA: 0.5 }, fcc: { L: 12, xA: 0.25 }, chain: { L: 256, xA: 0.5, J2: 0 }, layered: { L: 16, xA: 0.5, J2: 0.1 },
    }[lat];
  }

  fillSelects() {
    const q = this.q, lat = this.p.lattice;
    const Ls = { square: [16, 24, 32, 48, 64, 96, 128], triangular: [12, 24, 36, 48, 60], sc: [8, 10, 12, 16, 20, 24], bcc: [6, 8, 10, 12, 14, 16, 20, 24], fcc: [4, 6, 8, 10, 12, 16, 20],
      chain: [64, 128, 256, 512], layered: [8, 12, 16, 20] }[lat];
    const Xs = { square: [[0.5, '1/2 (AB)'], [0.4, '0.40'], [0.3, '0.30']], triangular: [[1 / 3, '1/3'], [0.5, '1/2']],
      sc: [[0.5, '1/2']], bcc: [[0.5, '1/2 (CuZn)'], [0.4, '0.40']], fcc: [[0.25, '1/4 (Cu₃Au)'], [0.5, '1/2 (CuAu)'], [0.3, '0.30']],
      chain: [[0.5, '1/2'], [0.3, '0.30']], layered: [[0.5, '1/2']] }[lat];
    // model controls follow the parameters: sign of J1, open system (field), J2 or the inter-layer coupling
    this.el.querySelectorAll('.seg[data-k=sign] button').forEach(b => b.classList.toggle('on', +b.dataset.v === Math.sign(this.p.J1 || 1)));
    q('.selDyn').value = this.p.dyn === 'flip' ? 'flip' : this.p.local ? 'local' : 'global';
    q('.rowH').hidden = this.p.dyn !== 'flip'; q('.sH').value = this.p.h || 0; q('.oH').textContent = (this.p.h || 0).toFixed(2);
    const lay = lat === 'layered', sJ = q('.sJ2');
    sJ.min = lay ? 0 : -0.5; sJ.max = lay ? 1 : 0.5; sJ.step = lay ? 0.01 : 0.05; sJ.value = this.p.J2; q('.oJ2').textContent = this.p.J2;
    q('.lJ2').textContent = lay ? 'J⊥ / J (בין שכבות)' : 'J₂ / J₁';
    q('.cJ2').textContent = lay ? 'J⊥ = הקשר בין שכבות סמוכות. 0 = שכבות דו-ממדיות נפרדות, 1 = קובי פשוט רגיל.' : 'J₂ = אינטראקציה עם שכן שני (0 = מודל השכנים הקרובים בלבד).';
    q('.rxw').hidden = this.p.dyn !== 'flip';
    q('.lpsi').textContent = this.p.J1 < 0 ? 'הפרדה ψ' : 'סדר ψ';
    // colourings that read the sublattices mean nothing when like atoms cluster
    ['domain', 'phase'].forEach(v => { const b = this.el.querySelector(`.seg[data-k=color] button[data-v="${v}"]`); if (b) b.hidden = this.p.J1 < 0; });
    if (this.p.J1 < 0 && this.r2.mode !== 'species') this.clickSeg('color', 'species');
    q('.selLat').value = lat;
    q('.selL').innerHTML = Ls.map(L => `<option ${L === this.p.L ? 'selected' : ''}>${L}</option>`).join('');
    q('.selX').innerHTML = Xs.map(([v, t]) => `<option value="${v}" ${Math.abs(v - this.p.xA) < 1e-6 ? 'selected' : ''}>${t}</option>`).join('');
  }

  // ------------------------------------------------------------------ public
  mount(slot, preset = {}) {
    // a scenario that names a lattice starts from the plain model unless it says otherwise (sign of J1, closed system, no field, J2 of the lattice)
    if (preset.lattice) preset = { J1: 1, dyn: 'exchange', h: 0, local: false, J2: (this.defaultsFor(preset.lattice) || {}).J2 ?? 0, ...preset };
    slot.appendChild(this.el);
    this.el.classList.toggle('band', !!preset.band); this.q('.perfnote').hidden = true;
    if ('task' in preset || !preset.reload) { const t = this.q('.task'); t.hidden = !preset.task; t.innerHTML = preset.task ? '<b>נסו:</b> ' + preset.task : ''; }
    const need = ['lattice', 'L', 'xA', 'J1', 'J2', 'dyn', 'h'].some(k => k in preset && preset[k] !== this.p[k]) || !this.info || preset.reload;
    if (preset.adv !== undefined) this.q('.adv').open = !!preset.adv;
    if (preset.color) this.clickSeg('color', preset.color);
    if (preset.tab) this.clickSeg('tab', preset.tab);
    if (need) this.load(preset);
    else if (preset.Tr !== undefined) this.setT(preset.Tr * this.tc(), true);
    if (preset.autorun) this.run(); else if (preset.autorun === false) this.pause();
    setTimeout(() => this.draw(), 50);
  }
  listen(f) { (this.listeners = this.listeners || []).push(f); }
  unlistenAll() { this.listeners = []; }
  clickSeg(k, v) { const b = this.el.querySelector(`.seg[data-k=${k}] button[data-v="${v}"]`); if (b) b.click(); }

  load(preset) {
    const { autorun, color, tab, reload, Tr, task, adv, ...rest } = preset;
    if (rest.lattice && rest.lattice !== this.p.lattice && !('J2' in rest)) rest.J2 = (this.defaultsFor(rest.lattice) || {}).J2 ?? 0;
    this._ema = null; this._nf = 0; this.rampDir = 0; this.looping = null; this.loopPts = null; this.phase = null; if (this.r3) this.r3.lastPhase = null; if (this.el) { this.rampUI(); this.note(''); }
    Object.assign(this.p, rest);
    const tc = this.tc();
    if (Tr !== undefined) this.p.T = Tr * tc;
    this.pause(); this.mps = null; this._pt = null;      // speed differs between lattices
    this.engine.init({ ...this.p, phaseOn: this.r3 && this.r3.mode === 'phase' });
    this.fillSelects(); this.resetSeries(); this.scanPts = [];
    this.updateTSlider();
  }

  // Tc scales with |J1| (T is measured in units of the bond energy); for J1 ≈ 0 use the J1 = 1 scale
  tc() { const lat = this.p.lattice, r = tcRefFor({ ...this.p, J1: Math.sign(this.p.J1) || 1, J2: lat === 'layered' ? 0 : this.p.J2 }) || (this.p.J1 >= 0 && tcRef(lat, this.p.xA)), L = Theory.LATTICES[lat];
    // the chain has no transition: the slider then runs in units of J (scale 1); the layered lattice uses the measured C peak
    const sep = this.p.J1 < 0 && lat !== 'layered' && TC_SEP[lat];
    const base = lat === 'chain' ? 1 : lat === 'layered' ? layerTc(this.p.J2) : sep ? sep : r ? r.Tc : 0.7 * L.z * 0.5, j = Math.abs(this.p.J1);
    return base * (j > 0.02 ? j : 1); }
  tMax() { return 2.2 * this.tc(); }
  sliderT() { return 0.02 * this.tc() + (+this.q('.sT').value / 1000) * (this.tMax() - 0.02 * this.tc()); }
  updateTSlider() {
    const tmin = 0.02 * this.tc(), f = (this.p.T - tmin) / (this.tMax() - tmin);
    this.q('.sT').value = Math.round(Math.max(0, Math.min(1, f)) * 1000);
    this.q('.oT').textContent = this.p.T.toFixed(3);
    const fc = (this.tc() - tmin) / (this.tMax() - tmin);
    const m = this.q('.tcmark'); m.style.left = (fc * 100) + '%';
    m.style.display = tcRefFor(this.p) ? '' : 'none';
  }
  setT(T, moveSlider) {
    this.rampDir = 0; this.rampUI(); this.note(''); this.looping = null;
    if (this.scanning) this.scanEnd('הסריקה בוטלה (שיניתם טמפרטורה)');
    this.p.T = T; this.engine.send('set', { T, ramp: 0, id: this.nextId() }); this.ehist = [];
    if (moveSlider) this.updateTSlider(); else this.q('.oT').textContent = T.toFixed(3);
  }
  ramp(dir, opt = {}) {
    if (!opt.loop) this.looping = null;           // a slow heat / cool pressed by hand ends a running loop
    // full sweep of the range in ~ 1500 MCS
    // the ramp stops at the ends of the temperature slider
    if (this.scanning) this.scanEnd('הסריקה בוטלה');
    const lo = opt.lo ?? 0.02 * this.tc(), hi = opt.hi ?? this.tMax(), eps = 1e-3 * (hi - lo);
    // already at the end of the scale in this direction: say so instead of silently doing nothing
    if ((dir < 0 && this.p.T <= lo + eps) || (dir > 0 && this.p.T >= hi - eps)) {
      this.rampDir = 0; this.rampUI();
      this.note(dir < 0 ? 'כבר בטמפרטורה הנמוכה ביותר בסקאלה (0.02·Tc). לחצו "חימום איטי" כדי לעלות.'
                        : 'כבר בטמפרטורה הגבוהה ביותר בסקאלה (2.2·Tc). לחצו "קירור איטי" כדי לרדת.');
      return;
    }
    // a full sweep of the slider takes ~25 s on screen, and never fewer than 4000 MCS (quasi-static)
    const mcs = opt.mcs ?? Math.max(4000, 25 * (this.mps || 1000));
    const rate = dir * (hi - lo) / mcs;
    this.rampDir = dir; this.rampUI(); this.note('');
    this.engine.send('set', { ramp: rate, Tlo: lo, Thi: hi, id: this.nextId() }); this.run();
  }
  nextId() { return (this.cmdId = (this.cmdId || 0) + 1); }
  note(t) { const n = this.q('.rampnote'); if (!n) return; n.textContent = t; n.hidden = !t; }

  // ---- hysteresis loop: start ordered at 0.8·Tc, heat slowly to 1.25·Tc, then cool back to 0.8·Tc.
  // Both legs run at the same rate; psi and the ordered fraction are recorded on the way up and on the way down.
  loop() {
    if (!tcRefFor(this.p)) return;
    const tc = this.tc(), lo = 0.8 * tc, hi = 1.25 * tc, mcs = Math.max(3000, 14 * (this.mps || 1000));
    this.engine.send('order'); this.resetSeries(); this.setT(lo, true);
    this.looping = { lo, hi, mcs, leg: 1 }; this.loopPts = []; this.loopResult = null;
    this.run(); this.ramp(+1, { lo, hi, mcs, loop: true });
    this.note('🔁 לולאה: מחממים לאט עד 1.25·Tc (חלק 1 מתוך 2)…');
  }
  loopTick(m) {
    if (m.id !== this.cmdId || m.ordFrac === undefined) return;      // only replies to the current leg
    this.loopPts.push([m.T / this.tc(), m.psi, m.ordFrac, this.looping.leg]);
  }
  loopNext() {
    const L = this.looping;
    if (L.leg === 1) { L.leg = 2; this.ramp(-1, { lo: L.lo, hi: L.hi, mcs: L.mcs, loop: true }); this.note('🔁 לולאה: מקררים באותו קצב חזרה ל-0.8·Tc (חלק 2 מתוך 2)…'); return; }
    this.looping = null;
    // where did the ordered fraction pass 1/2 on each leg?
    const cross = (leg, down) => { const P = this.loopPts.filter(p => p[3] === leg);
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i];
        if (down ? (a[2] >= 0.5 && b[2] < 0.5) : (a[2] < 0.5 && b[2] >= 0.5)) return a[0] + (0.5 - a[2]) * (b[0] - a[0]) / (b[2] - a[2]); }
      return null; };
    const th = cross(1, true), tco = cross(2, false);
    this.loopResult = { th, tco, width: th != null && tco != null ? th - tco : null };
    const f = v => v.toFixed(2);
    this.note(th == null ? 'הלולאה הסתיימה, אבל הסדר לא נעלם בחימום עד 1.25·Tc.'
      : tco == null ? `הלולאה הסתיימה: בחימום הסדר נעלם ב-T/Tc ≈ ${f(th)}, ובקירור הוא לא חזר עד 0.8·Tc – קירור-על חזק.`
      : `הלולאה הסתיימה: בחימום הסדר נעלם ב-T/Tc ≈ ${f(th)}, ובקירור חזר ב-T/Tc ≈ ${f(tco)}. רוחב הלולאה ≈ ${f(Math.max(0, th - tco))}·Tc.`);
    window.dispatchEvent(new CustomEvent('labloop', { detail: this }));
  }
  // the slow heat / cool button stays pressed while the ramp runs
  rampUI() { this.q('.bheat').classList.toggle('on', this.rampDir > 0); this.q('.bcool').classList.toggle('on', this.rampDir < 0);
    this.q('.bheat').setAttribute('aria-pressed', this.rampDir > 0); this.q('.bcool').setAttribute('aria-pressed', this.rampDir < 0); }
  run() { this.running = true; this.engine.send('run'); this.ui(); }
  pause() { this.looping = null; if (this.rampDir) this.engine.send('set', { ramp: 0, id: this.nextId() }); this.rampDir = 0; this.rampUI(); this.running = false; this.engine.send('pause'); if (this.scanning) this.scanEnd('הסריקה הופסקה'); this.ui(); }
  scanEnd(msg) { this.scanning = false; this.q('.scanstat').textContent = msg; }
  ui() {
    const b = this.q('.bplay'); b.textContent = this.running ? '⏸ השהה' : '▶ הפעל';
    const l = this.q('.live'); l.textContent = this.running ? '● חי' : '⏸ מושהה'; l.classList.toggle('off', !this.running);
  }
  setColor(v) {
    this.r2.mode = v; this.r3.mode = v;
    const I = INTERP[v]; this.q('.lgA').textContent = I.A; this.q('.lgB').textContent = I.B;
    this.q('.legend').style.display = v === 'domain' ? 'none' : '';
    const rgb = c => `rgb(${c.join(',')})`;
    this.q('.lgA').style.setProperty('--c', v === 'phase' ? rgb(PALETTE.vars[0]) : 'var(--A)');
    this.q('.lgB').style.setProperty('--c', v === 'phase' ? rgb(PALETTE.sol) : 'var(--B)');
    this.engine.send('set', { phaseOn: v === 'phase' });
    if (v !== 'phase' && this.r3.hide === 2) this.clickSeg('hide', '0');
    this.draw();
  }
  setTab(v) {
    this.tab = v; this.q('.scanbtns').style.display = v === 'scan' ? '' : 'none'; this.drawCharts();
  }
  resetSeries() { this.series = []; this.ehist = []; if (!this.looping) this.loopPts = null; }

  scan(dir) {
    const tc = this.tc(), n = 16, lo = 0.55 * tc, hi = 1.5 * tc;
    const Ts = [...Array(n).keys()].map(k => lo + (hi - lo) * k / (n - 1));
    if (dir === 'cool') Ts.reverse();
    const N = this.info ? this.info.N : 2000, neq = N > 3000 ? 250 : 400, nmeas = N > 3000 ? 300 : 500;
    this.scanPts = []; this.scanDir = dir; this.rampDir = 0; this.rampUI(); this.note(''); this.looping = null;
    if (dir === 'cool') this.engine.send('randomize');
    this.engine.send('scan', { Ts, neq, nmeas, start: dir === 'heat' ? 'ordered' : 'random' });
    this.running = true; this.scanning = true; this.ui();
    this.q('.scanstat').textContent = 'סורק… כל נקודה: שיווי משקל ואז מדידה';
  }

  // ------------------------------------------------------------------ messages
  onMsg(m) {
    if (m.type === 'init') {
      this.info = m; const d3 = m.dim === 3; this.phase = null; if (this.r3) this.r3.lastPhase = null;
      this.q('.c2d').style.display = d3 ? 'none' : ''; this.q('.c3d').style.display = d3 ? '' : 'none';
      this.el.querySelectorAll('.only3d').forEach(e => e.style.display = d3 ? '' : 'none');
      (d3 ? this.r3 : this.r2).setLattice(m);
      return;
    }
    if (m.type === 'state') {
      // measured simulation speed (MCS per second), used to pace the slow heating / cooling
      const now = performance.now();
      if (m.running && this._pt && m.t > this._pt.t) {
        const v = (m.t - this._pt.t) / ((now - this._pt.at) / 1000); this.mps = this.mps ? 0.9 * this.mps + 0.1 * v : v; }
      this._pt = { t: m.t, at: now };
      // a reply to an older command (sent before the latest T / ramp change) must not write its stale T back
      this.st = m; if (m.id === undefined || !this.cmdId || m.id === this.cmdId) this.p.T = m.T;
      const tc = this.tc(), k = (this.p.J1 === 1 && this.p.J2 === 0) ? kelvin(this.p.lattice, this.p.xA) : null;
      const f = (v, d = 3) => (v === undefined ? '–' : v.toFixed(d));
      this.q('.rT').textContent = 'T = ' + f(m.T) + ' J'; this.q('.rTr').textContent = Math.abs(this.p.J1) > 0.02 ? f(m.T / tc, 2) : '–';
      this.q('.barfill').style.width = Math.max(0, Math.min(1, m.psi)) * 100 + '%';
      this.q('.rt').textContent = m.t.toLocaleString('en');
      this.q('.rpsi').textContent = f(m.psi); this.q('.re').textContent = f(m.e); this.q('.ra').textContent = f(m.alpha1);
      if (m.x !== undefined) this.q('.rx').textContent = f(m.x);
      this.q('.kel').innerHTML = k ? ` · <span class="ltr">${k.name} ≈ ${Math.round(m.T * k.K)} K</span>` : '';
      if (document.activeElement !== this.q('.sT')) this.updateTSlider();
      // the ramp reached the end of the scale (the engine stopped it); replies to older commands are ignored
      if (this.rampDir && m.id === this.cmdId && m.ramp === 0) {
        const d = this.rampDir; this.rampDir = 0; this.rampUI();
        if (this.looping) this.loopNext();
        else this.note(d > 0 ? 'החימום האיטי הגיע לסוף הסקאלה (2.2·Tc).' : 'הקירור האיטי הגיע לתחתית הסקאלה (0.02·Tc).'); }
      if (m.phase) this.phase = m.phase;
      if (m.ordFrac !== undefined) this.q('.rof').textContent = Math.round(m.ordFrac * 100) + '%';
      if (this.looping) this.loopTick(m);
      if (m.spins) { this.spins = m.spins; this.draw(); }
      (this.listeners || []).forEach(f => f(m, this));
      window.dispatchEvent(new CustomEvent('labstate', { detail: { m, lab: this } }));   // skins / achievements listen to this
      if (m.running) {
        this.series.push([m.t, m.T, m.e, m.psi, m.alpha1, m.x]); if (this.series.length > 1500) this.series.shift();
        this.ehist.push(m.e); if (this.ehist.length > 1500) this.ehist.shift();
      }
      this.drawChartsThrottled();
      return;
    }
    if (m.type === 'scan') {
      if (!this.scanning) return;          // a result that was already on its way when the scan was cancelled
      this.scanPts = m.points;
      if (m.done) this.scanning = false;
      this.q('.scanstat').textContent = m.done ? 'הסריקה הסתיימה ✓' : `נקודה ${m.points.length} מתוך 16…`;
      this.drawCharts(); return;
    }
    if (m.type === 'scanCancelled') { this.scanning = false; return; }
    if (m.type === 'stopped') { this.running = false; this.ui(); }
  }

  draw() {
    if (!this.info || !this.spins) return;
    const t0 = performance.now();
    (this.info.dim === 3 ? this.r3 : this.r2).draw(this.spins, this.phase);
    if (this.info.dim === 3 && this.running) this.perfGuard(performance.now() - t0);
  }
  // slow computer: if drawing the 3D lattice keeps taking > 45 ms a frame, step down to the next smaller lattice (once per size)
  perfGuard(ms) {
    this._ema = this._ema == null ? ms : 0.9 * this._ema + 0.1 * ms;
    this._nf = (this._nf || 0) + 1;
    if (this._nf < 30 || this._ema < 45) return;
    // a hidden or background tab draws slowly for reasons that have nothing to do with the lattice; the selftest switches the guard off
    if (document.hidden || this.noPerfGuard) return;
    const Ls = [...this.q('.selL').options].map(o => +o.value), i = Ls.indexOf(this.p.L);
    if (i <= 0 || Ls[i - 1] < 8) return;          // never below L = 8: smaller lattices no longer show a transition
    const L = Ls[i - 1], old = this.p.L; this._ema = null; this._nf = 0;
    const T = this.p.T, run = this.running, dir = this.rampDir;
    this.load({ L, T }); if (run) this.run(); if (dir) this.ramp(dir);
    const n = this.q('.perfnote'); n.hidden = false;
    n.textContent = `הסריג הוקטן מ-L=${old} ל-L=${L}, כי התצוגה התלת-ממדית איטית במחשב הזה. אפשר להחזיר ב"הגדרות מתקדמות".`;
  }
  drawChartsThrottled() { const now = performance.now(); if (now - (this._lc || 0) > 120) { this._lc = now; this.drawCharts(); this.drawMap(); } }

  // ---- the transition map: equilibrium psi(T/Tc) of the system on screen + "you are here" + recent path
  refCurve() {
    const p = this.p, D = window.RESEARCH || {}, near = (a, b) => Math.abs(a - b) < 0.02;
    if (p.lattice === 'chain' && p.J2 === 0) { const t = [0.02, 2.2];
      return { type: 'smooth', label: 'אין מעבר', src: 'פתרון מדויק: ψ = 0 בכל T > 0', main: { x: t, y: [0, 0] } }; }
    if (p.J1 < -0.02 && p.J2 === 0 && p.lattice === 'square' && near(p.xA, 0.5) && !p.h) {
      const t = [...Array(221).keys()].map(k => 0.01 + k / 100), tc0 = TC_SEP.square;
      return { type: 'smooth', label: 'רציף', src: 'יאנג: ההרכב של שתי הפאזות', main: { x: t, y: t.map(f => Theory.yang(f * tc0)) } }; }
    if (!(p.J1 > 0.02 && p.J2 === 0) || p.h) return null;
    const tc0 = (tcRef(p.lattice, p.xA) || {}).Tc; if (!tc0) return null;
    const ser = (T, y) => ({ x: T.map(t => t / tc0), y });
    if (p.lattice === 'square' && near(p.xA, 0.5)) {
      const t = [...Array(221).keys()].map(k => 0.01 + k / 100);
      return { type: 'smooth', label: 'רציף', src: 'פתרון מדויק (יאנג)', main: { x: t, y: t.map(f => Theory.yang(f * tc0)) } };
    }
    if (p.lattice === 'bcc' && near(p.xA, 0.5)) { const W = (D.wide || {}).bcc || (D.bcc && (D.bcc['16'] || Object.values(D.bcc).pop()));
      return W && { type: 'smooth', label: 'רציף', src: 'GPU', main: ser(W.T, W.psi) }; }
    if (p.lattice === 'fcc' && near(p.xA, 0.25)) { const W = D.wide || {}, H = W.fcc_heat || (D.fcc_heat || {})['12'], C = W.fcc_cool || (D.fcc_cool || {})['12'];
      return H && { type: 'sharp', label: 'חד', src: 'GPU', main: ser(H.T, H.psi), alt: C && ser(C.T, C.psi), altName: 'קירור' }; }
    if (p.lattice === 'fcc' && near(p.xA, 0.5)) { const C = (D.cuau || {})['12'];
      return C && { type: 'sharp', label: 'חד', src: 'GPU', main: ser(C.T, C.psi_ord), alt: ser(C.T, C.psi_rnd), altName: 'מהתחלה אקראית' }; }
    if (p.lattice === 'triangular' && near(p.xA, 1 / 3)) { const T = (D.tri || {})['48'];
      return T && { type: 'tri', label: 'דו-ממד, ⅓', src: 'GPU', main: ser(T.T, T.psi) }; }
    return null;
  }
  drawMap() {
    if (!this.chMap || !this.el.isConnected) return;
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const acc = css('--accent'), good = css('--good'), muted = css('--muted'), bad = css('--bad');
    const tc = this.tc(), known = !!tcRefFor(this.p) && !this.p.h, ref = this.refCurve(), ser = [];
    this.chMap.opt.x = this.p.lattice === 'chain' ? 'T / J' : 'T / Tc'; this.chMap.opt.y = this.p.J1 < 0 ? 'ψ (הפרדה)' : 'ψ';
    if (ref) {
      const col = ref.type === 'sharp' ? css('--s2') : css('--s1');   // same hues as the opening graph: continuous blue, sharp orange
      ser.push({ x: ref.main.x, y: ref.main.y, color: col, width: 2 });
      if (ref.alt) ser.push({ x: ref.alt.x, y: ref.alt.y, color: col, width: 1.5, dash: [4, 3] });
    }
    const S = this.series.slice(-300), LP = this.loopPts;
    if (LP && LP.length > 1) {          // a hysteresis loop: the way up and the way down in two colours
      const up = LP.filter(p => p[3] === 1), dn = LP.filter(p => p[3] === 2);
      if (up.length > 1) ser.push({ x: up.map(p => p[0]), y: up.map(p => p[1]), color: bad, width: 2 });
      if (dn.length > 1) ser.push({ x: dn.map(p => p[0]), y: dn.map(p => p[1]), color: css('--s1'), width: 2 });
    } else if (S.length > 1) ser.push({ x: S.map(r => r[1] / tc), y: S.map(r => r[3]), color: muted, width: 1.2 });
    const st = this.st;
    if (st) ser.push({ x: [st.T / tc], y: [st.psi], color: good, points: true, line: false, r: 6 });
    const sepL = this.p.J1 < 0, regions = known ? [{ x0: 0, x1: 1, color: css('--A'), alpha: .08, label: sepL ? 'שתי פאזות' : 'מסודרת', y: 0.5 }, { x0: 1, x1: 2.2, color: css('--B'), alpha: .05, label: sepL ? 'אחידה' : 'מופרעת', y: 0.5 }] : [];
    this.chMap.set(ser, { regions, vlines: known ? [{ x: 1, label: 'Tc' }] : [], legend: 'none' });
    const ty = this.q('.tmap-type');
    ty.innerHTML = ref ? `<span class="pill ${ref.type === 'sharp' ? 'sharp' : 'smooth'}">${ref.label}</span>` : '';
    let cap;
    if (this.p.lattice === 'chain') cap = 'בשרשרת חד-ממדית <b>אין מעבר פאזה</b>: בכל T > 0 הסדר ארוך-הטווח הוא 0 בשרשרת ארוכה. הנקודה הירוקה: המצב עכשיו (בשרשרת סופית ובטמפרטורה נמוכה ψ יכול להיות גדול מ-0 לזמן מה).';
    else if (this.p.h && tcRefFor(this.p)) cap = 'השדה h ≠ 0 מזיז את המעבר, ולכן T<sub>c</sub> של h = 0 כבר לא מסמן את הגבול. הנקודה הירוקה: המצב עכשיו.';
    else if (this.p.lattice === 'layered') cap = `שכבות: הסקאלה מבוססת על שיא החום הסגולי שמדדנו (L = 12) עבור J⊥ = ${this.p.J2}, כ-${this.tc().toFixed(2)}. זו הערכה, לא T<sub>c</sub> מדויק.`;
    else if (!known) cap = 'לפרמטרים האלה אין T<sub>c</sub> ידוע – הנקודה הירוקה מראה רק את המצב הנוכחי.';
    else {
      const sep = this.p.J1 < 0, f = st ? st.T / tc : null, where = f === null ? '' : (Math.abs(f - 1) < 0.03 ? '<b>ממש על המעבר</b> – כאן התנודות הכי גדולות'
        : f < 1 ? (sep ? 'מתחת למעבר: <b>שתי פאזות</b> (אזור עשיר ב-A ואזור עשיר ב-B)' : 'מתחת למעבר: <b>פאזה מסודרת</b>') : (sep ? 'מעל המעבר: <b>תמיסה אחידה</b>' : 'מעל המעבר: <b>פאזה מופרעת</b>'));
      cap = (where ? '🟢 אתם כאן: ' + where + '. ' : '') +
        (ref ? `הקו: שיווי משקל (${ref.src})${ref.alt ? `, המקווקו: ${ref.altName} – הפער ביניהם הוא היסטרזיס` : ''}. ` : '') +
        (LP && LP.length > 1 ? 'הלולאה שלכם: <b style="color:var(--bad)">אדום – בחימום</b>, <b style="color:var(--s1)">כחול – בקירור</b>.' : 'האפור: המסלול שלכם.');
    }
    this.q('.tmap-cap').innerHTML = cap;
  }

  drawCharts() {
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const acc = css('--accent'), A = css('--A'), muted = css('--muted'), bad = css('--bad'), good = css('--good');
    const tc = this.tc(), ref = tcRefFor(this.p), cap = this.q('.chcap');
    if (this.tab === 'time') {
      const S = this.series, t = S.map(r => r[0]);
      this.ch1.opt = { x: 'זמן (MCS)', y: 'ψ , α₁', yr: [-1.05, 1.55] };     // head-room above ψ = 1 for the legend
      const s1 = [{ name: this.p.J1 < 0 ? 'ψ  הפרדת פאזות' : 'ψ  סדר ארוך-טווח', x: t, y: S.map(r => r[3]), color: css('--s1') },
        { name: 'α₁  סדר קצר-טווח', x: t, y: S.map(r => r[4]), color: css('--s2') }];
      if (this.p.dyn === 'flip') s1.push({ name: 'x_A  הרכב', x: t, y: S.map(r => r[5]), color: css('--s3') });
      this.ch1.set(s1);
      this.ch2.opt = { x: 'זמן (MCS)', y: 'e / J' };
      this.ch2.set([{ name: 'אנרגיה לאתר', x: t, y: S.map(r => r[2]), color: css('--s3') }]);
      cap.textContent = 'ψ = 1 סדר מושלם, ψ ≈ 0 אין סדר. α₁ < 0: אטום מעדיף שכן מהסוג השני (סדר מקומי). צעד זמן (MCS) = ניסיון החלפה אחד לכל אטום.';
    } else if (this.tab === 'scan') {
      const P = this.scanPts, T = P.map(p => p.T);
      const L = Theory.LATTICES[this.p.lattice];
      const Tf = [...Array(120).keys()].map(k => 0.5 * tc + k / 119 * 1.2 * tc);
      const ser1 = [{ name: 'מונטה קרלו (חי)', x: T, y: P.map(p => p.psi), color: css('--s1'), points: true, line: false }];
      if (this.p.J1 > 0.02 && this.p.J2 === 0 && !['chain', 'layered'].includes(this.p.lattice) && !this.p.h) {      // Bragg–Williams of the same model (ordering, nearest neighbours)
        const jj = this.p.J1;
        const bwTs = [...Array(140).keys()].map(k => 0.5 * tc + k / 139 * (Math.max(1.6 * tc, 1.15 * L.z * 0.5 * jj) - 0.5 * tc));
        const bw = Theory.bwCurve(bwTs.map(t => t / jj), L.n, L.z, this.p.xA);
        ser1.push({ name: 'שדה ממוצע (Bragg–Williams)', x: bwTs, y: bw.map(b => b.psi), color: muted, dash: [6, 4] });
      }
      if (ref && this.p.lattice === 'square' && Math.abs(this.p.xA - 0.5) < 0.01)
        ser1.push({ name: 'מדויק (אונסאגר/יאנג)', x: Tf, y: Tf.map(Theory.yang), color: css('--s2'), width: 1.5 });
      this.ch1.opt = { x: 'T / J', y: 'ψ', yr: [0, 1.02] };
      this.ch1.set(ser1, { vlines: ref ? [{ x: tc, label: 'Tc' }] : [], legend: 'bl' });
      this.ch2.opt = { x: 'T / J', y: 'C / k_B   (חום סגולי)' };
      const ser2 = [{ name: 'C = N·Var(e)/T²', x: T, y: P.map(p => p.C), color: css('--s2'), points: true }];
      if (this.p.lattice === 'chain' && this.p.J2 === 0 && this.p.dyn !== 'flip') {     // exact chain: C = (J/T)² sech²(J/T) – a smooth bump, no divergence
        const j = Math.abs(this.p.J1) || 1; ser2.push({ name: 'מדויק (שרשרת): בלי שום שיא חד', x: Tf, y: Tf.map(t => (j / t) ** 2 / Math.cosh(j / t) ** 2), color: muted, dash: [6, 4] }); }
      this.ch2.set(ser2, { vlines: ref ? [{ x: tc, label: 'Tc' }] : [], legend: ser2.length > 1 ? 'tr' : 'none' });
      cap.textContent = 'כל נקודה: הגעה לשיווי משקל ואז ממוצע על מאות צעדים. החום הסגולי מחושב מתנודות האנרגיה (תנודה–דיסיפציה). קו מקווקו: תאוריית השדה הממוצע של אותו מודל – שימו לב כמה היא מגזימה ב-Tc.';
    } else {
      const E = this.ehist; if (E.length < 20) { this.ch1.set([]); this.ch2.set([]); cap.textContent = 'הפעילו את הסימולציה בטמפרטורה קבועה כדי לאסוף היסטוגרמה.'; return; }
      const lo = Math.min(...E), hi = Math.max(...E), nb = 30, w = (hi - lo) / nb || 1e-3, h = new Array(nb).fill(0);
      E.forEach(e => h[Math.min(nb - 1, Math.floor((e - lo) / w))]++);
      const xs = h.map((_, i) => lo + (i + 0.5) * w);
      this.ch1.opt = { x: 'e / J', y: 'P(e)  (שכיחות)' };
      this.ch1.set([{ x: xs, y: h.map(v => v / E.length / w), color: css('--s1'), bars: true }]);
      const t = this.series.map(r => r[0]);
      this.ch2.opt = { x: 'זמן (MCS)', y: 'e / J' };
      this.ch2.set([{ x: t, y: this.series.map(r => r[2]), color: css('--s3') }]);
      cap.textContent = `התפלגות האנרגיה ב-T = ${this.p.T.toFixed(3)} (מאופסת בכל שינוי טמפרטורה). פסגה אחת = פאזה אחת. שתי פסגות ליד Tc = דו-קיום שתי פאזות ⇒ מעבר מסדר ראשון.`;
    }
  }
}
