// 钓鱼页的两块画布：抛竿的海面、鱼缸里的水。细线画法，颜色从页面的 CSS 变量里取（跟着白天/夜里走）。
import { rng } from "./fishArt";

const lerp = (a, b, k) => a + (b - a) * k;

function sizeCanvas(cv) {
  const w = cv.clientWidth, h = cv.clientHeight, d = window.devicePixelRatio || 1;
  if (!w || !h) return null;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const px = cv.getContext("2d");
  px.setTransform(d, 0, 0, d, 0, 0);
  px.clearRect(0, 0, w, h);
  return { px, w, h };
}

/* 水下鱼影：头朝 dir，尾巴会摆 */
function shade(px, color, x, y, z, dir, al, T) {
  px.save(); px.translate(x, y); px.scale(dir * z, z); px.globalAlpha = al; px.fillStyle = color;
  const wag = Math.sin(T * 5 + y) * 3;
  px.beginPath(); px.moveTo(18, 0); px.bezierCurveTo(10, -8, -6, -6, -14, -1); px.quadraticCurveTo(-20, -3 + wag, -27, -8 + wag);
  px.quadraticCurveTo(-22, wag, -27, 8 + wag); px.quadraticCurveTo(-20, 3 + wag, -14, 1); px.bezierCurveTo(-6, 6, 10, 8, 18, 0); px.fill(); px.restore();
}

const SWELL = (() => {
  const r = rng(911);
  return Array.from({ length: 46 }, (_, i) => ({ k: (i + r()) / 46, x: r(), len: 0.55 + r() * 0.9, th: 0.5 + r(), ph: r() * 6.28, dark: i % 3 === 0 }));
})();
const GLINT = (() => {
  const r = rng(377), bell = () => (r() + r() + r() - 1.5) * 1.6;   // 中间密、两边稀
  return Array.from({ length: 360 }, () => ({ k: r(), side: bell(), len: 0.35 + r(), v: 0.8 + r() * 2.2, ph: r() * 6.28 }));
})();

/* 一条两头尖的光带；wave>0 时边缘跟着起伏 */
function band(px, x, y, half, th, wave, ph) {
  const n = wave ? 14 : 6;
  px.beginPath();
  for (const up of [1, -1]) {
    for (let i = 0; i <= n; i++) {
      const u = (up > 0 ? i : n - i) / n, bend = wave ? Math.sin(u * 9 + ph) * wave : 0;
      px.lineTo(x - half + u * half * 2, y + bend - up * th * 0.5 * Math.sin(u * Math.PI));
    }
  }
  px.fill();
}

