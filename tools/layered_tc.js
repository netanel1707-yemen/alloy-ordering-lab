// Tc of the layered (anisotropic simple-cubic) lattice vs inter-layer coupling R = J_perp / J: Binder crossing of L=8 and L=12
const { make } = require('./engine_harness.js');
function binder(R, L, T) {
  const E = make(); E.send('init', { p: { seed: 5 + L, init: 'ordered', lattice: 'layered', L, xA: 0.5, J1: 1, J2: R, T } });
  E.send('series', { tag: 1, neq: 800, n: +(process.env.NS || 5000), every: 1 });
  const p = E.out.find(m => m.type === 'series').psi, m = a => a.reduce((x, y) => x + y, 0) / a.length;
  const p2 = m(p.map(v => v * v)), p4 = m(p.map(v => v ** 4)); return 1 - p4 / (3 * p2 * p2);
}
for (const R of (process.argv[2] || '0,0.01,0.03,0.1,0.3,1').split(',').map(Number)) {
  const lo = +(process.argv[3] || 2.1), hi = +(process.argv[4] || 4.8), n = +(process.argv[5] || 15), Ts = [...Array(n).keys()].map(k => lo + (hi - lo) * k / (n - 1));
  const d = Ts.map(T => binder(R, 12, T) - binder(R, 8, T));
  let tc = null; for (let i = 1; i < Ts.length; i++) if (d[i - 1] > 0 && d[i] <= 0) tc = Ts[i - 1] + (Ts[i] - Ts[i - 1]) * d[i - 1] / (d[i - 1] - d[i]);
  console.log('R', R, 'Tc', tc && tc.toFixed(3), 'range', lo.toFixed(2), hi.toFixed(2), 'diffs', d.map(v => v.toFixed(2)).join(' '));
}
