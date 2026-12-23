// How the whale moves. Three parts:
//   1. the timeline: where it is and how it is posed at any moment (a pure function of time)
//   2. the body: bends the model in the vertex shader
//   3. the scene: ties it together with splashes and bubbles
//
// Axes: X right, Y up along the tag, Z out of the tag toward the viewer.
import { THREE, Show, loadModel, makeShadow, quintic, curve, smooth, sstep, push, clamp, TAU, RAD } from '../engine/v1/index.js';
import S from './config.js';

// ============ 1. the timeline ============

// ---------- stage times ----------
const T = S.time;
const START = T.appear;                          // the loop jumps back to here
const LEAP = T.appear + T.swim;                  // the dive begins
const LEAP_END = LEAP + T.charge + T.breach + T.splash;
const DIVE = LEAP_END + S.diveSwimLaps * T.swim / S.swimLaps;   // it heads up for air
const TAIL_UP = T.surface + 1.7;                                  // seconds into the dive when the tail is highest
const STRAIGHT = 1.3;                                             // it keeps straight until the tail is under
const DIVE_TIME = T.surface + T.tailUp + T.away;
const END = DIVE + DIVE_TIME;
const TAKEOFF = T.charge + 0.4 * T.breach / 3;          // center passes the surface going up
const LAND = T.charge + 2.7 * T.breach / 3;             // ... and coming down
const APEX = (TAKEOFF + LAND) / 2;
const REJOIN = T.charge + T.breach + T.splash;
// Height above the surface during the leap: a gravity arc with a flatter top, so it hangs.
const HALF = (LAND - TAKEOFF) / 2, RISE = S.breachHeight - S.surfaceHeight;
const arc = f => RISE * (1 - Math.abs(f / HALF - 1) ** S.hang);
const GRAVITY = RISE * S.hang * (S.hang - 1) / HALF ** 2;    // at the surface
const LIFTOFF = RISE * S.hang / HALF;                        // upward speed at the surface

const STAGES = [
  ['Appear', 0], ['Swim', START], ['Dive and charge', LEAP],
  ['Breach', LEAP + T.charge], ['Splash and return', LEAP + T.charge + T.breach],
  ['Swim', LEAP_END], ['Up for air', DIVE], ['Tail-up dive', DIVE + T.surface], ['Return', DIVE + T.surface + T.tailUp],
];

// ---------- the swim path (u = laps) ----------
const LAP_RATE = S.swimLaps / T.swim;
function swim(u) {
  const a = u * TAU;
  return [S.ovalHalfWidth * Math.cos(a), S.ovalHalfDepth * Math.sin(a),
    S.swimHeight + S.drift * Math.sin(2 * a + 0.6)];
}
function swimState(u) {           // position, velocity, acceleration
  const h = 1e-3, a = swim(u - h), b = swim(u), c = swim(u + h);
  return [b, b.map((_, i) => (c[i] - a[i]) / (2 * h) * LAP_RATE),
    b.map((_, i) => (c[i] - 2 * b[i] + a[i]) / (h * h) * LAP_RATE ** 2)];
}

// ---------- pose curves for the leap (seconds after the dive starts) ----------
const LAND_PITCH = 8, TOPPLE = 2.4;
const risePitch = curve([[0, 0], [0.75, -17], [1.3, -4], [TAKEOFF - 0.45, 50], [TAKEOFF, S.leapAngle],
  [TAKEOFF + 0.35, S.leapAngle - 1], [APEX, S.topAngle]]);
const sinkPitch = curve([[LAND, LAND_PITCH], [LAND + 1.0, -7], [LAND + 1.8, 2], [REJOIN, 0]]);
// Tips faster and faster until it hits, then the water catches it.
function pitchCurve(r) {
  const drop = S.topAngle - LAND_PITCH;
  if (r < APEX) return risePitch(r);
  if (r < LAND) return S.topAngle - drop * ((r - APEX) / (LAND - APEX)) ** TOPPLE;
  const f = r - LAND;
  return sinkPitch(r) - drop * TOPPLE / (LAND - APEX) * f * Math.exp(-f / 0.17);
}

const rollCurve = curve([[0, 0], [TAKEOFF - 0.3, 0], [APEX, S.leapRoll * 0.42], [LAND, S.leapRoll], [LAND + 0.55, S.leapRoll + S.rollOn], [REJOIN, 0]]);
const archCurve = curve([[0, 0], [0.7, -0.45], [TAKEOFF - 0.5, 0.75], [TAKEOFF + 0.3, 0.4], [APEX, 0.45], [LAND - 0.2, S.fallArch * RAD], [LAND, S.fallArch * RAD * 0.95], [LAND + 0.26, -0.12], [LAND + 0.75, 0.12], [REJOIN, 0]]);
const spreadCurve = curve([[0, 0], [1.0, -0.12], [TAKEOFF - 0.2, 0], [APEX - 0.5, 1], [APEX - 0.35, 1], [APEX + 0.5, -0.08], [LAND, -0.08], [LAND + 1.2, 0]]);
const tuckCurve = curve([[APEX - 0.35, 0], [APEX + 0.5, 1], [LAND + 0.25, 1], [LAND + 1.6, 0]]);
const swingCurve = curve([[0, 1], [1.0, 1.45], [TAKEOFF - 0.3, 1.5], [TAKEOFF + 0.5, 0.25], [LAND, 0.25], [REJOIN, 1]]);
const fast = S.tailBeat / S.chargeBeat;
const rateCurve = curve([[0, 1], [0.8, fast], [TAKEOFF, fast], [TAKEOFF + 0.6, 0.8], [LAND, 0.8], [REJOIN, 1]]);
const authored = r => smooth(0, 0.7, r) * (1 - smooth(REJOIN - 1, REJOIN, r));

