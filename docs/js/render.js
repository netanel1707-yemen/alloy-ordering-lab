/*
 * Lattice renderers.
 *   Render2D : Canvas 2D  – square (pixels) and triangular (discs) lattices
 *   Render3D : WebGL      – cubic lattices as shaded spheres, orbit camera, slicing
 *
 * Colour modes
 *   'species' : A / B atoms (amber / blue)
 *   'domain'  : minority atoms coloured by the sublattice they sit on -> ordered
 *               domains (and anti-phase boundaries) become visible; majority atoms faint
 *   'phase'   : every site coloured by its local phase: ordered regions by variant (each colour a
 *               different domain), the disordered solid solution pale (3D: small, or hidden)
 *   'spin'    : ↑ / ↓ arrows (2D only, small lattices)        – "the same model is a magnet"
 *   'gas'     : molecule / empty site                          – "the same model is a lattice gas"
 */
const PALETTE = {
  A: [181, 101, 58], B: [125, 142, 156],          // classic: copper / zinc (forge swaps in copper / gold)
  dom: [[232, 93, 117], [64, 184, 150], [242, 184, 75], [124, 108, 242]],
  faint: [150, 160, 180],
  vars: [[232, 93, 117], [64, 184, 150], [242, 184, 75], [124, 108, 242], [60, 140, 220], [150, 160, 60]],   // ordered variants
  sol: [200, 205, 214],                          // disordered solid solution
};

function siteColor(mode, sp, sub, minoritySign, ph) {
  if (mode === 'phase') return ph ? PALETTE.vars[(ph - 1) % PALETTE.vars.length] : PALETTE.sol;
  if (mode === 'domain') return sp === minoritySign ? PALETTE.dom[sub % 4] : PALETTE.faint;
  if (mode === 'gas') return sp > 0 ? [40, 48, 70] : null;
  return sp > 0 ? PALETTE.A : PALETTE.B;
}

class Render2D {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.mode = 'species'; }
  setLattice(info) { this.info = info; this.L = info.L; this.rows = []; this.lastSpins = null; }
  // 1D chain: a space-time picture. Each new state of the chain is one row; time runs downwards.
  drawChain(spins, phase) {
    if (spins !== this.lastSpins) { this.rows.push({ s: spins, ph: phase }); this.lastSpins = spins; if (this.rows.length > 240) this.rows.shift(); }
    const cv = this.cv, g = this.g, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const L = this.L, R = 240, top = 22, cw = W / L, rh = (H - top) / R, minority = this.info.xA <= 0.5 ? 1 : -1;
    const mode = this.mode === 'spin' || this.mode === 'gas' ? 'species' : this.mode;
    this.rows.forEach((row, r) => {
      const y = top + r * rh;
      for (let i = 0; i < L; i++) { const c = siteColor(mode, row.s[i], i % 2, minority, row.ph && row.ph[i]); if (!c) continue;
        g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(i * cw, y, Math.ceil(cw), Math.ceil(rh)); }
    });
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() || '#666';
    g.font = '12px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('השרשרת (כל האטומים בשורה) · הזמן יורד למטה ↓', W / 2, 15);
  }
  draw(spins, phase) {
    if (!this.info || !spins) return;
    if (this.info.dim === 1) return this.drawChain(spins, phase);
    if (this.mode === 'phase' && !phase) return;
    const cv = this.cv, g = this.g, dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const { L, pos, sub, lattice, xA } = this.info, tri = lattice === 'triangular';
    const minority = xA <= 0.5 ? 1 : -1, mode = this.mode;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--canvas-bg').trim();
    if (mode === 'gas') { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, W, H); }
    if (!tri) {
      const cell = Math.min(W, H) / L, ox = (W - cell * L) / 2, oy = (H - cell * L) / 2, gap = cell > 6 ? 1 : 0;
      for (let n = 0; n < spins.length; n++) {
        const i = pos[3 * n], j = pos[3 * n + 1], x = ox + j * cell, y = oy + (L - 1 - i) * cell;
        if (mode === 'spin') {
          g.fillStyle = spins[n] > 0 ? 'rgba(232,163,61,.18)' : 'rgba(76,126,243,.18)'; g.fillRect(x, y, cell - gap, cell - gap);
          g.strokeStyle = spins[n] > 0 ? '#c97f12' : '#2f5fd0'; g.lineWidth = Math.max(1, cell / 10);
          const cx = x + cell / 2, h = cell * 0.32, d = spins[n] > 0 ? -1 : 1;
          g.beginPath(); g.moveTo(cx, y + cell / 2 - d * h); g.lineTo(cx, y + cell / 2 + d * h);
          g.moveTo(cx - h * 0.6, y + cell / 2 + d * h * 0.3); g.lineTo(cx, y + cell / 2 + d * h); g.lineTo(cx + h * 0.6, y + cell / 2 + d * h * 0.3); g.stroke();
          continue;
        }
        const c = siteColor(mode, spins[n], sub[n], minority, phase && phase[n]);
        if (!c) continue;
        g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        if (mode === 'gas') { g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * 0.38, 0, 7); g.fill(); }
        else if (PALETTE.pixel && cell >= 7) {            // forge: each atom a little bevelled pixel tile
          const s = cell - 1, b = Math.max(1, Math.round(cell / 7));
          g.fillRect(x, y, s, s);
          g.fillStyle = 'rgba(255,240,210,.35)'; g.fillRect(x, y, s, b); g.fillRect(x, y, b, s);
          g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + s - b, s, b); g.fillRect(x + s - b, y, b, s);
        }
        else g.fillRect(x, y, cell - gap, cell - gap);
      }
    } else {
      const w = L + L / 2, h = L * Math.sqrt(3) / 2, sc = Math.min(W / (w + 0.5), H / (h + 0.5));
      const ox = (W - w * sc) / 2 + sc / 2, oy = (H - h * sc) / 2 + sc / 2, r = sc * 0.47;
      for (let n = 0; n < spins.length; n++) {
        const c = siteColor(mode === 'spin' ? 'species' : mode, spins[n], sub[n], minority, phase && phase[n]);
        if (!c) continue;
        g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        g.beginPath(); g.arc(ox + pos[3 * n] * sc, oy + (h - pos[3 * n + 1]) * sc, r, 0, 7); g.fill();
      }
    }
  }
}

