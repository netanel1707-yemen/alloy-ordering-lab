// Specific-heat peak of the layered lattice (L=12) vs inter-layer coupling R: a finite-size estimate of Tc
const { make } = require('./engine_harness.js');
function C(R, T) {
  const E = make(); E.send('init', { p: { seed: 3, init: 'ordered', lattice: 'layered', L: 12, xA: 0.5, J1: 1, J2: R, T } });
  E.send('series', { tag: 1, neq: 800, n: 4000, every: 1 });
  const e = E.out.find(m => m.type === 'series').e, m = a => a.reduce((x, y) => x + y, 0) / a.length, mu = m(e);
  return 1728 * m(e.map(v => (v - mu) ** 2)) / (T * T);
}
for (const R of [0, 0.01, 0.03, 0.1, 0.3, 1]) {
  const Ts = [...Array(29).keys()].map(k => 2.0 + k * 0.1), Cs = Ts.map(T => C(R, T));
  // smooth over three points, then take the maximum
  const sm = Cs.map((c, i) => (Cs[Math.max(0, i - 1)] + c + Cs[Math.min(Cs.length - 1, i + 1)]) / 3);
  const k = sm.indexOf(Math.max(...sm));
  console.log('R', R, 'Tpeak', Ts[k].toFixed(2), 'Cmax', sm[k].toFixed(2));
}