// ---------- pose curves for the tail-up dive (seconds after it heads up for air) ----------
const airCurves = (() => {
  const a = T.surface, F = TAIL_UP, D = DIVE_TIME, top = S.surfaceHeight - S.surfaceDepth, hump = S.humpArch * RAD;
  return {
    height: curve([[0, S.swimHeight], [a * 0.62, top], [a + 0.3, top + 0.012], [F - 0.4, S.tailLift + 0.045], [F, S.tailLift], [F + 0.45, S.tailLift - 0.015],
      [F + 1.5, 0.2], [F + 2.6, 0.18], [D, S.swimHeight]]),
    pitch: curve([[0, 0], [a * 0.3, 14], [a * 0.6, 10], [a * 0.8, 1], [a + 0.1, -6], [F - 0.5, -48], [F, -S.diveAngle], [F + 0.45, -S.diveAngle + 2],
      [F + 1.5, -30], [F + 2.7, -4], [D - 0.8, 2], [D, 0]]),
    arch: curve([[0, 0], [a * 0.6, 0.12], [a, -0.15], [a + 0.7, -hump], [F - 0.2, -hump * 0.45], [F + 0.4, 0.1], [F + 1.3, 1.0], [F + 2.3, 0.4], [D - 0.6, 0]]),
    // the flukes trail as the tail comes up, then straighten
    fluke: curve([[a + 0.3, 0], [F - 0.6, -0.55], [F + 0.1, 0.2], [F + 0.8, 0.3], [F + 1.8, 0]]),
    swing: curve([[0, 1], [a * 0.5, 0.7], [a, 0.3], [a + 0.6, 0.1], [F + 0.8, 0.1], [F + 2.2, 1.15], [D, 1]]),
    rate: curve([[0, 1], [a, 0.7], [F + 0.8, 0.7], [F + 2, 1.3], [D, 1]]),
    spread: curve([[a, 0], [F, 0.25], [F + 1.5, 0]]),
    weight: r => smooth(0, 0.9, r) * (1 - smooth(D - 1, D, r)),
  };
})();
const beatRate = t => t < LEAP_END ? rateCurve(t - LEAP) : airCurves.rate(t - DIVE);

// Tail-beat phase = running total of the beat rate, so a speed change never makes the tail jump.
const STEP = 0.01, phaseTable = [0];
for (let i = 0; i * STEP < END; i++) phaseTable.push(phaseTable[i] + TAU / S.tailBeat * beatRate((i + 0.5) * STEP) * STEP);
export function phaseAt(t) {
  const x = clamp(t / STEP, 0, phaseTable.length - 1.001), i = Math.floor(x);
  return phaseTable[i] + (phaseTable[i + 1] - phaseTable[i]) * (x - i);
}

// The way back after the tail-up dive. It tries many curved routes through one halfway
// point and keeps the one with the gentlest turns, so the whale never spins on the spot.
// It normally rejoins the oval at lap `u`; if that needs a sharp turn it tries other spots.
function routeHome(at, v0, heading, u) {
  const total = DIVE_TIME - TAIL_UP - STRAIGHT, n = 16;
  const ahead = [Math.cos(heading), Math.sin(heading)];
  let best = null, least = Infinity;
  for (const shift of [0, 0.25, 0.5, 0.75, 0.125, 0.375, 0.625, 0.875]) {
    if (least < 1.4) break;
    const [end, endV, endA] = swimState(u + shift);
    for (const speed of [0.09, 0.15]) {
    const v1 = ahead.map(x => x * speed), p1 = at.map((x, i) => x + (v0[i] + v1[i]) / 2 * STRAIGHT);
    const straight = [0, 1].map(i => quintic(at[i], v0[i], 0, p1[i], v1[i], 0, STRAIGHT));
    for (const share of [0.4, 0.55]) for (let a = 0; a < 12; a++) for (const reach of [0.35, 0.7, 1.05]) for (let h = 0; h < 12; h++) for (const pace of [0.16, 0.26]) {
      const t1 = total * share, t2 = total - t1, A = a / 12 * TAU, H = h / 12 * TAU;
      const mid = [Math.cos(A) * reach * S.ovalHalfWidth, Math.sin(A) * reach * S.ovalHalfDepth], mv = [Math.cos(H) * pace, Math.sin(H) * pace];
      const legs = [[p1, v1, [0, 0], mid, mv, [0, 0], t1], [mid, mv, [0, 0], end, endV, endA, t2]]
        .map(([p, v, c, q, w, d, T]) => [0, 1].map(i => quintic(p[i], v[i], c[i], q[i], w[i], d[i], T)));
      let cost = 0;
      for (let k = 0, last = null, lastV = null; k <= 2 * n && cost < least; k++) {
        const leg = legs[k < n ? 0 : 1], T = k < n ? t1 : t2, t = (k < n ? k : k - n) / n * T, e = 1e-3;
        const v = [0, 1].map(i => (leg[i](t + e) - leg[i](t - e)) / (2 * e)), size = Math.hypot(v[0], v[1]);
        if (lastV) {
          const turn = Math.abs(Math.atan2(lastV[0] * v[1] - lastV[1] * v[0], lastV[0] * v[0] + lastV[1] * v[1])) / (last / n);
          cost = Math.max(cost, turn + Math.max(0, size - 0.3) * 8 + Math.max(0, 0.07 - size) * 20);
        }
        last = T; lastV = v;
      }
      if (cost < least) { least = cost; best = { straight, legs, t1, shift }; }
    }
    }
  }
  const route = (i, s) => s < STRAIGHT ? best.straight[i](s) : s < STRAIGHT + best.t1 ? best.legs[0][i](s - STRAIGHT) : best.legs[1][i](s - STRAIGHT - best.t1);
  return [route, best.shift];
}

