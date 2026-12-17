// Quench comparison (square L=128, x=1/2, nearest-neighbour exchange): psi and excess energy at the end, 5 seeds each.
// node tools/quench_compare.js
const { make } = require('./engine_harness.js');
const TC = 2 / Math.log(1 + Math.SQRT2);
function run(kind, seed) {
  const E = make(), R = { q20: [3, 0.2], q50: [3, 0.5], q80: [3, 0.8], q95: [3, 0.95], s20: [1.3, 0.2], h150: [0.3, 1.5] }[kind];
  E.send('init', { p: { seed, lattice: 'square', L: 128, xA: 0.5, J1: 1, T: R[0] * TC, local: true, init: kind === 'h150' ? 'ordered' : 'random' } });
  const step = (T, n) => { E.send('set', { T }); E.out.length = 0; E.send('series', { tag: 1, neq: 0, n, every: 1 }); return E.out.find(m => m.type === 'series'); };
  let r;
  if (kind === 's20') { for (let k = 0; k < 20; k++) step((R[0] + (R[1] - R[0]) * (k + 1) / 20) * TC, 50); r = step(R[1] * TC, 1000); }
  else r = step(R[1] * TC, 1500);
  const n = r.psi.length - 1; return { psi: r.psi[n], ex: r.e[n] + 2 };
}
for (const k of (process.argv[2] || 'q20,s20,q50,q80,q95,h150').split(',')) {
  const rs = [1, 2, 3, 4, 5].map(s => run(k, s)), m = a => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(k.padEnd(5), 'psi', rs.map(r => r.psi.toFixed(2)).join(' '), ' mean', m(rs.map(r => r.psi)).toFixed(2),
    ' | ex', rs.map(r => r.ex.toFixed(3)).join(' '), ' mean', m(rs.map(r => r.ex)).toFixed(3));
}
