// Small math helpers for smooth movement.
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
export const sstep = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// Quintic curve that matches position, velocity and acceleration at both ends.
export function quintic(p0, v0, a0, p1, v1, a1, T) {
  const d = p1 - p0 - v0 * T - 0.5 * a0 * T * T, dv = v1 - v0 - a0 * T, da = a1 - a0;
  const T2 = T * T, T3 = T2 * T;
  const c3 = (10 * d - 4 * dv * T + 0.5 * da * T2) / T3;
  const c4 = (-15 * d + 7 * dv * T - da * T2) / (T3 * T);
  const c5 = (6 * d - 3 * dv * T + 0.5 * da * T2) / (T3 * T2);
  return t => p0 + t * (v0 + t * (0.5 * a0 + t * (c3 + t * (c4 + t * c5))));
}

// Smooth curve through [time, value] points that never overshoots them.
export function curve(pts) {
  const n = pts.length, m = new Array(n).fill(0), d = [];
  for (let i = 0; i < n - 1; i++) d[i] = (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] > 0) {
      const h0 = pts[i][0] - pts[i - 1][0], h1 = pts[i + 1][0] - pts[i][0];
      const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return t => {
    if (t <= pts[0][0]) return pts[0][1];
    if (t >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (t > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], x = (t - pts[i][0]) / h, x2 = x * x, x3 = x2 * x;
    return pts[i][1] * (2 * x3 - 3 * x2 + 1) + m[i] * h * (x3 - 2 * x2 + x)
      + pts[i + 1][1] * (3 * x2 - 2 * x3) + m[i + 1] * h * (x3 - x2);
  };
}

// A single soft push that starts at 0, peaks at 1 after `peak` seconds, and dies away.
export const push = (f, peak) => f <= 0 ? 0 : (f / peak) ** 2 * Math.exp(2 - 2 * f / peak);