class Timeline {
  constructor() { this.setOffset(0); }

  // `offset` turns the whole loop around the oval. A tap-breach uses it to start
  // the dive from wherever the whale happens to be.
  setOffset(offset) {
    this.offset = offset;
    const u0 = 0.5 + offset, uDive = u0 + S.swimLaps, uBack = uDive + 0.5;
    this.u0 = u0;

    // --- appear: from the engraved whale, out to the start of the oval
    const [p, v, a] = swimState(u0);
    const from = [0, 0.1, 0.01], fv = [-0.12, 0, 0.02];
    this.appear = [0, 1, 2].map(i => quintic(from[i], fv[i], 0, p[i], v[i], a[i], T.appear));

    // --- the leap: dive, free flight under gravity, then back to the oval
    const [dp, dv, da] = swimState(uDive), [bp, bv, ba] = swimState(uBack);
    const [mp, mv] = swimState(uDive + 0.25);
    const l = Math.hypot(mv[0], mv[1]), dir = [mv[0] / l, mv[1] / l];
    const air = LAND - TAKEOFF, vf = S.leapForwardSpeed, vz = LIFTOFF;
    const off = [0, 1].map(i => mp[i] * 0.68 + dir[i] * (0.05 - vf * air / 2));
    const land = [0, 1].map(i => off[i] + dir[i] * vf * air);
    const DIP = TAKEOFF - 1.05, zs = S.surfaceHeight, zl = S.swimHeight - 0.075;
    const up = [0, 1].map(i => quintic(dp[i], dv[i], da[i], off[i], dir[i] * vf, 0, TAKEOFF));
    const back = [0, 1].map(i => quintic(land[i], dir[i] * vf, 0, bp[i], bv[i], ba[i], REJOIN - LAND));
    const z1 = quintic(dp[2], dv[2], da[2], zl, 0, 0.45, DIP);
    const z2 = quintic(zl, 0, 0.45, zs, vz, -GRAVITY, TAKEOFF - DIP);
    const slow = S.waterGrip, vs = S.sinkSpeed, SLAP = 0.25;
    const slap = f => zs - vs * f - (vz - vs) * slow * (1 - Math.exp(-f / slow));
    const e = (vz - vs) * Math.exp(-SLAP / slow);
    const sink = quintic(slap(SLAP), -vs - e, e / slow, bp[2], bv[2], ba[2], REJOIN - LAND - SLAP);
    this.leap = r => {
      if (r < TAKEOFF) return [up[0](r), up[1](r), r < DIP ? z1(r) : z2(r - DIP)];
      const f = r - TAKEOFF;
      if (r < LAND) return [off[0] + dir[0] * vf * f, off[1] + dir[1] * vf * f, zs + arc(f)];
      return [back[0](r - LAND), back[1](r - LAND), r < LAND + SLAP ? slap(r - LAND) : sink(r - LAND - SLAP)];
    };

    // --- the tail-up dive: a slow left turn at the surface, then back to the oval
    const uAir = u0 + S.diveSwimLaps, [ap, av, aa] = swimState(uAir);
    const h0 = Math.atan2(av[1], av[0]);
    // Turn until the whale faces away from the viewer (or toward them), so the flukes
    // are seen flat rather than edge-on.
    const turns = [105, -75, 285].map(d => { const x = (d * RAD - h0) % TAU; return x < 0 ? x + TAU : x; });
    const bend = turns.sort((x, y) => Math.abs(x - 1.6) - Math.abs(y - 1.6))[0], bow = 0.34 / bend, h1 = h0 + bend;
    const at = [ap[0] + bow * (Math.sin(h1) - Math.sin(h0)), ap[1] - bow * (Math.cos(h1) - Math.cos(h0))];
    const slowly = [Math.cos(h1) * 0.05, Math.sin(h1) * 0.05];
    const go = [0, 1].map(i => quintic(ap[i], av[i], aa[i], at[i], slowly[i], 0, TAIL_UP));
    // `shift`: how far round the oval it rejoins, compared with where it started
    const [home, shift] = routeHome(at, slowly, h1, u0 + 1);
    this.shift = shift;
    const [rp, rv] = swimState(u0 + 1 + shift);
    this.air = r => {
      const i = smooth(0, 1.2, r), o = smooth(DIVE_TIME - 1.2, DIVE_TIME, r), z = airCurves.height(r);
      const s = r - TAIL_UP, xy = i => r < TAIL_UP ? go[i](r) : home(i, s);
      return [xy(0), xy(1), z * i * (1 - o) + (ap[2] + av[2] * r) * (1 - i) + (rp[2] + rv[2] * (r - DIVE_TIME)) * o];
    };
  }

