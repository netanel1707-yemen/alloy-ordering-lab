/*
 * Theory curves for the same Ising alloy model.
 *
 * Bragg–Williams (mean field): every site feels only the AVERAGE composition of each sublattice.
 *   Sublattice k has A-concentration c_k, spin m_k = 2c_k − 1.
 *   Energy / site  e = J z / (n(n−1)) Σ_{k<l} m_k m_l          (nearest neighbours always sit on other sublattices)
 *   Entropy / site s = (1/n) Σ_k s2(c_k),  s2(c) = −c ln c − (1−c) ln(1−c)
 *   Ansatz: one sublattice has c = a (the A-rich one), the others share the rest equally.
 *   F(a) = e − T s is minimised numerically on a fine grid  ->  order parameter ψ(T), energy e(T).
 *
 * Exact results used as references:
 *   Onsager/Yang (2D square, x = 1/2) – spontaneous order ψ(T) = (1 − sinh^−4(2J/T))^{1/8}
 */
const Theory = (() => {
  const s2 = c => (c <= 0 || c >= 1) ? 0 : -c * Math.log(c) - (1 - c) * Math.log(1 - c);

  function bwState(T, n, z, x, J = 1, grid = 4000) {
    const aMax = Math.min(1, n * x);
    let best = null;
    for (let g = 0; g <= grid; g++) {
      const a = x + (aMax - x) * g / grid, b = (n * x - a) / (n - 1);
      const c = [a, ...Array(n - 1).fill(b)], m = c.map(v => 2 * v - 1);
      let pair = 0; for (let k = 0; k < n; k++) for (let l = k + 1; l < n; l++) pair += m[k] * m[l];
      const e = J * z / (n * (n - 1)) * pair;
      const s = c.reduce((acc, v) => acc + s2(v), 0) / n;
      const f = e - T * s;
      if (!best || f < best.f - 1e-12) best = { f, e, c };
    }
    // order parameter, normalised to 1 in the perfectly ordered state
    const perfect = []; let left = x * n;
    for (let k = 0; k < n; k++) { perfect.push(Math.min(1, left)); left -= perfect[k]; }
    const norm = perfect.reduce((a, v) => a + (v - x) ** 2, 0);
    const psi = Math.sqrt(best.c.reduce((a, v) => a + (v - x) ** 2, 0) / norm);
    return { psi, e: best.e, f: best.f };
  }

  function bwCurve(Ts, n, z, x, J = 1) { return Ts.map(T => bwState(T, n, z, x, J)); }

  function yang(T) { const sh = Math.sinh(2 / T); const v = 1 - sh ** -4; return v > 0 ? v ** 0.125 : 0; }

  // Landau free energy  F(η) = a (T − Tc) η² + b η³ + c η⁴   (dimensionless demo units)
  function landau(eta, T, b, Tc = 1, a = 1, c = 1) { return a * (T - Tc) * eta * eta - b * eta ** 3 + c * eta ** 4; }
  function landauMin(T, b, Tc = 1) {
    let best = { eta: 0, F: 0 };
    for (let i = 0; i <= 2000; i++) { const eta = i / 2000 * 1.5, F = landau(eta, T, b, Tc); if (F < best.F - 1e-12) best = { eta, F }; }
    return best;
  }

  const LATTICES = {
    square:     { name: 'ריבועי (2D)',          z: 4,  n: 2, dim: 2, structure: 'B2-דו-ממדי (שחמט)', TcExact: 2 / Math.log(1 + Math.SQRT2) },
    triangular: { name: 'משולשי (2D)',          z: 6,  n: 3, dim: 2, structure: '√3×√3 (כיסוי 1/3)' },
    sc:         { name: 'קובי פשוט (3D)',        z: 6,  n: 2, dim: 3, structure: 'NaCl-type', TcExact: 4.511528 },
    bcc:        { name: 'bcc (3D) – פליז β',     z: 8,  n: 2, dim: 3, structure: 'B2 (CsCl)', TcExact: 6.3544 },
    fcc:        { name: 'fcc (3D) – Cu₃Au',      z: 12, n: 4, dim: 3, structure: 'L1₂ / L1₀' },
    chain:      { name: 'שרשרת (1D)',            z: 2,  n: 2, dim: 1, structure: 'ABAB…' },
    layered:    { name: 'שכבות (3D)',            z: 4,  n: 2, dim: 3, structure: 'שחמט בכל שכבה' },
  };

  return { bwState, bwCurve, yang, landau, landauMin, LATTICES };
})();
