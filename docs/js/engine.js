/*
 * Alloy Ordering Lab – Monte Carlo engine (runs inside a Web Worker).
 *
 * Model: binary alloy on a lattice, Ising form.
 *   sigma_i = +1 (atom A) / -1 (atom B)
 *   H = J1 * sum_{nn} s_i s_j + J2 * sum_{nnn} s_i s_j      (J > 0: unlike atoms attract -> ordering)
 *   J1 < 0: like atoms attract -> phase separation (clustering) instead of ordering.
 * Dynamics: Kawasaki exchange (composition conserved), Metropolis acceptance.
 *   'flip'   : open system (grand canonical): an atom may turn A <-> B in contact with a reservoir;
 *              the field h = (mu_A - mu_B)/2 is the alloy's version of the magnetic field, H -= h * sum s_i
 *   'global' : swap any A with any B  (fast equilibrium)
 *   'local'  : swap nearest neighbours (diffusion-like kinetics)
 * Time unit: 1 MCS (Monte Carlo step) = N swap attempts.
 *
 * The worker is created from this function's source text (Blob URL), so the page
 * also works when opened directly from disk (file://).
 */
function ENGINE_WORKER() {
  'use strict';

  // ------------------------------------------------------------ RNG: xoshiro128**
  let s0, s1, s2, s3;
  function seed(n) {
    let x = (n >>> 0) || 1;
    const sm = () => { x = (x + 0x9E3779B9) >>> 0; let z = x;
      z = Math.imul(z ^ (z >>> 16), 0x85EBCA6B) >>> 0; z = Math.imul(z ^ (z >>> 13), 0xC2B2AE35) >>> 0;
      return (z ^ (z >>> 16)) >>> 0; };
    s0 = sm(); s1 = sm(); s2 = sm(); s3 = sm();
  }
  function rnd() {               // uniform in [0,1)
    const r = Math.imul(((Math.imul(s1, 5) << 7) | (Math.imul(s1, 5) >>> 25)), 9) >>> 0;
    const t = (s1 << 9) >>> 0;
    s2 ^= s0; s3 ^= s1; s1 ^= s2; s0 ^= s3; s2 ^= t; s3 = ((s3 << 11) | (s3 >>> 21)) >>> 0;
    s0 >>>= 0; s1 >>>= 0; s2 >>>= 0;
    return r / 4294967296;
  }

  // ------------------------------------------------------------ lattices
  const CUBIC_BASIS = {
    sc: [[0, 0, 0]], bcc: [[0, 0, 0], [1, 1, 1]],
    fcc: [[0, 0, 0], [1, 1, 0], [1, 0, 1], [0, 1, 1]],
  };

  // per-site cosine / sine of the longest wave along each lattice axis (for the phase-separation order parameter)
  function waves(cells, N, L, axes) {
    const fc = [], fs = [];
    for (let a = 0; a < axes; a++) { const c = new Float32Array(N), sn = new Float32Array(N);
      for (let n = 0; n < N; n++) { const ph = 2 * Math.PI * cells[n * 3 + a] / L; c[n] = Math.cos(ph); sn[n] = Math.sin(ph); }
      fc.push(c); fs.push(sn); }
    return { fc, fs };
  }

  // 1D chain: a ring of L sites, shells = first and second neighbours
  function build1D(L) {
    const N = L, nbr = [1, 2].map(d => { const t = new Int32Array(N * 2);
      for (let i = 0; i < N; i++) { t[2 * i] = (i + d) % N; t[2 * i + 1] = (i - d + N) % N; } return { t, z: 2 }; });
    const sub = new Int8Array(N), pos = new Float32Array(N * 3), cells = new Int32Array(N * 3);
    for (let i = 0; i < N; i++) { sub[i] = i % 2; pos[3 * i] = i; cells[3 * i] = i; }
    return { N, nbr, sub, nsub: 2, pos, dim: 1, ...waves(cells, N, L, 1) };
  }

  function build2D(kind, L) {
    const N = L * L, tri = kind === 'triangular';
    const metric = tri ? (a, b) => a * a + b * b + a * b : (a, b) => a * a + b * b;
    const vecs = [];
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (a || b) vecs.push([a, b]);
    const shells = [...new Set(vecs.map(v => metric(v[0], v[1])))].sort((p, q) => p - q).slice(0, 2);
    const idx = (i, j) => (((i % L) + L) % L) * L + (((j % L) + L) % L);
    const nbr = shells.map(d2 => {
      const dv = vecs.filter(v => metric(v[0], v[1]) === d2), z = dv.length, t = new Int32Array(N * z);
      for (let i = 0; i < L; i++) for (let j = 0; j < L; j++)
        dv.forEach((v, k) => { t[idx(i, j) * z + k] = idx(i + v[0], j + v[1]); });
      return { t, z };
    });
    const sub = new Int8Array(N), pos = new Float32Array(N * 3), cells = new Int32Array(N * 3);
    for (let i = 0; i < L; i++) for (let j = 0; j < L; j++) {
      const n = idx(i, j); cells[3 * n] = i; cells[3 * n + 1] = j;
      sub[n] = tri ? (((i - j) % 3) + 3) % 3 : (i + j) % 2;
      pos[3 * n] = tri ? i + 0.5 * j : i; pos[3 * n + 1] = tri ? Math.sqrt(3) / 2 * j : j; pos[3 * n + 2] = 0;
    }
    return { N, nbr, sub, nsub: tri ? 3 : 2, pos, dim: 2, ...waves(cells, N, L, 2) };
  }

  // 'layered': simple cubic, but shell 1 = bonds inside a layer and shell 2 = bonds between layers,
  // so J2 plays the role of the inter-layer coupling J_perp
  function buildCubic(kind, L) {
    const layered = kind === 'layered'; if (layered) kind = 'sc';
    const basis = CUBIC_BASIS[kind], nb = basis.length, n2 = 2 * L;
    const bkey = b => b[0] * 4 + b[1] * 2 + b[2];
    const bset = new Map(basis.map((b, k) => [bkey(b), k]));
    const mod = (a, m) => ((a % m) + m) % m;
    const index = (x, y, z) => {
      x = mod(x, n2); y = mod(y, n2); z = mod(z, n2);
      const b = bset.get((x % 2) * 4 + (y % 2) * 2 + (z % 2));
      return (((x >> 1) * L + (y >> 1)) * L + (z >> 1)) * nb + b;
    };
    const vecs = [];
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (let c = -4; c <= 4; c++)
      if ((a || b || c) && bset.has(mod(a, 2) * 4 + mod(b, 2) * 2 + mod(c, 2))) vecs.push([a, b, c]);
    const d2 = v => v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    let shells = [...new Set(vecs.map(d2))].sort((p, q) => p - q).slice(0, 2);
    const N = L * L * L * nb, sites = [];
    for (let x = 0; x < L; x++) for (let y = 0; y < L; y++) for (let z = 0; z < L; z++)
      for (const b of basis) sites.push([2 * x + b[0], 2 * y + b[1], 2 * z + b[2]]);
    const sets = layered ? [vecs.filter(v => d2(v) === shells[0] && v[2] === 0), vecs.filter(v => d2(v) === shells[0] && v[2] !== 0)]
                         : shells.map(r2 => vecs.filter(v => d2(v) === r2));
    const nbr = sets.map(dv => {
      const z = dv.length, t = new Int32Array(N * z);
      sites.forEach((p, n) => dv.forEach((v, k) => { t[n * z + k] = index(p[0] + v[0], p[1] + v[1], p[2] + v[2]); }));
      return { t, z };
    });
    const cells = new Int32Array(N * 3);
    sites.forEach((p, n) => { cells[3 * n] = p[0] >> 1; cells[3 * n + 1] = p[1] >> 1; cells[3 * n + 2] = p[2] >> 1; });
    const sub = new Int8Array(N), pos = new Float32Array(N * 3);
    sites.forEach((p, n) => {
      sub[n] = kind === 'sc' ? ((p[0] + p[1] + p[2]) / 2) % 2 : n % nb;
      pos[3 * n] = p[0] / 2; pos[3 * n + 1] = p[1] / 2; pos[3 * n + 2] = p[2] / 2;
    });
    return { N, nbr, sub, nsub: kind === 'sc' ? 2 : nb, pos, dim: 3, ...waves(cells, N, L, 3) };
  }

  // ------------------------------------------------------------ state
  let lat = null, s = null, N = 0, nA = 0, xA = 0.5;
  let J1 = 1, J2 = 0, T = 2, local = false, flip = false, h = 0;
  let S1 = 0, S2 = 0;                 // sum of s_i s_j over shell-1 / shell-2 bonds
  let countA = null, orderNorm = 1;
  let t = 0, running = false, ramp = 0, Tmin = 0.05, Tmax = 20, cmdId = 0;   // cmdId: last 'set' the page sent, echoed back
  let speed = 1;                      // MCS per frame target multiplier
  let history = [], histE = [];
  const HIST_MAX = 4000, HISTE_MAX = 3000;
  let scan = null;

  // ------------------------------------------------------------ local phase of every site
  // Is the neighbourhood of a site ordered (and in which variant), or is it the disordered solid solution?
  // Count the minority atoms on each sublattice around the site (the site + shells 1 and 2, then summed
  // once more over shell 1, about 50-250 sites), and compare with the perfect ordered pattern:
  // psi_loc = (mean occupancy of the m most-occupied sublattices - mean of the rest) / (the same for perfect order).
  // psi_loc > 0.5: ordered, variant = which sublattice(s) the minority prefers. Otherwise: solid solution.
  let phaseBuf = null, cntBuf = null, totBuf = null, ordFrac = 0, lastPhase = 0, phaseOn = false;
  const PAIR = [[-1, 0, 1, 2], [0, -1, 3, 4], [1, 3, -1, 5], [2, 4, 5, -1]];     // two of four sublattices -> variant 0..5
  function localPhase() {
    const k = lat.nsub, minor = xA <= 0.5 ? 1 : -1, xm = Math.min(xA, 1 - xA);
    const m = Math.max(1, Math.min(k - 1, Math.round(xm * k)));
    const ideal = Math.min(1, xm * k / m) - Math.max(0, (xm * k - m) / (k - m));
    if (!phaseBuf || phaseBuf.length !== N) { phaseBuf = new Uint8Array(N); cntBuf = new Float32Array(N * k); totBuf = new Float32Array(N * k); }
    const sub = lat.sub, n1 = lat.nbr[0], n2 = lat.nbr[1];
    cntBuf.fill(0); totBuf.fill(0);
    for (let i = 0; i < N; i++) {
      const b = i * k;
      totBuf[b + sub[i]]++; if (s[i] === minor) cntBuf[b + sub[i]]++;
      for (const nb of [n1, n2]) { if (!nb) continue; const o = i * nb.z;
        for (let a = 0; a < nb.z; a++) { const j = nb.t[o + a]; totBuf[b + sub[j]]++; if (s[j] === minor) cntBuf[b + sub[j]]++; } }
    }
    const c = new Float64Array(k), tt = new Float64Array(k), idx = [...Array(k).keys()];
    let nOrd = 0;
    for (let i = 0; i < N; i++) {
      for (let q = 0; q < k; q++) { c[q] = cntBuf[i * k + q]; tt[q] = totBuf[i * k + q]; }
      const o = i * n1.z;
      for (let a = 0; a < n1.z; a++) { const j = n1.t[o + a] * k; for (let q = 0; q < k; q++) { c[q] += cntBuf[j + q]; tt[q] += totBuf[j + q]; } }
      for (let q = 0; q < k; q++) c[q] = tt[q] ? c[q] / tt[q] : 0;
      idx.sort((a, b) => c[b] - c[a]);
      let top = 0, rest = 0;
      for (let r = 0; r < k; r++) { if (r < m) top += c[idx[r]]; else rest += c[idx[r]]; }
      const psi = (top / m - rest / (k - m)) / ideal;
      let v = 0;
      if (psi > 0.5) { v = 1 + (m === 1 ? idx[0] : PAIR[idx[0]][idx[1]]); nOrd++; }
      phaseBuf[i] = v;
    }
    ordFrac = nOrd / N;
  }

  function fieldSum(nb, i) {
    const z = nb.z, t = nb.t, o = i * z; let a = 0;
    for (let k = 0; k < z; k++) a += s[t[o + k]];
    return a;
  }

  function recompute() {
    S1 = 0; S2 = 0; countA = new Int32Array(lat.nsub);
    for (let i = 0; i < N; i++) {
      S1 += s[i] * fieldSum(lat.nbr[0], i);
      if (lat.nbr[1]) S2 += s[i] * fieldSum(lat.nbr[1], i);
      if (s[i] > 0) countA[lat.sub[i]]++;
    }
    S1 /= 2; S2 /= 2;
  }

  function computeOrderNorm() {
    const k = lat.nsub, c = new Array(k).fill(0); let left = xA * k;
    for (let q = 0; q < k; q++) { c[q] = Math.min(1, left); left -= c[q]; }
    orderNorm = c.reduce((a, v) => a + (v - xA) ** 2, 0) || 1;
  }

  function orderedConfig() {
    s.fill(-1); let left = nA;
    for (let q = 0; q < lat.nsub && left > 0; q++)
      for (let i = 0; i < N && left > 0; i++) if (lat.sub[i] === q) { s[i] = 1; left--; }
  }

  function randomConfig() {
    s.fill(-1); for (let i = 0; i < nA; i++) s[i] = 1;
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const v = s[i]; s[i] = s[j]; s[j] = v; }
  }

  function init(p) {
    seed(p.seed ?? 12345);
    lat = p.lattice === 'chain' ? build1D(p.L) : (p.lattice === 'square' || p.lattice === 'triangular') ? build2D(p.lattice, p.L) : buildCubic(p.lattice, p.L);
    N = lat.N; xA = p.xA; nA = Math.round(xA * N); xA = nA / N;
    J1 = p.J1 ?? 1; J2 = p.J2 ?? 0; T = p.T ?? 2; local = !!p.local; flip = p.dyn === 'flip'; h = p.h ?? 0; phaseOn = !!p.phaseOn; lastPhase = 0;
    s = new Int8Array(N);
    (p.init === 'ordered' ? orderedConfig : randomConfig)();
    computeOrderNorm(); recompute();
    t = 0; history = []; histE = []; ramp = 0; scan = null;
    postMessage({ type: 'init', N, dim: lat.dim, nsub: lat.nsub, pos: lat.pos, sub: lat.sub, L: p.L, lattice: p.lattice, xA });
    send(true);
  }

  // ------------------------------------------------------------ Monte Carlo
  function sweep() {
    if (flip) return sweepFlip();
    const n0 = lat.nbr[0], n1 = lat.nbr[1], z0 = n0.z, beta = 1 / T, useJ2 = J2 !== 0 && n1;
    for (let k = 0; k < N; k++) {
      const i = (rnd() * N) | 0;
      const j = local ? n0.t[i * z0 + ((rnd() * z0) | 0)] : (rnd() * N) | 0;
      const si = s[i], sj = s[j];
      if (si === sj) continue;
      const a1 = -2 * si * fieldSum(n0, i), a2 = useJ2 ? -2 * si * fieldSum(n1, i) : 0;
      s[i] = -si;
      const b1 = -2 * sj * fieldSum(n0, j), b2 = useJ2 ? -2 * sj * fieldSum(n1, j) : 0;
      const d1 = a1 + b1, d2 = a2 + b2, dE = J1 * d1 + J2 * d2;
      if (dE <= 0 || rnd() < Math.exp(-beta * dE)) {
        s[j] = -sj; S1 += d1; S2 += d2;
        if (si > 0) { countA[lat.sub[i]]--; countA[lat.sub[j]]++; } else { countA[lat.sub[i]]++; countA[lat.sub[j]]--; }
      } else s[i] = si;
    }
    t++;
  }

  // open system: one attempt per site to turn A <-> B; dE = -2 s_i (J1 f1 + J2 f2 - h)
  function sweepFlip() {
    const n0 = lat.nbr[0], n1 = lat.nbr[1], beta = 1 / T, useJ2 = J2 !== 0 && n1;
    for (let k = 0; k < N; k++) {
      const i = (rnd() * N) | 0, si = s[i], f1 = fieldSum(n0, i), f2 = useJ2 ? fieldSum(n1, i) : 0;
      const dE = -2 * si * (J1 * f1 + J2 * f2 - h);
      if (dE <= 0 || rnd() < Math.exp(-beta * dE)) {
        s[i] = -si; S1 -= 2 * si * f1; if (n1) S2 -= 2 * si * (useJ2 ? f2 : fieldSum(n1, i));
        if (si > 0) { countA[lat.sub[i]]--; nA--; } else { countA[lat.sub[i]]++; nA++; }
      }
    }
    xA = nA / N; computeOrderNorm();
    t++;
  }

  // phase separation (J1 < 0): strength of the longest composition wave, = 1 for a perfect two-slab state
  function psiSep() {
    let best = 0;
    for (let a = 0; a < lat.fc.length; a++) { const c = lat.fc[a], sn = lat.fs[a]; let C = 0, S = 0;
      for (let n = 0; n < N; n++) { C += s[n] * c[n]; S += s[n] * sn[n]; }
      best = Math.max(best, Math.hypot(C, S)); }
    return Math.min(1, best / N * Math.PI / 2);
  }

  function observables() {
    const per = N / lat.nsub; let q = 0;
    for (let k = 0; k < lat.nsub; k++) q += (countA[k] / per - xA) ** 2;
    // ordering: sublattice order; separation: the composition wave (fixed x) or the composition itself (open system)
    const psi = J1 >= 0 ? Math.sqrt(q / orderNorm) : flip ? Math.abs(2 * xA - 1) : psiSep();
    const e = (J1 * S1 + J2 * S2) / N;
    // Warren-Cowley SRO, first shell: alpha1 = 1 - P(B next to A) / x_B
    const z = lat.nbr[0].z, nb = N * z / 2, fAB = (1 - S1 / nb) / 2;
    const xB = 1 - xA, alpha1 = (xA > 0 && xB > 0) ? 1 - (fAB * nb) / (N * xA * z) / xB : 0;
    return { e, psi, alpha1, x: xA };
  }

  // ------------------------------------------------------------ automatic temperature scan
  function scanStep() {
    const sc = scan, o = observables();
    if (sc.phase === 'eq') { if (++sc.k >= sc.neq) { sc.phase = 'meas'; sc.k = 0; sc.E = []; sc.P = []; } return; }
    sc.E.push(o.e); sc.P.push(o.psi);
    if (++sc.k >= sc.nmeas) {
      const m = a => a.reduce((x, y) => x + y, 0) / a.length;
      const v = a => { const mu = m(a); return m(a.map(x => (x - mu) ** 2)); };
      const p2 = m(sc.P.map(x => x * x)), p4 = m(sc.P.map(x => x ** 4));
      sc.out.push({ T, e: m(sc.E), psi: m(sc.P), C: N * v(sc.E) / (T * T), chi: N * v(sc.P) / T, U: 1 - p4 / (3 * p2 * p2) });
      postMessage({ type: 'scan', points: sc.out, done: sc.i + 1 >= sc.Ts.length });
      if (++sc.i >= sc.Ts.length) { scan = null; running = false; postMessage({ type: 'stopped' }); return; }
      T = sc.Ts[sc.i]; sc.phase = 'eq'; sc.k = 0;
    }
  }

  // ------------------------------------------------------------ loop
  function send(withSpins) {
    if (!lat) return;
    const o = observables();
    const msg = { type: 'state', t, T, ...o, running, ramp, id: cmdId };
    if (withSpins) {
      msg.spins = s.slice();
      const now = performance.now();
      if (now - lastPhase > 150 || !running) { localPhase(); lastPhase = now; if (phaseOn) msg.phase = phaseBuf.slice(); }
      msg.ordFrac = ordFrac;
    }
    postMessage(msg);
  }

  let lastSend = 0;
  function loop() {
    if (!running) return;
    const t0 = performance.now(), budget = 14 * speed;
    do {
      sweep();
      if (ramp) { T = Math.min(Tmax, Math.max(Tmin, T + ramp)); if (T === Tmin || T === Tmax) ramp = 0; }
      if (scan) { scanStep(); if (!running) break; }
      const o = observables();
      history.push([t, T, o.e, o.psi, o.alpha1]); if (history.length > HIST_MAX) history.shift();
      histE.push(o.e); if (histE.length > HISTE_MAX) histE.shift();
    } while (performance.now() - t0 < budget);
    const now = performance.now();
    if (now - lastSend > 30) { send(true); lastSend = now; }
    setTimeout(loop, 0);
  }

  onmessage = ev => {
    const m = ev.data;
    if (!lat && m.cmd !== 'init') return;
    switch (m.cmd) {
      case 'init': init(m.p); break;
      case 'run': if (!running) { running = true; loop(); } break;
      case 'pause': running = false; scan = null; send(true); break;
      case 'step': for (let k = 0; k < (m.n || 1); k++) sweep(); send(true); break;
      case 'set':
        if ('T' in m) T = m.T; if ('J1' in m) { J1 = m.J1; } if ('J2' in m) { J2 = m.J2; recompute(); }
        if ('local' in m) local = m.local; if ('speed' in m) speed = m.speed;
        if ('dyn' in m) flip = m.dyn === 'flip'; if ('h' in m) h = m.h;
        if ('ramp' in m) ramp = m.ramp; if ('id' in m) cmdId = m.id;
        if ('phaseOn' in m) { phaseOn = m.phaseOn; lastPhase = 0; }
        if ('Tlo' in m) Tmin = m.Tlo; if ('Thi' in m) Tmax = m.Thi;
        if ('T' in m && scan) { scan = null; postMessage({ type: 'scanCancelled' }); }
        send(false); break;
      case 'randomize': randomConfig(); recompute(); history = []; histE = []; send(true); break;
      case 'order': orderedConfig(); recompute(); history = []; histE = []; send(true); break;
      case 'history': postMessage({ type: 'history', history, histE }); break;
      case 'clearHist': history = []; histE = []; break;
      case 'series': {        // independent measurement run: neq sweeps to settle, then n samples every `every` sweeps
        const out = { type: 'series', tag: m.tag, psi: [], e: [], x: [] };
        for (let k = 0; k < m.neq; k++) sweep();
        for (let k = 0; k < m.n; k++) { for (let j = 0; j < m.every; j++) sweep(); const o = observables(); out.psi.push(o.psi); out.e.push(o.e); out.x.push(o.x); }
        postMessage(out); break;
      }
      case 'scan':
        scan = { Ts: m.Ts, i: 0, neq: m.neq, nmeas: m.nmeas, phase: 'eq', k: 0, out: [] };
        T = m.Ts[0]; ramp = 0;
        if (m.start === 'ordered') { orderedConfig(); recompute(); }
        if (!running) { running = true; loop(); }
        break;
    }
  };
}

/* ---------------------------------------------------------------- main-thread wrapper */
class Engine {
  constructor(onMsg) {
    const src = '(' + ENGINE_WORKER.toString() + ')()';
    this.w = new Worker(URL.createObjectURL(new Blob([src], { type: 'application/javascript' })));
    this.w.onmessage = e => onMsg(e.data);
    this.w.onerror = e => console.error('simulation worker error:', e.message, 'line', e.lineno);
  }
  send(cmd, extra = {}) { this.w.postMessage({ cmd, ...extra }); }
  init(p) { this.send('init', { p }); }
}