  lapAt(t) { return this.u0 + LAP_RATE * (t - (t < LEAP_END ? START : LEAP_END)); }

  // `looped`: true once the first run is over, so 'Appear' is no longer part of the path.
  position(t, looped) {
    if (t < 0) t = 0;
    if (looped && t < START) return this.before(t - START + DIVE_TIME);    // the end of the last loop
    if (t >= END) return swim(this.u0 + this.shift + LAP_RATE * (t - END));
    if (t < START) return this.appear.map(f => f(t));
    if (t < LEAP) return swim(this.lapAt(t));
    if (t < LEAP_END) return this.leap(t - LEAP);
    if (t < DIVE) return swim(this.lapAt(t));
    return this.air(t - DIVE);
  }

  velocity(t, looped) {
    const h = 0.02; t = Math.max(t, h);
    const a = this.position(t - h, looped), c = this.position(t + h, looped);
    return a.map((x, i) => (c[i] - x) / (2 * h));
  }

  // Full pose at time t.
  pose(t, looped = false) {
    const v = this.velocity(t, looped), flat = Math.hypot(v[0], v[1]);
    // turning speed, averaged over a moment so a heavy body eases into its turns (+ = left)
    const w0 = 0.45, a = this.velocity(t - w0, looped), c = this.velocity(t + w0, looped);
    const yawRate = Math.atan2(a[0] * c[1] - a[1] * c[0], a[0] * c[0] + a[1] * c[1]) / (2 * w0);

    const pathPitch = Math.atan2(v[2], flat) * 0.8;
    if (t >= DIVE) {
      const r = t - DIVE, A = airCurves, w = A.weight(r);
      return {
        position: this.position(t, looped), velocity: v,
        yaw: Math.atan2(v[1], v[0]),
        pitch: pathPitch * (1 - w) + A.pitch(r) * RAD * w,
        roll: 0.38 * Math.tanh(yawRate * 1.1) * (1 - 0.75 * w),
        turn: 0.75 * Math.tanh(yawRate * 1.0) * (1 - 0.6 * w),
        arch: A.arch(r), archEnds: A.arch(r - 0.13), fluke: A.fluke(r),
        swing: A.swing(r), spread: A.spread(r), tuck: 0, scale: 1,
      };
    }
    const r = t < LEAP_END ? t - LEAP : -1, w = authored(r);
    const grow = smooth(0, T.appear, t);
    return {
      position: this.position(t, looped), velocity: v,
      yaw: Math.atan2(v[1], v[0]),
      pitch: pathPitch * (1 - w) + pitchCurve(r) * RAD * w,
      roll: 0.38 * Math.tanh(yawRate * 1.1) * (1 - w) + rollCurve(r) * RAD,   // + = left side down
      turn: 0.75 * Math.tanh(yawRate * 1.0) * (1 - 0.6 * w),
      arch: archCurve(r),
      archEnds: archCurve(r - 0.13),       // head and tail follow a beat later
      fluke: 0,
      swing: swingCurve(r),
      spread: spreadCurve(r) + S.finFlare * push(r - LAND, 0.24),
      tuck: tuckCurve(r) * (1 - 0.7 * push(r - LAND, 0.24)),
      scale: t < T.appear ? 0.04 + 0.96 * grow : 1,
    };
  }
}

// ============ 2. the body ============

// Model space: head at x = -0.5, tail at x = +0.5, up = +Y.
const N = 40;                 // points along the spine
const PIVOT_X = -0.05;        // the point that follows the swim path
const CENTER_Y = 0.235;       // height of the spine in the model
const X0 = -0.52, DX = 1.04 / (N - 1);
const PIVOT_I = Math.round((PIVOT_X - X0) / DX);

const SHADER_HEAD = /* glsl */`
  #define SPINE_N ${N}
  uniform vec4 uSpine[SPINE_N];   // xyz = spine point, w = up/down angle
  uniform float uSide[SPINE_N];   // left/right angle
  uniform vec3 uFin;              // flap, sweep, twist (radians)
  uniform mat4 uToTag;
  attribute float aFin;
  varying vec3 vTagPos;
  varying float vTagUp;

  vec3 rotX(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }
  vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
  vec3 rotZ(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x - s*p.y, s*p.x + c*p.y, p.z); }

  void bendWhale(inout vec3 p, inout vec3 n) {
    // side fins turn around the shoulder; aFin fades to 0 at the skin
    if (aFin > 0.0) {
      float side = p.z < 0.0 ? -1.0 : 1.0;
      vec3 shoulder = vec3(-0.185, 0.195, 0.095 * side);
      vec3 q = p - shoulder;
      float f = -uFin.x * side * aFin, w = uFin.y * side * aFin, tw = uFin.z * aFin;
      q = rotX(rotY(rotZ(q, tw), w), f);
      n = rotX(rotY(rotZ(n, tw), w), f);
      p = shoulder + q;
    }
    // wrap the body around the curved spine
    float g = clamp((p.x - (${X0.toFixed(4)})) / ${DX.toFixed(8)}, 0.0, float(SPINE_N) - 1.001);
    int i = int(g);
    float k = g - float(i);
    vec4 A = uSpine[i], B = uSpine[i + 1];
    float sa = uSide[i], sb = uSide[i + 1];
    float phi = mix(A.w, B.w, k), psi = mix(sa, sb, k);
    float ph = mix(A.w, phi, 0.5), ps = mix(sa, psi, 0.5);
    vec3 c = A.xyz + k * ${DX.toFixed(8)} * vec3(cos(ph)*cos(ps), sin(ph), cos(ph)*sin(ps));
    vec3 T = vec3(cos(phi)*cos(psi), sin(phi), cos(phi)*sin(psi));
    vec3 U = vec3(-sin(phi)*cos(psi), cos(phi), -sin(phi)*sin(psi));
    vec3 L = vec3(-sin(psi), 0.0, cos(psi));
    float y = p.y - ${CENTER_Y.toFixed(4)};
    float squash = max(0.3, 1.0 - y * (B.w - A.w) / ${DX.toFixed(8)} - p.z * (sb - sa) / ${DX.toFixed(8)});
    n = normalize(T * n.x / squash + U * n.y + L * n.z);
    p = c + U * y + L * p.z;
  }`;

