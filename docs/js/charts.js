/*
 * Minimal, dependency-free canvas charts: lines, points, error bands, bars, vertical markers,
 * hover read-out. Colours come from CSS variables so light/dark themes just work.
 *
 *   const c = new Chart(canvas, { x: 'T / J', y: 'ψ', xlog: false });
 *   c.set([{ name, x: [], y: [], err: [], color, dash, points, band }], { vlines: [{x, label}] });
 */
class Chart {
  constructor(canvas, opt = {}) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.opt = opt;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `גרף: ${opt.title || ''} (${opt.y || ''} מול ${opt.x || ''})`);
    this.series = []; this.extra = {}; this.hover = null;
    new ResizeObserver(() => this.draw()).observe(canvas);
    canvas.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); this.hover = [e.clientX - r.left, e.clientY - r.top]; this.draw(); });
    canvas.addEventListener('mouseleave', () => { this.hover = null; this.draw(); });
  }
  set(series, extra = {}) { this.series = series; this.extra = extra; this.draw(); }
  css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }

  range() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const s of this.series) for (let i = 0; i < s.x.length; i++) {
      const x = s.x[i], y = s.y[i], e = s.err ? s.err[i] : 0;
      if (!isFinite(x) || !isFinite(y)) continue;
      if (this.opt.xlog && x <= 0) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y - e); y1 = Math.max(y1, y + e);
    }
    if (this.opt.xr) [x0, x1] = this.opt.xr;
    if (this.opt.yr) [y0, y1] = this.opt.yr;
    if (this.extra.xr) [x0, x1] = this.extra.xr;
    if (this.extra.yr) [y0, y1] = this.extra.yr;
    if (!isFinite(x0)) { x0 = 0; x1 = 1; y0 = 0; y1 = 1; }
    if (x0 === x1) { x0 -= 1; x1 += 1; }
    if (y0 === y1) { y0 -= 1; y1 += 1; }
    if (!this.opt.yr && !this.extra.yr) { const p = (y1 - y0) * 0.06; y0 -= p; y1 += p; }
    return [x0, x1, y0, y1];
  }

  ticks(a, b, n = 5) {
    // largest "nice" step that still gives at least 3 ticks (and not many more than n)
    const span = b - a, mag = 10 ** Math.floor(Math.log10(span / n));
    const count = s => Math.floor(b / s + 1e-9) - Math.ceil(a / s - 1e-9) + 1;
    const cands = [10, 5, 2.5, 2, 1, 0.5, 0.25, 0.2, 0.1].map(m => m * mag);
    const step = cands.find(s => count(s) >= Math.min(3, n) && count(s) <= n + 1) || cands[cands.length - 1];
    const out = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }

  draw() {
    const cv = this.cv, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const g = this.ctx; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const ink = this.css('--ink'), muted = this.css('--muted'), grid = this.css('--grid');
    const font = '12px ' + this.css('--font');
    const m = { l: 52, r: 14, t: this.opt.title ? 26 : 10, b: 38 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    let [x0, x1, y0, y1] = this.range();
    const lx = v => this.opt.xlog ? Math.log10(v) : v;
    const X = v => m.l + (lx(v) - lx(x0)) / (lx(x1) - lx(x0)) * pw;
    const Y = v => m.t + ph - (v - y0) / (y1 - y0) * ph;
    this.geom = { m, pw, ph, x0, x1, y0, y1 };            // for xAt(): pixel -> data x
    g.font = font; g.direction = 'ltr';

    // grid + ticks
    g.strokeStyle = grid; g.fillStyle = muted; g.lineWidth = 1; g.textAlign = 'center';
    const xt = this.opt.xlog ? [...Array(12).keys()].map(k => 10 ** (Math.floor(Math.log10(x0)) + k)).filter(v => v >= x0 && v <= x1) : this.ticks(x0, x1, Math.max(3, Math.floor(pw / 80)));
    for (const v of xt) { const x = X(v); g.beginPath(); g.moveTo(x, m.t); g.lineTo(x, m.t + ph); g.stroke(); g.fillText(this.fmt(v), x, m.t + ph + 15); }
    g.textAlign = 'right';
    for (const v of this.ticks(y0, y1, Math.max(3, Math.floor(ph / 45)))) { const y = Y(v); g.beginPath(); g.moveTo(m.l, y); g.lineTo(m.l + pw, y); g.stroke(); g.fillText(this.fmt(v), m.l - 6, y + 4); }
    g.fillStyle = ink; g.textAlign = 'center';
    if (this.opt.x) g.fillText(this.opt.x, m.l + pw / 2, H - 6);
    if (this.opt.y) { g.save(); g.translate(13, m.t + ph / 2); g.rotate(-Math.PI / 2); g.fillText(this.opt.y, 0, 0); g.restore(); }
    if (this.opt.title) { g.font = '600 13px ' + this.css('--font'); g.direction = 'rtl'; g.fillText(this.opt.title, m.l + pw / 2, 16); g.direction = 'ltr'; g.font = font; }

    g.save(); g.beginPath(); g.rect(m.l, m.t, pw, ph); g.clip();
    // shaded regions (e.g. ordered / disordered phase) with a label at the top
    for (const r of this.extra.regions || []) {
      const xa = X(Math.max(r.x0, x0)), xb = X(Math.min(r.x1, x1));
      g.fillStyle = r.color; g.globalAlpha = r.alpha || 0.10; g.fillRect(xa, m.t, xb - xa, ph); g.globalAlpha = 1;
      if (r.label) {   // label in the middle of the band; fall back to a short label, or none, if it does not fit
        g.font = '600 12.5px ' + this.css('--font'); g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = r.ink || muted;
        const w = xb - xa - 10, txt = [r.label, r.short].find(t => t && g.measureText(t).width <= w);
        if (txt) { g.globalAlpha = 0.75; g.fillText(txt, (xa + xb) / 2, m.t + ph * (r.y ?? 0.5)); g.globalAlpha = 1; }
        g.direction = 'ltr'; g.font = font; }
    }
    // vertical markers
    for (const v of this.extra.vlines || []) {
      g.strokeStyle = v.color || muted; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(v.x), m.t); g.lineTo(X(v.x), m.t + ph); g.stroke(); g.setLineDash([]);
      if (v.label) {
        g.fillStyle = v.color || muted; const right = X(v.x) > m.l + pw - 70;
        g.textAlign = right ? 'right' : 'left'; g.fillText(v.label, X(v.x) + (right ? -4 : 4), m.t + 14 + 14 * (this.extra.vlines.indexOf(v) % 2));
      }
    }
    for (const s of this.series) {
      const col = s.color || ink;
      if (s.bars) {
        g.fillStyle = col; g.globalAlpha = 0.75;
        const w = s.x.length > 1 ? Math.abs(X(s.x[1]) - X(s.x[0])) * 0.9 : 6;
        s.x.forEach((x, i) => g.fillRect(X(x) - w / 2, Y(s.y[i]), w, Y(y0) - Y(s.y[i])));
        g.globalAlpha = 1; continue;
      }
      if (s.y2) {               // shaded area between two curves (e.g. a hysteresis loop)
        g.fillStyle = col; g.globalAlpha = s.alpha || 0.16; g.beginPath();
        s.x.forEach((x, i) => g.lineTo(X(x), Y(s.y[i])));
        for (let i = s.x.length - 1; i >= 0; i--) g.lineTo(X(s.x[i]), Y(s.y2[i]));
        g.fill(); g.globalAlpha = 1; continue;
      }
      if (s.err && s.band !== false) {
        g.fillStyle = col; g.globalAlpha = 0.18; g.beginPath();
        s.x.forEach((x, i) => g.lineTo(X(x), Y(s.y[i] + s.err[i])));
        for (let i = s.x.length - 1; i >= 0; i--) g.lineTo(X(s.x[i]), Y(s.y[i] - s.err[i]));
        g.fill(); g.globalAlpha = 1;
      }
      if (s.line !== false) {
        g.strokeStyle = col; g.lineWidth = s.width || 2; g.setLineDash(s.dash || []); g.beginPath();
        let pen = false;
        s.x.forEach((x, i) => { const ok = isFinite(s.y[i]) && (!this.opt.xlog || x > 0); if (!ok) { pen = false; return; } pen ? g.lineTo(X(x), Y(s.y[i])) : g.moveTo(X(x), Y(s.y[i])); pen = true; });
        g.stroke(); g.setLineDash([]);
      }
      if (s.points) {
        g.fillStyle = s.hollow ? this.css('--card') : col; g.strokeStyle = col; g.lineWidth = 1.5;
        s.x.forEach((x, i) => { if (!isFinite(s.y[i])) return; g.beginPath(); g.arc(X(x), Y(s.y[i]), s.r || 3.2, 0, 7); g.fill(); g.stroke(); });
      }
    }
    for (const a of this.extra.notes || []) {
      g.fillStyle = a.color || ink; g.font = '600 12px ' + this.css('--font'); g.direction = 'rtl'; g.textAlign = a.align || 'center';
      g.fillText(a.text, X(a.x), Y(a.y)); g.direction = 'ltr'; g.font = font;
    }
    g.restore();

    // legend (RTL: marker on the right, text right-aligned to its left)
    const named = this.series.filter(s => s.name);
    if (named.length && (this.extra.legend || this.opt.legend) !== 'none') {
      g.font = font; g.direction = 'rtl'; g.textAlign = 'right';
      const lw = Math.max(...named.map(s => g.measureText(s.name).width)) + 40;
      const pos = this.extra.legend || this.opt.legend || 'tr';
      const x1 = pos[1] === 'l' ? m.l + lw + 4 : m.l + pw - 4;
      let y = pos[0] === 'b' ? m.t + ph - named.length * 17 - 4 : m.t + 8;
      g.fillStyle = this.css('--card'); g.globalAlpha = 0.88; g.fillRect(x1 - lw, y - 6, lw, named.length * 17 + 6); g.globalAlpha = 1;
      for (const s of named) {
        g.strokeStyle = g.fillStyle = s.color || ink; g.lineWidth = 2; g.setLineDash(s.dash || []);
        g.beginPath(); g.moveTo(x1 - 24, y + 5); g.lineTo(x1 - 6, y + 5); g.stroke(); g.setLineDash([]);
        if (s.points) { g.beginPath(); g.arc(x1 - 15, y + 5, 3, 0, 7); g.fill(); }
        g.fillStyle = ink; g.fillText(s.name, x1 - 30, y + 9); y += 17;
      }
      g.direction = 'ltr';
    }
    // hover read-out
    if (this.hover && this.series.length) {
      const [hx, hy] = this.hover; if (hx < m.l || hx > m.l + pw) return;
      let best = null;
      for (const s of this.series) s.x.forEach((x, i) => { const d = Math.hypot(X(x) - hx, Y(s.y[i]) - hy); if (isFinite(d) && (!best || d < best.d)) best = { d, x, y: s.y[i], s }; });
      if (best && best.d < 40) {
        const txt = `${this.opt.x || 'x'} = ${this.fmt(best.x)},  ${this.opt.y || 'y'} = ${this.fmt(best.y)}`;
        g.font = font; const w = g.measureText(txt).width + 12;
        let bx = Math.min(X(best.x) + 10, W - w - 4), by = Math.max(Y(best.y) - 28, 4);
        g.fillStyle = this.css('--ink'); g.globalAlpha = 0.9; g.fillRect(bx, by, w, 20); g.globalAlpha = 1;
        g.fillStyle = this.css('--card'); g.direction = 'ltr'; g.textAlign = 'left'; g.fillText(txt, bx + 6, by + 14);
        g.beginPath(); g.fillStyle = best.s.color || ink; g.arc(X(best.x), Y(best.y), 5, 0, 7); g.fill();
      }
    }
  }
  yAt(py) { const G = this.geom; if (!G) return null; const f = 1 - (py - G.m.t) / G.ph; return f < 0 || f > 1 ? null : G.y0 + f * (G.y1 - G.y0); }
  xAt(px) { const G = this.geom; if (!G || this.opt.xlog) return null; const f = (px - G.m.l) / G.pw; return f < 0 || f > 1 ? null : G.x0 + f * (G.x1 - G.x0); }
  fmt(v) { const a = Math.abs(v); if (a === 0) return '0'; if (a >= 1e4 || a < 1e-3) return v.toExponential(1); return (+v.toPrecision(4)).toString(); }
}
