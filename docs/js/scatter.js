/*
 * What a diffraction experiment and a renormalisation-group "zoom out" would see in the lattice on screen.
 *
 *   Scatter.grid(info, spins)        -> the composition grid in one plane of reciprocal space (2D: the lattice;
 *                                       3D: the (h k 0) plane, or (h k 1/2) for the simple-cubic AB order)
 *   Scatter.sq(g)                    -> S(q) = |sum_j c_j e^{i q.r_j}|^2 / N on that grid  (c_j = s_j - <s>)
 *   Scatter.peak(S, g)               -> the strongest point Q (the superlattice or separation peak)
 *   Scatter.xi(S, g, Q)              -> second-moment correlation length from S(Q) and its nearest neighbours
 *   Scatter.blocks(info, spins, J1)  -> majority-rule 3x3 block spins, level by level (square lattice)
 *
 * Plain functions with no DOM, so the same file runs in Node for the checks in tools/.
 */
(function (root) {
  // the occupation grid: 2D uses the lattice cells (i, j); 3D projects the sites on a 2L x 2L half-cell grid
  function grid(info, spins) {
    const { N, pos, dim, lattice } = info, L = info.L;
    let mean = 0; for (let n = 0; n < N; n++) mean += spins[n]; mean /= N;
    if (dim === 2) {
      const M = L, G = new Float64Array(M * M), tri = lattice === 'triangular';
      for (let n = 0; n < N; n++) {          // cells: i = n / L, j = n % L (engine.build2D)
        G[n] = spins[n] - mean; }
      return { M, G, N, dim, lattice, L,
        // reciprocal basis in units of 2pi/a: q = u b1 + v b2, with a1 = (1,0), a2 = (1/2, sqrt3/2) for the triangular lattice
        b1: tri ? [1, -1 / Math.sqrt(3)] : [1, 0], b2: tri ? [0, 2 / Math.sqrt(3)] : [0, 1], step: 1 / L, plane: '' };
    }
    const M = 2 * L, G = new Float64Array(M * M), sc = lattice === 'sc' || lattice === 'layered';
    for (let n = 0; n < N; n++) {
      const px = Math.round(2 * pos[3 * n]), py = Math.round(2 * pos[3 * n + 1]), pz = Math.round(pos[3 * n + 2]);
      // simple cubic AB (rock-salt) order has its peak at (1/2 1/2 1/2): take the plane l = 1/2, i.e. the phase (-1)^z
      G[px * M + py] += (spins[n] - mean) * (sc && (pz & 1) ? -1 : 1);
    }
    return { M, G, N, dim, lattice, L, b1: [1, 0], b2: [0, 1], step: 1 / L, plane: sc ? '(h k ½)' : '(h k 0)', units: 'cube' };
  }

  // separable DFT, |F|^2 / N. M <= 128 here, so O(M^3) is a few million operations
  const tables = {};
  function trig(M) {
    if (tables[M]) return tables[M];
    const c = new Float64Array(M * M), s = new Float64Array(M * M);
    for (let k = 0; k < M; k++) for (let x = 0; x < M; x++) { const a = 2 * Math.PI * ((k * x) % M) / M; c[k * M + x] = Math.cos(a); s[k * M + x] = Math.sin(a); }
    return (tables[M] = { c, s });
  }
  function sq(g) {
    const { M, G, N } = g, { c, s } = trig(M);
    const Rr = new Float64Array(M * M), Ri = new Float64Array(M * M);       // DFT along the second index
    for (let x = 0; x < M; x++) for (let ky = 0; ky < M; ky++) {
      let re = 0, im = 0; const row = x * M, t = ky * M;
      for (let y = 0; y < M; y++) { const v = G[row + y]; if (v) { re += v * c[t + y]; im -= v * s[t + y]; } }
      Rr[x * M + ky] = re; Ri[x * M + ky] = im;
    }
    const S = new Float64Array(M * M);
    for (let kx = 0; kx < M; kx++) for (let ky = 0; ky < M; ky++) {
      let re = 0, im = 0; const t = kx * M;
      for (let x = 0; x < M; x++) { const a = Rr[x * M + ky], b = Ri[x * M + ky], cc = c[t + x], ss = s[t + x]; re += a * cc + b * ss; im += b * cc - a * ss; }
      S[kx * M + ky] = (re * re + im * im) / N;
    }
    return S;
  }

  // where the peak can be: ordering (J1 > 0) -> the superlattice points of the perfect ordered pattern (from the
  // sublattices); separation (J1 < 0) -> the smallest non-zero q. Picking the strongest of these, not the strongest
  // point overall, keeps the noise of the diffuse background from moving Q at high T
  function candidates(info, J1) {
    const g0 = grid(info, new Int8Array(info.N)), M = g0.M, out = [];
    if (J1 < 0) return [[1, 0], [M - 1, 0], [0, 1], [0, M - 1]];
    const hit = new Uint8Array(M * M);
    for (let k = 0; k < info.nsub; k++) {
      const ind = new Int8Array(info.N); for (let n = 0; n < info.N; n++) ind[n] = info.sub[n] === k ? 1 : -1;
      const S = sq(grid(info, ind)); for (let i = 0; i < M * M; i++) if (i && S[i] > 1e-6 * info.N) hit[i] = 1;
    }
    for (let i = 0; i < M * M; i++) if (hit[i]) out.push([Math.floor(i / M), i % M]);
    return out;
  }
  function peak(S, g, cand) {
    const M = g.M; let best = -1, Q = [0, 0];
    const list = cand || [...Array(M * M).keys()].slice(1).map(i => [Math.floor(i / M), i % M]);
    for (const [a, b] of list) { const v = S[a * M + b]; if (v > best) { best = v; Q = [a, b]; } }
    return Q;
  }
  // |delta q| of one grid step, in units of 1/a (a = lattice spacing in 2D, cube edge in 3D)
  function dq(g) { return 2 * Math.PI * Math.hypot(g.b1[0], g.b1[1]) * g.step; }
  // Ornstein-Zernike: S(Q + d) = S(Q) / (1 + xi^2 d^2). Fit 1/S = (1 + xi^2 x) / S(Q) by least squares on all grid
  // points within r steps of Q, with x = sum 4 sin^2(d_i / 2) (the lattice form of d^2). Many points -> far less
  // noise than the two-point (second-moment) formula. Returns { xi, s0 } (xi in lattice spacings / cube edges)
  // the fit window follows the peak width (about 1/(dq xi) grid steps): narrow near Tc, wide far above it
  function xi(S, g, Q) {
    const d = dq(g), rmax = Math.max(3, Math.floor(g.M / 4)), f = r => fitOZ(S, g, Q, r);
    const first = f(3), w = first.xi > 0 ? 1 / (d * first.xi) : rmax;
    const r = Math.max(3, Math.min(rmax, Math.round(w)));
    const out = r === 3 ? first : f(r), M = g.M, at = (a, b) => S[(((a % M) + M) % M) * M + (((b % M) + M) % M)];
    // a peak much higher than its nearest neighbours is as sharp as the lattice can show: long-range order
    // (OZ with xi = L/4 gives a ratio of 1 + (pi/2)^2 = 3.5)
    out.ratio = at(Q[0], Q[1]) / Math.max(1e-9, (at(Q[0] + 1, Q[1]) + at(Q[0] - 1, Q[1]) + at(Q[0], Q[1] + 1) + at(Q[0], Q[1] - 1)) / 4);
    return out;
  }
  function fitOZ(S, g, Q, r) {
    const M = g.M, d = dq(g), tri = g.lattice === 'triangular';
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (a * a + b * b > r * r) continue;
      const v = S[(((Q[0] + a) % M + M) % M) * M + (((Q[1] + b) % M + M) % M)]; if (!(v > 0)) continue;
      const x = tri ? d * d * (a * a + b * b + a * b) : 4 * Math.sin(a * d / 2) ** 2 + 4 * Math.sin(b * d / 2) ** 2, y = 1 / v;
      n++; sx += x; sy += y; sxx += x * x; sxy += x * y;
    }
    const B = (n * sxy - sx * sy) / (n * sxx - sx * sx), A = (sy - B * sx) / n;
    if (!(A > 0) || !(B > 0)) return { xi: 0, s0: S[Q[0] * M + Q[1]] };
    return { xi: Math.sqrt(B / A), s0: 1 / A };
  }
  // q (units 2pi/a) of grid point (ka, kb), with ka, kb taken in (-M/2, M/2]
  function qOf(g, ka, kb) {
    const M = g.M, wrap = k => (k > M / 2 ? k - M : k), f = g.dim === 3 ? 2 / M : 1 / M;
    const u = wrap(ka) * f, v = wrap(kb) * f;
    return [u * g.b1[0] + v * g.b2[0], u * g.b1[1] + v * g.b2[1]];
  }

  // Kadanoff blocks: majority of each 3x3 block (9 is odd, so never a tie). Ordering (J1 > 0) is first mapped to a
  // ferromagnet with the checkerboard sign, so "ordered" = all blocks the same; separation (J1 < 0) uses s itself
  function blocks(info, spins, J1, levels = 3) {
    const L = info.L, out = [];
    let n = L, cur = new Int8Array(L * L);
    for (let i = 0; i < L; i++) for (let j = 0; j < L; j++) cur[i * L + j] = spins[i * L + j] * (J1 >= 0 && (i + j) & 1 ? -1 : 1);
    out.push({ n, s: cur });
    for (let k = 0; k < levels; k++) {
      const m = Math.floor(n / 3); if (m < 1) break;
      const nx = new Int8Array(m * m);
      for (let I = 0; I < m; I++) for (let J = 0; J < m; J++) {
        let t = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) t += cur[(3 * I + a) * n + 3 * J + b];
        nx[I * m + J] = t > 0 ? 1 : -1;
      }
      n = m; cur = nx; out.push({ n, s: cur });
    }
    out.forEach(o => { let t = 0; for (let i = 0; i < o.s.length; i++) t += o.s[i]; o.m = Math.abs(t) / o.s.length; });
    return out;
  }

  const api = { grid, sq, peak, candidates, xi, dq, qOf, blocks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Scatter = api;
})(typeof window !== 'undefined' ? window : globalThis);