const LIGHT_PATTERN = /* glsl */`
  uniform float uTime, uSurface;
  varying vec3 vTagPos;
  varying float vTagUp;
  float caustic(vec2 p) {
    float t = uTime * 0.55;
    vec2 i = p; float c = 0.0;
    for (int n = 0; n < 3; n++) {
      float f = t * (1.0 - 0.25 / float(n + 1));
      i = p + vec2(cos(f - i.x) + sin(f + i.y), sin(f - i.y) + cos(f + i.x));
      c += 1.0 / length(vec2(p.x / sin(i.x + f), p.y / cos(i.y + f)) * 26.0);
    }
    return pow(clamp(c * 1.6, 0.0, 1.0), 1.6);
  }`;

// How strongly each vertex belongs to a side fin: 0 on the body, 1 along the fin.
function finWeights(pos) {
  const w = new Float32Array(pos.count);
  const root = [-0.185, 0.195, 0.095], tip = [-0.015, 0.0, 0.165];
  const d = tip.map((v, i) => v - root[i]), len = Math.hypot(...d);
  for (let i = 0; i < pos.count; i++) {
    const q = [pos.getX(i) - root[0], pos.getY(i) - root[1], Math.abs(pos.getZ(i)) - root[2]];
    const a = (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / len;
    if (a <= 0) continue;
    const off = Math.hypot(...q.map((v, k) => v - d[k] / len * a));
    w[i] = sstep(0.015, 0.13, a) * (1 - sstep(0.05, 0.085, off));
  }
  return w;
}

class Whale {
  static async load(url, onProgress) {
    return new Whale((await loadModel(url, onProgress)).mesh);
  }

  constructor(src) {
    const geo = src.geometry, pos = geo.attributes.position;
    geo.setAttribute('aFin', new THREE.BufferAttribute(finWeights(pos), 1));

    this.spine = new Float32Array(N * 4);
    this.side = new Float32Array(N);
    this.uniforms = {
      uSpine: { value: this.spine }, uSide: { value: this.side },
      uFin: { value: new THREE.Vector3() }, uToTag: { value: new THREE.Matrix4() },
      uTime: { value: 0 }, uSurface: { value: S.surfaceHeight },
    };

    const mat = src.material;
    mat.metalness = 0; mat.metalnessMap = null; mat.roughness = 0.75;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + SHADER_HEAD)
        .replace('#include <beginnormal_vertex>', `
          vec3 objectNormal = normal; vec3 bentPos = position;
          bendWhale(bentPos, objectNormal);`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = bentPos;
          vTagPos = (uToTag * vec4(bentPos, 1.0)).xyz;
          vTagUp = normalize(mat3(uToTag) * objectNormal).z;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + LIGHT_PATTERN)
        .replace('#include <opaque_fragment>', `
          float under = 1.0 - smoothstep(-0.03, 0.02, vTagPos.z - uSurface);
          float light = caustic(vTagPos.xy * 11.0 + 20.0) * smoothstep(0.1, 0.9, vTagUp) * under;
          outgoingLight += light * vec3(0.30, 0.42, 0.46) * (0.25 + diffuseColor.rgb);
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.72, 0.95, 1.08) + vec3(0.0, 0.012, 0.022), under);
          #include <opaque_fragment>`);
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;

    this.shadow = makeShadow(pos);

    this._f = new THREE.Vector3(); this._u = new THREE.Vector3(); this._l = new THREE.Vector3();
    this._x = new THREE.Vector3(); this._m = new THREE.Matrix4();
  }

  // Shape the spine: a wave that grows toward the tail, plus arching and turning.
  bend(phase, pose) {
    const { swing, arch, archEnds, turn, fluke: flukeBend } = pose;
    const phi = i => {
      const x = X0 + i * DX, q = Math.min(1, Math.max(0, x + 0.5));
      const grow = 0.03 + S.tailSwing * Math.pow(sstep(0.1, 1.0, q), 1.25);
      const d = x - PIVOT_X, mid = 0.2 * Math.tanh(d / 0.2);
      const wave = grow * Math.sin(phase - 3.6 * q);
      const fluke = S.flukeSwing * sstep(0.76, 0.93, q) * Math.sin(phase - 3.6 * q - 1.15);
      return (wave + fluke) * swing + arch * mid + archEnds * (d - mid) + flukeBend * sstep(0.76, 0.93, q);
    };
    const P = this.spine, set = (i, x, y, z) => { P[i * 4] = x; P[i * 4 + 1] = y; P[i * 4 + 2] = z; };
    for (let i = 0; i < N; i++) { P[i * 4 + 3] = phi(i); this.side[i] = turn * (X0 + i * DX - PIVOT_X); }
    set(PIVOT_I, 0, 0, 0);
    const step = (i, j, s) => {
      const a = (P[i * 4 + 3] + P[j * 4 + 3]) / 2, b = (this.side[i] + this.side[j]) / 2;
      set(j, P[i * 4] + s * DX * Math.cos(a) * Math.cos(b), P[i * 4 + 1] + s * DX * Math.sin(a), P[i * 4 + 2] + s * DX * Math.cos(a) * Math.sin(b));
    };
    for (let i = PIVOT_I; i < N - 1; i++) step(i, i + 1, 1);
    for (let i = PIVOT_I; i > 0; i--) step(i, i - 1, -1);
  }

  apply(pose, phase, time) {
    this.bend(phase, pose);
    this.uniforms.uTime.value = time;
    const s = pose.spread, slow = Math.sin(phase * 0.5), slow2 = Math.sin(phase * 0.5 - 0.9);
    this.uniforms.uFin.value.set(
      0.10 + 0.13 * slow + s * S.finSpread * Math.PI / 180,
      0.07 * slow2 - 0.18 * s, 0.08 * slow2 + pose.tuck * S.finTuck * Math.PI / 180);

    // forward / up / left from yaw, pitch and roll
    const { yaw, pitch, roll } = pose, cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    this._f.set(cp * cy, cp * sy, sp);
    this._l.set(-sy, cy, 0);
    this._u.crossVectors(this._f, this._l);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const up = this._x.copy(this._u).multiplyScalar(cr).addScaledVector(this._l, sr);
    this._l.crossVectors(up, this._f);
    const m = this.mesh.matrix.makeBasis(this._f.negate(), up, this._l);
    const k = S.whaleLength * pose.scale;
    m.multiply(this._m.makeScale(k, k, k)).setPosition(...pose.position);
    this.mesh.matrixWorldNeedsUpdate = true;
    this.uniforms.uToTag.value.copy(m);

    const z = pose.position[2], air = Math.min(1, Math.max(0, z / S.breachHeight));
    const wide = k * (1 + 0.35 * air);
    this.shadow.position.set(pose.position[0] + 0.03 * z, pose.position[1] - 0.05 * z, 0.003);
    this.shadow.rotation.z = yaw + Math.PI;
    this.shadow.scale.set(wide * (0.4 + 0.6 * Math.abs(cp)), wide, 1);
    this.shadow.material.opacity = (0.5 - 0.32 * air) * Math.min(1, pose.scale * 1.5);
  }

  // A point on the skin, in tag space. q: 0 = nose, 1 = tail. around: angle about the body.
  point(q, around, out = new THREE.Vector3()) {
    const i = Math.round(q * (N - 1)), r = 0.10 * Math.sin(Math.PI * Math.min(1, q * 0.9 + 0.12));
    return out.set(this.spine[i * 4], this.spine[i * 4 + 1] + r * Math.cos(around), this.spine[i * 4 + 2] + r * Math.sin(around))
      .applyMatrix4(this.mesh.matrix);
  }
}

