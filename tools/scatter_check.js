// Checks the diffraction and block-spin code against exact results: node tools/scatter_check.js
const { make } = require('./engine_harness.js'), Sc = require('../docs/js/scatter.js');
const TC = 2 / Math.log(1 + Math.SQRT2);
function snaps(p, neq, n, every) {
  const E = make(); E.send('init', { p: { seed: 5, init: 'random', ...p } });
  const info = E.out.find(m => m.type === 'init');
  E.send('step', { n: neq }); const out = [];
  for (let k = 0; k < n; k++) { E.out.length = 0; E.send('step', { n: every }); out.push(E.out.find(m => m.spins).spins); }
  return { info, out };
}
function avgS(info, out) { let A = null, g;
  for (const s of out) { g = Sc.grid(info, s); const S = Sc.sq(g); if (!A) A = new Float64Array(S.length); for (let i = 0; i < S.length; i++) A[i] += S[i] / out.length; }
  return { S: A, g }; }
const exactXi = T => { const K = 1 / T; return 1 / (Math.log(1 / Math.tanh(K)) - 2 * K); };
const arg = process.argv[2] || 'xi';
if (arg === 'xi') {
  console.log('square L=96, x=1/2: second-moment xi vs exact (Onsager, exponential) above Tc');
  for (const r of [2, 1.5, 1.2, 1.1, 1.05]) {
    const { info, out } = snaps({ lattice: 'square', L: 96, xA: 0.5, T: r * TC }, 1500, 120, 30), { S, g } = avgS(info, out), Q = Sc.peak(S, g, Sc.candidates(info, 1));
    console.log(`  T/Tc ${r}  Q ${Q} (q=${Sc.qOf(g, ...Q).map(v => v.toFixed(2))})  S(Q) ${S[Q[0] * g.M + Q[1]].toFixed(1)}  xi ${Sc.xi(S, g, Q).xi.toFixed(2)}  exact ${exactXi(r * TC).toFixed(2)}`);
  }
  const { info, out } = snaps({ lattice: 'square', L: 64, xA: 0.5, T: 0.7 * TC, init: 'ordered' }, 1500, 20, 25), { S, g } = avgS(info, out), Q = Sc.peak(S, g, Sc.candidates(info, 1));
  console.log(`  ordered T/Tc 0.7: S(Q)/N ${(S[Q[0] * g.M + Q[1]] / g.N).toFixed(3)} (psi^2 Yang ${(Math.pow(1 - Math.sinh(2 / (0.7 * TC)) ** -4, 0.25)).toFixed(3)})`);
}
if (arg === 'peaks') {
  for (const [lat, x, L, Tr] of [['triangular', 1 / 3, 36, 0.6], ['bcc', 0.5, 10, 0.6], ['fcc', 0.25, 8, 0.6], ['sc', 0.5, 10, 0.6], ['fcc', 0.5, 8, 0.6]]) {
    const tc = { triangular: 0.61, bcc: 6.354, fcc: 1.81, sc: 4.51 }[lat] * (lat === 'fcc' && x === 0.5 ? 0.96 : 1);
    const { info, out } = snaps({ lattice: lat, L, xA: x, T: Tr * tc, init: 'ordered' }, 300, 4, 20), { S, g } = avgS(info, out);
    console.log('  candidates', Sc.candidates(info, 1).map(c => '(' + Sc.qOf(g, ...c).map(v => v.toFixed(2)) + ')').join(' '));
    const top = []; for (let a = 0; a < g.M; a++) for (let b = 0; b < g.M; b++) top.push([S[a * g.M + b] / g.N, Sc.qOf(g, a, b).map(v => +v.toFixed(2))]);
    top.sort((p, q) => q[0] - p[0]);
    console.log(lat, x, g.plane, 'strongest q:', top.slice(0, 4).map(t => `(${t[1]}) ${t[0].toFixed(2)}`).join('  '));
  }
}
if (arg === 'rg') {
  console.log('square L=81 block spins, |m| per level (0 = staggered lattice), mean over snapshots');
  for (const r of [0.85, 0.95, 1.0, 1.05, 1.2]) {
    const { info, out } = snaps({ lattice: 'square', L: 81, xA: 0.5, T: r * TC, init: r < 1 ? 'ordered' : 'random' }, 1500, 40, 25);
    const acc = [0, 0, 0, 0]; out.forEach(s => Sc.blocks(info, s, 1).forEach((b, k) => acc[k] += b.m / out.length));
    console.log(`  T/Tc ${r}: ` + acc.map(v => v.toFixed(2)).join('  '));
  }
}
