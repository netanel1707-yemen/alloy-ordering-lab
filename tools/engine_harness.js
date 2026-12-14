// Runs the browser engine (worker source) in Node for numerical checks: node tools/engine_harness.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../docs/js/engine.js'), 'utf8');
function make() {
  const out = []; const g = { postMessage: m => out.push(m), performance: { now: () => Date.now() }, setTimeout: () => {} };
  const body = src.slice(src.indexOf('function ENGINE_WORKER()'), src.indexOf('/* ----------------------------------------------------------------'));
  // run the worker body with onmessage captured
  const w = new Function('postMessage', 'performance', 'setTimeout', 'let onmessage;\n' + body.replace(/^function ENGINE_WORKER\(\) \{/, '').replace(/\}\s*$/, '') + '\nreturn m => onmessage({ data: m });');
  const send = w(g.postMessage, g.performance, g.setTimeout);
  return { send: (cmd, x = {}) => send({ cmd, ...x }), out };
}
function measure(p, neq, n) {
  const E = make(); E.send('init', { p: { seed: 11, init: 'random', ...p } });
  E.send('series', { tag: 1, neq, n, every: 2 });
  const r = E.out.find(m => m.type === 'series'), m = a => a.reduce((x, y) => x + y, 0) / a.length;
  return { psi: m(r.psi), e: m(r.e), x: m(r.x) };
}
module.exports = { make, measure };
if (require.main === module) {
  const f = v => v.toFixed(3);
  console.log('chain J=1 (ordering), e vs exact -tanh(1/T):');
  for (const T of [0.5, 1, 2]) { const r = measure({ lattice: 'chain', L: 512, xA: 0.5, T }, 2000, 400); console.log('  T', T, 'e', f(r.e), 'exact', f(-Math.tanh(1 / T)), 'psi', f(r.psi)); }
  console.log('square J1=-1 fixed x=0.5 (separation), psi_sep:');
  for (const T of [1.5, 2.0, 2.6, 3.5]) { const r = measure({ lattice: 'square', L: 48, xA: 0.5, J1: -1, T }, 3000, 300); console.log('  T', T, 'psi', f(r.psi), 'e', f(r.e)); }
  const yang = T => { const v = 1 - Math.sinh(2 / T) ** -4; return v > 0 ? v ** 0.125 : 0; };
  console.log('square open system h=0, J1=-1: |2x-1| vs Yang m:');
  for (const T of [1.5, 2.0, 2.2, 3]) { const r = measure({ lattice: 'square', L: 48, xA: 0.5, J1: -1, T, dyn: 'flip', init: 'ordered' }, 3000, 300); console.log('  T', T, 'psi', f(r.psi), 'yang', f(yang(T)), 'x', f(r.x)); }
  console.log('square open system h=0, J1=+1: psi vs Yang:');
  for (const T of [1.5, 2.0, 3]) { const r = measure({ lattice: 'square', L: 48, xA: 0.5, J1: 1, T, dyn: 'flip', init: 'ordered' }, 3000, 300); console.log('  T', T, 'psi', f(r.psi), 'yang', f(yang(T)), 'x', f(r.x)); }
  console.log('square open, J1=-1, T=1.5: x vs h');
  for (const hh of [-1, -0.2, 0.2, 1]) { const r = measure({ lattice: 'square', L: 32, xA: 0.5, J1: -1, T: 1.5, dyn: 'flip', h: hh }, 2000, 200); console.log('  h', hh, 'x', f(r.x)); }
}