// ============ 3. the scene ============

class WhaleShow extends Show {
  constructor(whale) {
    super(S);
    this.whale = whale;
    this.timeline = new Timeline();
    this.duration = END; this.stages = STAGES; 
    const ready = () => this.canTrigger;
    this.actions = [{ label: 'Breach now', ready, run: () => this.act(LEAP) }, { label: 'Dive now', ready, run: () => this.act(DIVE) }];
    this.root.add(whale.shadow, whale.mesh);
    this._p = new THREE.Vector3();
    this.reset();
  }

  reset() {
    super.reset();
    this.phaseOffset = 0; this.looped = false; this.carry = null;      // carry: see trigger()
    this.wasOut = null; this.hit = {}; this.plume = null;              // which body parts have splashed
    this.owed = 0; this.owedBubbles = 0; this.owedChurn = 0; this.nextRing = 0;
    this.owedBlow = 0; this.owedDrips = 0; this.tailOut = false;
  }

  get canTrigger() { const t = this.time; return (t >= START && t < LEAP) || (t >= LEAP_END && t < DIVE); }

  // A tap on the screen breaches.
  trigger() { return this.act(LEAP); }

  // Start the breach (LEAP) or the tail-up dive (DIVE) from wherever the whale is now.
  // Returns false if it is busy.
  act(start) {
    if (!this.canTrigger) return false;
    const before = this.shapedPose();
    const phase = phaseAt(this.time) + this.phaseOffset, lap = this.timeline.lapAt(this.time);
    this.timeline.setOffset((this.timeline.offset + lap - (this.timeline.u0 + (start === LEAP ? S.swimLaps : S.diveSwimLaps))) % 1);
    this.time = start;
    this.phaseOffset = phase - phaseAt(start);
    // keep the current lean and curve, then ease into the dive's, so a tap never makes it jump
    this.carry = null;
    const after = this.shapedPose();
    this.carry = { from: this.clock, roll: before.roll - after.roll, turn: before.turn - after.turn, pitch: before.pitch - after.pitch };
    return true;
  }