class Render3D {
  constructor(canvas) {
    this.cv = canvas; this.mode = 'species'; this.yaw = 0.7; this.pitch = 0.45; this.zoom = 1;
    this.slice = 1; this.hide = 0; this.ok = false;     // hide: 0 all, 1 majority hidden, 2 solid solution hidden
    const gl = this.gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: false });
    if (!gl) return;
    const vs = `attribute vec3 p; attribute vec3 c; attribute float z; uniform mat4 M; uniform float S; varying vec3 vc;
      void main(){ vec4 q = M*vec4(p,1.0); gl_Position = q; gl_PointSize = S*z/q.w; vc = c; }`;
    const fs = `precision mediump float; varying vec3 vc;
      void main(){ vec2 d = gl_PointCoord*2.0-1.0; float r2 = dot(d,d); if(r2>1.0) discard;
        float z = sqrt(1.0-r2); vec3 n = vec3(d.x,-d.y,z); float l = max(dot(n, normalize(vec3(.4,.6,.7))),0.0);
        float sp = pow(max(dot(reflect(-normalize(vec3(.4,.6,.7)),n),vec3(0,0,1)),0.0),24.0);
        gl_FragColor = vec4(vc*(0.35+0.75*l)+0.35*sp,1.0); }`;
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = this.pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    this.bp = gl.createBuffer(); this.bc = gl.createBuffer(); this.bz = gl.createBuffer(); this.ok = true;
    let drag = null;
    canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!drag) return; this.yaw += (e.clientX - drag[0]) * 0.008; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + (e.clientY - drag[1]) * 0.008)); drag = [e.clientX, e.clientY]; this.draw(this.last); });
    canvas.addEventListener('pointerup', () => { drag = null; });
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'סריג תלת-ממדי. חצים: סיבוב, פלוס/מינוס: הגדלה');
    canvas.addEventListener('keydown', e => {
      const k = e.key, st = 0.12;
      if (k === 'ArrowLeft') this.yaw -= st; else if (k === 'ArrowRight') this.yaw += st;
      else if (k === 'ArrowUp') this.pitch = Math.max(-1.5, this.pitch - st); else if (k === 'ArrowDown') this.pitch = Math.min(1.5, this.pitch + st);
      else if (k === '+' || k === '=') this.zoom = Math.min(4, this.zoom * 1.1); else if (k === '-') this.zoom = Math.max(0.4, this.zoom / 1.1);
      else return;
      e.preventDefault(); this.draw(this.last);
    });
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoom = Math.max(0.4, Math.min(4, this.zoom * (e.deltaY > 0 ? 0.92 : 1.08))); this.draw(this.last); }, { passive: false });
  }
  setLattice(info) {
    this.info = info; const gl = this.gl; if (!this.ok) return;
    const N = info.N, p = new Float32Array(N * 3), L = info.L;
    for (let n = 0; n < N; n++) for (let k = 0; k < 3; k++) p[3 * n + k] = info.pos[3 * n + k] - (L - 0.5) / 2;
    this.P = p; gl.bindBuffer(gl.ARRAY_BUFFER, this.bp); gl.bufferData(gl.ARRAY_BUFFER, p, gl.STATIC_DRAW);
    this.C = new Float32Array(N * 3);
  }
  matrix(aspect) {
    const L = this.info.L, d = L * 2.1 / this.zoom, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const R = [cy, sy * sp, -sy * cp, 0, 0, cp, sp, 0, sy, -cy * sp, cy * cp, 0, 0, 0, -d, 1];
    const f = 1 / Math.tan(0.45), n = 0.1, fa = L * 10;
    const P = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0];
    const M = new Array(16).fill(0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) M[j * 4 + i] += P[k * 4 + i] * R[j * 4 + k];
    return M;
  }
  draw(spins, phase) {
    if (!this.ok || !this.info || !spins) return; this.last = spins; if (phase) this.lastPhase = phase; else phase = this.lastPhase;
    if (phase && phase.length !== spins.length) phase = null;
    const gl = this.gl, cv = this.cv, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    gl.viewport(0, 0, cv.width, cv.height);
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--canvas-bg-rgb').trim().split(',').map(Number);
    gl.clearColor(bg[0] / 255, bg[1] / 255, bg[2] / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    const { sub, xA, L } = this.info, minority = xA <= 0.5 ? 1 : -1, N = spins.length;
    const zmax = -(L - 0.5) / 2 + this.slice * L, pos = [], col = [], siz = [];
    const mode = this.mode === 'gas' || this.mode === 'spin' ? 'species' : this.mode, ph = mode === 'phase' ? phase : null;
    if (mode === 'phase' && !ph) return;
    for (let n = 0; n < N; n++) {
      if (this.P[3 * n + 2] > zmax) continue;
      if (this.hide === 1 && spins[n] !== minority) continue;
      if (this.hide === 2 && ph && !ph[n]) continue;                     // solid solution hidden: only the ordered grains stay
      const c = siteColor(mode, spins[n], sub[n], minority, ph && ph[n]);
      pos.push(this.P[3 * n], this.P[3 * n + 1], this.P[3 * n + 2]); col.push(c[0] / 255, c[1] / 255, c[2] / 255);
      siz.push(ph && !ph[n] ? 0.45 : 1);                                // solid solution: small pale dots, the ordered phase stands out
    }
    gl.useProgram(this.pr);
    const bind = (buf, data, name) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); const a = gl.getAttribLocation(this.pr, name); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 0, 0); };
    bind(this.bp, pos, 'p'); bind(this.bc, col, 'c');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bz); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(siz), gl.DYNAMIC_DRAW);
    { const a = gl.getAttribLocation(this.pr, 'z'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 1, gl.FLOAT, false, 0, 0); }
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pr, 'M'), false, this.matrix(W / H));
    const spacing = this.info.lattice === 'fcc' ? 0.707 : this.info.lattice === 'bcc' ? 0.866 : 1;
    gl.uniform1f(gl.getUniformLocation(this.pr, 'S'), cv.height * 0.62 * spacing * 1.15);
    gl.drawArrays(gl.POINTS, 0, pos.length / 3);
  }
}