// s = { state: idle|fly|wait|bite, since, biteAt, waitLen }；返回需要切到的下一个状态（没有就是 null）
export function drawPond(cv, root, s, now, still) {
  const c = sizeCanvas(cv);
  if (!c) return null;
  const { px, w, h } = c;
  const cs = getComputedStyle(root);
  const V = (v) => cs.getPropertyValue(v).trim();
  const ink = cs.color, rose = V("--nl-rose"), foam = V("--foam"), s1 = V("--sea1"), s2 = V("--sea2"), deep = V("--deep");
  const T = still ? 0 : now / 1000, el = (now - s.since) / 1000, sea = h * 0.36, H = h - sea;
  const line = (a, lw, col) => { px.globalAlpha = a; px.lineWidth = lw || 0.7; px.strokeStyle = col || ink; };
  const curve = (...p) => { px.beginPath(); px.moveTo(p[0], p[1]); if (p.length === 6) px.quadraticCurveTo(p[2], p[3], p[4], p[5]); else px.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]); px.stroke(); };
  const oval = (x, y, rx, ry, a0 = 0, a1 = 7) => { px.beginPath(); px.ellipse(x, y, rx, ry, 0, a0, a1); };
  let next = null;

  /* 天：月亮、远岛、两只海鸟 */
  const mx = w * 0.78, my = sea - h * 0.17;
  px.globalAlpha = 1; px.fillStyle = V("--moon"); oval(mx, my, 17, 17); px.fill(); line(0.35); px.stroke();
  px.globalAlpha = 0.6; px.fillStyle = s1; px.beginPath(); px.moveTo(0, sea);
  px.bezierCurveTo(w * 0.05, sea - 18, w * 0.13, sea - 30, w * 0.2, sea - 19); px.bezierCurveTo(w * 0.27, sea - 10, w * 0.32, sea - 16, w * 0.46, sea); px.fill();
  for (const [gx, gy, z] of [[0.46, 0.14, 1], [0.55, 0.18, 0.65]]) {
    const x = w * gx + Math.sin(T * 0.4 + z * 5) * 6, y = h * gy + Math.sin(T * 0.9 + z * 3) * 2;
    line(0.55, 0.8); curve(x - 9 * z, y, x - 4 * z, y - 5 * z, x, y); curve(x, y, x + 4 * z, y - 5 * z, x + 9 * z, y);
  }
  /* 海 */
  const g = px.createLinearGradient(0, sea, 0, h); g.addColorStop(0, s1); g.addColorStop(1, s2);
  px.globalAlpha = 1; px.fillStyle = g; px.fillRect(0, sea, w, H);
  line(0.3, 0.7); curve(0, sea, w * 0.5, sea - 1.5, w, sea);
  [[0, 0.52, 0.8, 14, 1], [0.45, 0.74, 1.1, 10, -1], [0.7, 0.9, 1.35, 17, 1]].forEach(([p, fy, z, v, dir]) => {
    const x = (((p * (w + 160) + T * v * dir) % (w + 160)) + w + 160) % (w + 160) - 80;
    shade(px, deep, x, sea + H * fy + Math.sin(T * 0.7 + p * 9) * 5, z, dir, 0.2, T);
  });
  /* 水光：长涌是两头尖、边缘微微起伏的宽带（远处细密、近处宽疏），亮点只聚在月亮正下方 */
  for (const b of SWELL) {
    const y = sea + 3 + H * Math.pow(b.k, 1.6), half = w * (0.12 + b.k * 0.42) * b.len;
    const x = b.x * w + Math.sin(T * 0.22 + b.ph) * (4 + b.k * 16), th = 0.5 + b.k * b.k * 7 * b.th;
    px.globalAlpha = (b.dark ? 0.09 : 0.13) * (0.75 + 0.25 * Math.sin(T * 0.7 + b.ph * 3));
    px.fillStyle = b.dark ? deep : foam;
    band(px, x, y, half, th, 0.6 + b.k * 2.6, T * 0.9 + b.ph);
  }
  /* 月光路：先铺一层很淡的柔光，再点碎亮片 */
  px.save(); px.translate(mx, sea); px.scale(w * 0.17, H * 0.85);
  const glow = px.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, V("--moon")); glow.addColorStop(1, "rgba(235, 242, 247, 0)");
  px.globalAlpha = 0.16; px.fillStyle = glow; px.fillRect(-1, 0, 2, 1); px.restore();
  px.fillStyle = V("--moon");
  for (const g of GLINT) {
    const on = Math.sin(T * g.v + g.ph);
    if (on <= 0) continue;
    const y = sea + 2 + (H - 6) * Math.pow(g.k, 1.5), spread = 5 + g.k * w * 0.13;
    const x = mx + g.side * spread + Math.sin(T * 0.6 + g.ph) * (0.5 + g.k * 2.5);
    px.globalAlpha = Math.min(1, on * 1.15) * (1 - g.k * 0.3) * Math.max(0.2, 1 - Math.abs(g.side) * 0.3);
    band(px, x, y, (1.6 + g.k * 13) * g.len, 0.8 + g.k * 1.5, 0, 0);
  }
  /* 竿、线、浮标 */
  const bite = s.state === "bite", tip = { x: w * 0.66 - (bite ? 7 : 0), y: h * 0.29 + (bite ? 16 + Math.sin(T * 11) * 3 : 0) }, spot = { x: w * 0.34, y: h * 0.62 };
  let fx = tip.x - 18, fy = tip.y + 66 + Math.sin(T * 1.4) * 3, sag = 8;
  if (s.state === "fly") {
    const k = Math.min(1, el / (still ? 0.1 : 0.8));
    fx = lerp(tip.x, spot.x, k); fy = lerp(tip.y, spot.y, k) - Math.sin(k * Math.PI) * 110; sag = -30 * (1 - k) + 20 * k;
    if (k >= 1) next = "wait";
  }
  if (s.state === "wait" || bite) {
    const k = bite ? 1 : Math.max(0, Math.min(1, 1 - (s.biteAt - now) / s.waitLen)), e = k * k * (3 - 2 * k);
    shade(px, deep, lerp(-40, spot.x - 22, e), spot.y + 34 - e * 16 + Math.sin(T * 2) * 2 * (1 - e), 1.15, 1, 0.2 + e * 0.28, T);
    fx = spot.x; fy = spot.y + (bite ? 5 + Math.abs(Math.sin(T * 11)) * 5 : Math.sin(T * 2) * 1.6); sag = bite ? 2 : 44;
    for (let i = 0; i < 3; i++) {
      const q = ((now / (bite ? 650 : 2200)) + i / 3) % 1;
      line((1 - q) * (bite ? 1 : 0.8), bite ? 1.3 : 0.8, foam); oval(spot.x, spot.y + 5, 8 + q * 46, 2.5 + q * 11); px.stroke();
    }
    const sp = (now - s.since) / 600;
    if (s.state === "wait" && sp < 1) {
      for (let i = 0; i < 7; i++) {
        px.globalAlpha = 1 - sp; px.fillStyle = foam; oval(spot.x + (i - 3) * 7 * sp * 1.6, spot.y - Math.sin(sp * Math.PI) * (10 + (i % 3) * 8), 1.6, 1.6); px.fill();
      }
    }
    if (s.state === "wait" && now > s.biteAt) next = "bite";
  }
  const A = { x: w + 8, y: h * 0.9 }, C = { x: w * 0.87, y: h * 0.4 };
  const at = (t) => ({ x: (1 - t) * (1 - t) * A.x + 2 * t * (1 - t) * C.x + t * t * tip.x, y: (1 - t) * (1 - t) * A.y + 2 * t * (1 - t) * C.y + t * t * tip.y });
  px.lineCap = "round";
  for (let i = 0; i < 30; i++) { const p = at(i / 30), q = at((i + 1) / 30); line(1, 4.6 - (i / 30) * 3.7); px.beginPath(); px.moveTo(p.x, p.y); px.lineTo(q.x, q.y); px.stroke(); }
  for (let i = 0; i < 9; i++) { const p = at(0.075 + i * 0.014); line(1, 1, foam); px.beginPath(); px.moveTo(p.x - 3.4, p.y - 1); px.lineTo(p.x + 3.2, p.y - 2.6); px.stroke(); }
  const R0 = at(0.26), rx = R0.x - 11, ry = R0.y + 5, turn = s.state === "fly" ? T * 16 : 0;
  line(0.9, 1); oval(rx, ry, 8.5, 8.5); px.stroke(); oval(rx, ry, 4.5, 4.5); px.stroke();
  curve(rx, ry, rx + 4, ry - 3, R0.x, R0.y);
  curve(rx, ry, rx + Math.cos(turn + 2) * 7, ry + Math.sin(turn + 2) * 7, rx + Math.cos(turn + 2.2) * 13, ry + Math.sin(turn + 2.2) * 13);
  for (const t of [0.47, 0.66, 0.83, 1]) { const p = at(t); line(0.9, 0.9); oval(p.x - 2.4, p.y + 1, t < 1 ? 2.6 : 1.8, t < 1 ? 2.6 : 1.8); px.stroke(); }
  line(0.75, 0.7); px.beginPath(); px.moveTo(R0.x, R0.y);
  for (const t of [0.47, 0.66, 0.83, 1]) { const p = at(t); px.lineTo(p.x - (t < 1 ? 4.6 : 0), p.y + (t < 1 ? 2 : 0)); }
  px.stroke();
  curve(tip.x, tip.y, (tip.x + fx) / 2 - 10, (tip.y + fy) / 2 + sag, fx, fy - 13);
  px.globalAlpha = 1; px.fillStyle = rose; oval(fx, fy - 4, 3.8, 6.6, Math.PI, Math.PI * 2); px.fill();
  px.fillStyle = V("--moon"); oval(fx, fy - 4, 3.8, 6.6, 0, Math.PI); px.fill();
  line(0.9, 0.8); oval(fx, fy - 4, 3.8, 6.6); px.stroke(); line(1, 1, rose); curve(fx, fy - 10, fx, fy - 12, fx + 0.6, fy - 15);
  /* 近处的芦苇 */
  for (let i = 0; i < 9; i++) {
    const r = rng(i + 60), x = 4 + i * 8 + r() * 5, hh = 42 + r() * 80, sway = Math.sin(T * 0.8 + i) * 4, tx = x + 8 - r() * 14 + sway * 1.6, ty = h - hh;
    line(0.8, 1.1, deep); curve(x, h + 4, x + 3, h - hh * 0.45, x - 7 + sway, h - hh * 0.78, tx, ty);
    if (i % 3 === 1) { px.globalAlpha = 0.75; px.fillStyle = deep; px.beginPath(); px.ellipse(tx, ty + 9, 2.8, 10, (tx - x) * 0.02, 0, 7); px.fill(); curve(tx, ty - 1, tx, ty - 4, tx + 1, ty - 9); }
    else { line(0.55, 0.8, deep); curve(x + 1, h - hh * 0.3, x + 16 + sway, h - hh * 0.62, x + 22 + sway, h - hh * 0.5); }
  }
  px.globalAlpha = 1;
  return next;
}