  shapedPose() {
    const pose = this.timeline.pose(this.time, this.looped), c = this.carry;
    if (c) {
      const k = 1 - smooth(0, 1.4, this.clock - c.from);
      pose.roll += c.roll * k; pose.turn += c.turn * k; pose.pitch += c.pitch * k;
      if (k <= 0) this.carry = null;
    }
    return pose;
  }

  animate(dt) {
    if (this.time >= END) {
      this.time -= END - START; this.phaseOffset += phaseAt(END) - phaseAt(START); this.looped = true;
      this.timeline.before = this.timeline.air;
      if (this.timeline.shift) this.timeline.setOffset((this.timeline.offset + this.timeline.shift) % 1);
    }
    const pose = this.pose = this.shapedPose();
    this.whale.apply(pose, phaseAt(this.time) + this.phaseOffset, this.clock);
    this.water.uniforms.uShow.value = Math.min(1, this.time / S.time.appear);
    this.splash(dt, pose);
    this.breathe(dt, pose);
  }

  // The breath, the wake at the surface, and water running off the raised tail.
  breathe(dt, pose) {
    const r = this.time - DIVE;
    if (r < 0) { this.tailOut = false; return; }
    const zs = S.surfaceHeight, p = this._p, w = this.whale, v = pose.velocity, d = this.drops, R = (a, b) => this.rand(a, b);

    // the blow: a bushy cloud from the blowhole
    const blow = r - T.surface * 0.56;
    if (blow > 0 && blow < 0.6) {
      this.owedBlow += dt * 150 * (1 - blow / 0.75);
      for (; this.owedBlow >= 1; this.owedBlow--) {
        w.point(0.2, 0, p);
        const a = R(0, TAU), s = R(0, 0.1), up = S.blowHeight * R(0.55, 1);
        d.add(R() < 0.72 ? 2 : 1, [p.x, p.y, Math.max(p.z, zs) + 0.01], [Math.cos(a) * s + v[0], Math.sin(a) * s + v[1], up],
          0, R(1.1, 1.7));
        const i = (d.cursor + d.n - 1) % d.n;
        d.size[i] = d.look[i * 3 + 2] === 2 ? R(0.035, 0.075) : R(0.003, 0.007);
      }
    }

    // small rings where the back breaks the surface
    let top = -1, q = 0.5;
    for (const x of [0.2, 0.35, 0.5, 0.65, 0.8, 0.92]) { w.point(x, 0, p); if (p.z > zs && p.z > top) { top = p.z; q = x; } }
    if (top > 0 && this.clock > this.nextRing) {
      w.point(q, 0, p);
      this.water.ripple(p.x, p.y, this.clock, 0.09);
      this.nextRing = this.clock + 0.9;
    }

    // the raised flukes pour water, then leave a ring as they slip under
    const edge = side => p.set(w.spine[37 * 4] - 0.01, w.spine[37 * 4 + 1], w.spine[37 * 4 + 2] + side).applyMatrix4(w.mesh.matrix);
    const out = edge(0).z > zs;
    if (r > T.surface && out) {
      this.owedDrips += dt * 85;
      for (; this.owedDrips >= 1; this.owedDrips--) {
        edge(R(-0.21, 0.21));
        if (p.z > zs + 0.01) d.add(1, [p.x, p.y, p.z], [v[0] + R(-0.02, 0.02), v[1] + R(-0.02, 0.02), R(-0.12, 0)], R(0.003, 0.009), 1.5);
      }
    }
    if (this.tailOut && !out && r > TAIL_UP) {
      edge(0);
      this.water.ripple(p.x, p.y, this.clock, 0.28);
      for (let k = 0; k < 26; k++) {
        const a = R(0, TAU), s = R(0.03, 0.16);
        d.add(1, [p.x + Math.cos(a) * 0.06, p.y + Math.sin(a) * 0.06, zs + 0.004], [Math.cos(a) * s, Math.sin(a) * s, R(0.08, 0.3)], R(0.003, 0.010), 1.5);
      }
    }
    this.tailOut = out;
  }