export const BUBBLES = Array.from({ length: 14 }, (_, i) => { const r = rng(i + 40); return { x: r(), y: r(), r: 0.8 + r() * 1.8, v: 0.015 + r() * 0.03 }; });

export function drawTank(cv, root, t, dt, still) {
  const c = sizeCanvas(cv);
  if (!c) return;
  const { px: cx, w, h } = c;
  const cs = getComputedStyle(root);
  const V = (v) => cs.getPropertyValue(v).trim();
  const col = cs.color, foam = V("--foam"), deep = V("--deep");
  const wy = (x, o) => 18 + o + Math.sin(x / 34 + t * 0.9 + o) * 2.2 + Math.sin(x / 13 - t * 0.6) * 0.8;
  const gr = cx.createLinearGradient(0, 18, 0, h); gr.addColorStop(0, V("--tank1")); gr.addColorStop(1, V("--tank2"));
  cx.fillStyle = gr; cx.beginPath(); cx.moveTo(0, h); for (let x = 0; x <= w + 4; x += 4) cx.lineTo(x, wy(x, 0)); cx.lineTo(w, h); cx.fill();
  for (const [off, al, stroke] of [[0, 0.55, col], [4, 0.8, foam], [11, 0.4, foam]]) {
    cx.strokeStyle = stroke; cx.lineWidth = 0.8; cx.globalAlpha = al; cx.beginPath();
    for (let x = 0; x <= w; x += 4) { const y = wy(x, off); if (x) cx.lineTo(x, y); else cx.moveTo(x, y); }
    cx.stroke();
  }
  cx.strokeStyle = foam; cx.lineWidth = 0.9; cx.globalAlpha = 0.75;
  for (const b of BUBBLES) {
    if (!still) b.y -= b.v * dt * 3;
    if (b.y < 0) b.y = 1;
    cx.beginPath(); cx.arc(b.x * w + Math.sin(t + b.r * 5) * 3, 30 + b.y * (h - 40), b.r + 0.4, 0, 7); cx.stroke();
  }
  cx.fillStyle = foam; cx.globalAlpha = 0.45; cx.beginPath(); cx.moveTo(0, h - 16); cx.bezierCurveTo(w * 0.3, h - 30, w * 0.55, h - 6, w, h - 22); cx.lineTo(w, h); cx.lineTo(0, h); cx.fill();
  cx.strokeStyle = deep; cx.globalAlpha = 0.45; cx.lineWidth = 0.8;
  for (const [p, rr] of [[0.3, 7], [0.34, 4], [0.62, 5], [0.67, 9], [0.71, 3.5]]) { cx.beginPath(); cx.ellipse(p * w, h - 11, rr * 1.3, rr * 0.8, 0, 0, 7); cx.stroke(); }
  for (const [gx, gh] of [[0.07, 0.3], [0.12, 0.19], [0.17, 0.11], [0.88, 0.36], [0.94, 0.22], [0.83, 0.13]]) {
    const sw = Math.sin(t * 0.8 + gx * 20) * 9, x0 = gx * w, y1 = h - gh * h;
    cx.globalAlpha = 0.6; cx.lineWidth = 1.1; cx.beginPath(); cx.moveTo(x0, h); cx.bezierCurveTo(x0 - 16, h - gh * h * 0.4, x0 + 18 + sw * 0.6, h - gh * h * 0.7, x0 + sw, y1); cx.stroke();
    cx.lineWidth = 0.8;
    for (let j = 1; j < 4; j++) {
      const k = j / 4, bx = x0 + Math.sin(k * 6) * -5 + sw * k * k, by = h - gh * h * k, dir = j % 2 ? 1 : -1;
      cx.beginPath(); cx.moveTo(bx, by); cx.quadraticCurveTo(bx + dir * 11, by - 4, bx + dir * 13, by - 13); cx.quadraticCurveTo(bx + dir * 4, by - 9, bx, by); cx.stroke();
    }
  }
  cx.globalAlpha = 1;
}

/* 水下：上面一线水面，光从一个方向平行斜进来，鱼影慢慢过，底下是海草和礁石。 */
export function drawDive(cv, root, s, now, still) {
  const c = sizeCanvas(cv);
  if (!c) return;
  const { px, w, h } = c;
  const cs = getComputedStyle(root);
  const V = (v) => cs.getPropertyValue(v).trim();
  const foam = V("--foam"), s1 = V("--sea1"), s2 = V("--sea2"), deep = V("--deep");
  const T = still ? 0 : now / 1000;
  const down = s.state === "down" ? Math.min(1, (now - s.since) / 1500) : 0;
  const top = h * 0.22 - down * h * 0.2;
  const g = px.createLinearGradient(0, top, 0, h); g.addColorStop(0, s1); g.addColorStop(0.55, s2); g.addColorStop(1, deep);
  px.globalAlpha = 1; px.fillStyle = g; px.fillRect(0, top, w, h - top);
  /* 平行的光带 */
  for (const [x0, wd, a] of [[0.14, 26, 0.16], [0.36, 12, 0.12], [0.58, 34, 0.14], [0.84, 16, 0.1]]) {
    const x = w * x0 + Math.sin(T * 0.3 + x0 * 9) * 9, len = h * 0.62;
    const lg = px.createLinearGradient(0, top, 0, top + len); lg.addColorStop(0, foam); lg.addColorStop(1, "transparent");
    px.globalAlpha = a; px.fillStyle = lg;
    px.beginPath(); px.moveTo(x, top); px.lineTo(x + wd, top); px.lineTo(x + wd - len * 0.34, top + len); px.lineTo(x - len * 0.34 - wd * 0.3, top + len); px.fill();
  }
  for (const [off, a] of [[0, 0.9], [6, 0.5], [15, 0.25]]) {
    px.globalAlpha = a; px.strokeStyle = foam; px.lineWidth = 0.9; px.beginPath();
    for (let x = 0; x <= w; x += 4) { const y = top + off + Math.sin(x / 26 + T + off) * 2 + Math.sin(x / 11 - T * 0.7) * 0.8; if (x) px.lineTo(x, y); else px.moveTo(x, y); }
    px.stroke();
  }
  [[0, 0.36, 0.7, 13, 1], [0.3, 0.5, 1.05, 9, -1], [0.62, 0.63, 0.85, 16, 1], [0.8, 0.43, 0.5, 11, 1]].forEach(([p, fy, z, v, dir]) => {
    const x = (((p * (w + 160) + T * v * dir) % (w + 160)) + w + 160) % (w + 160) - 80;
    shade(px, deep, x, h * fy + Math.sin(T * 0.6 + p * 9) * 6 - down * 50, z, dir, 0.34, T);
  });
  px.strokeStyle = foam; px.lineWidth = 0.8;
  for (let i = 0; i < 18; i++) {
    const r = rng(i + 90), x = r() * w, k = (r() + T * (0.02 + r() * 0.03 + down * 0.5)) % 1, y = h - k * (h - top - 10);
    px.globalAlpha = 0.6 * (1 - k * 0.5); px.beginPath(); px.arc(x + Math.sin(T + i) * 4, y, 1 + r() * 2.4, 0, 7); px.stroke();
  }
  /* 底下的礁石和海草 */
  px.globalAlpha = 0.55; px.fillStyle = deep; px.beginPath(); px.moveTo(0, h); px.bezierCurveTo(w * 0.06, h - 90, w * 0.2, h - 34, w * 0.34, h - 40);
  px.bezierCurveTo(w * 0.52, h - 14, w * 0.66, h - 26, w * 0.74, h - 52); px.bezierCurveTo(w * 0.86, h - 110, w * 0.94, h - 66, w, h - 84); px.lineTo(w, h); px.fill();
  for (let i = 0; i < 9; i++) {
    const r = rng(i + 130), x = i < 5 ? 6 + i * 13 : w - 8 - (i - 5) * 15, hh = 50 + r() * 96, sw = Math.sin(T * 0.8 + i) * 9;
    px.globalAlpha = 0.7; px.strokeStyle = i % 3 ? deep : foam; px.lineWidth = 1.1; px.beginPath(); px.moveTo(x, h);
    px.bezierCurveTo(x - 14, h - hh * 0.4, x + 16 + sw * 0.5, h - hh * 0.7, x + sw, h - hh); px.stroke();
  }
  px.globalAlpha = 1;
}