  splash(dt, pose) {
    const zs = S.surfaceHeight, p = this._p, w = this.whale, v = pose.velocity, d = this.drops, R = (a, b) => this.rand(a, b);
    const leap = this.time >= LEAP && this.time < LEAP_END;

    // which parts of the body are out of the water?
    const qs = [0.02, 0.2, 0.4, 0.6, 0.8, 0.95], out = qs.map(q => w.point(q, 0, p).z > zs);
    if (leap && this.wasOut) qs.forEach((q, i) => {
      if (out[i] === this.wasOut[i]) return;
      w.point(q, 0, p);
      if (out[i] && v[2] <= 0) return;
      if (out[i]) {                                   // leaving the water
        if (i === 0) this.water.ripple(p.x, p.y, this.clock, 0.7);
        if (i === 3) this.water.ripple(p.x, p.y, this.clock, 0.45);
        for (let k = 0; k < (i === 0 ? 30 : 13); k++) {
          const a = R(0, 6.283), s = R(0.04, 0.24);
          d.add(1, [p.x + Math.cos(a) * 0.05, p.y + Math.sin(a) * 0.05, zs + 0.004], [Math.cos(a) * s + v[0] * 0.4, Math.sin(a) * s + v[1] * 0.4, R(0.18, 0.62)], R(0.005, 0.014), 2);
        }
        for (let k = 0; k < 6; k++) d.add(2, [p.x + R(-0.06, 0.06), p.y + R(-0.06, 0.06), zs + 0.005], [R(-0.12, 0.12), R(-0.12, 0.12), R(0.12, 0.34)], R(0.03, 0.06), 0.8);
      } else if (v[2] < 0) {                          // slamming down
        if (this.hit[i]) return;
        this.hit[i] = true;
        if (i === 2) { this.water.ripple(p.x, p.y, this.clock, 1.2); this.plume = { x: p.x, y: p.y, from: this.clock + S.plumeDelay, owed: 0 }; }
        if (i === 0 || i === 4) this.water.ripple(p.x, p.y, this.clock, 0.55);
        // low sheets of water thrown out to both sides of the body
        const big = i > 0 && i < 4, fx = Math.cos(pose.yaw), fy = Math.sin(pose.yaw);
        const sheet = (kind, size, life, lift) => {
          const side = R() < 0.5 ? -1 : 1, s = R(0.18, big ? 0.66 : 0.32), along = R(-0.06, 0.06), drift = R(-0.08, 0.14);
          d.add(kind, [p.x + fx * along - fy * side * 0.05, p.y + fy * along + fx * side * 0.05, zs + 0.004],
            [-fy * side * s + fx * drift, fx * side * s + fy * drift, lift * (0.55 + s) * R(0.6, 1.1)], size, life);
        };
        for (let k = 0; k < (big ? 40 : 14); k++) sheet(1, R(0.006, 0.018), 2, 0.66);
        for (let k = 0; k < (big ? 18 : 5); k++) sheet(2, R(0.05, 0.10), 1.1, 0.6);
      }
    });
    this.wasOut = out;

    if (!leap) this.hit = {};

    // the second plume, as the water closes over the whale
    const pl = this.plume;
    if (pl && this.clock > pl.from) {
      if (!pl.owed) this.water.ripple(pl.x, pl.y, this.clock, 0.6);
      pl.owed += dt * 260;
      for (; pl.owed >= 1; pl.owed--) {
        const a = R(0, 6.283), s = R(0, 0.09), at = [pl.x + Math.cos(a) * 0.03, pl.y + Math.sin(a) * 0.03, zs + 0.004];
        if (R() < 0.75) d.add(1, at, [Math.cos(a) * s, Math.sin(a) * s, R(0.25, 0.62)], R(0.005, 0.013), 2);
        else d.add(2, at, [Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6, R(0.2, 0.48)], R(0.03, 0.055), 0.9);
      }
      pl.owed += 1e-6;
      if (this.clock > pl.from + 0.2) this.plume = null;
    }

    // while the whale stands on its tail, the water churns where the body goes through the surface
    if (leap && out[0] && !out[5]) {
      let q = 0.95; while (q > 0.02 && w.point(q, 0, p).z < zs) q -= 0.025;
      const x = p.x, y = p.y;
      if (this.clock > this.nextRing) { this.water.ripple(x, y, this.clock, 0.22); this.nextRing = this.clock + 0.5; }
      this.owedChurn += dt * 42;
      for (; this.owedChurn >= 1; this.owedChurn--) {
        const a = R(0, 6.283), s = R(0.05, 0.2), c = Math.cos(a), n = Math.sin(a);
        if (R() < 0.7) d.add(1, [x + c * 0.045, y + n * 0.045, zs + 0.004], [c * s, n * s, R(0.12, 0.36)], R(0.004, 0.012), 1.5);
        else d.add(2, [x + c * 0.05, y + n * 0.05, zs + 0.004], [c * s * 0.6, n * s * 0.6, R(0.06, 0.2)], R(0.03, 0.055), 0.7);
      }
    }

    // water running off the body while it is in the air
    if (leap && pose.position[2] > zs) {
      this.owed += dt * 36;
      for (; this.owed >= 1; this.owed--) {
        w.point(R(0.05, 0.97), R(0, 6.283), p);
        if (p.z > zs + 0.02) d.add(1, [p.x, p.y, p.z], [v[0] * 0.7 + R(-0.03, 0.03), v[1] * 0.7 + R(-0.03, 0.03), v[2] * 0.75 - R(0, 0.06)], R(0.004, 0.010), 2);
      }
    }

    // a few bubbles underwater; more while appearing and just after the splash
    if (pose.position[2] < zs) {
      this.owedBubbles += dt * (this.time < START ? 9 : leap ? 10 : 2.2);
      for (; this.owedBubbles >= 1; this.owedBubbles--) {
        w.point(R(0.05, 0.6), R(-1.2, 1.2), p);
        if (p.z < zs - 0.03) d.add(0, [p.x, p.y, Math.max(0.01, p.z)], [v[0] * 0.3 + R(-0.02, 0.02), v[1] * 0.3 + R(-0.02, 0.02), R(0.02, 0.08)], R(0.007, 0.018), R(1.6, 3.2));
      }
    }
  }
}

// The engine calls this once, and gets the scene back.
export const load = async onProgress => new WhaleShow(await Whale.load(S.files.model, onProgress));
