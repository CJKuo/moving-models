// Bubbles, droplets and mist.
import * as THREE from './vendor/three.module.min.js';

// One fixed pool, reused forever. Kinds: 0 bubble, 1 droplet, 2 mist.
export class Particles {
  // max: pool size. surface: height of the water. gravity: for droplets and mist.
  constructor({ max = 300, surface, gravity = 0.75 }) {
    const n = this.n = max;
    this.surface = surface; this.gravity = gravity;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
    this.look = new Float32Array(n * 3);            // size, opacity, kind
    this.life = new Float32Array(n); this.age = new Float32Array(n); this.size = new Float32Array(n);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aLook', new THREE.BufferAttribute(this.look, 3).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { uPx: { value: 800 }, uShow: { value: 1 } };
    this.mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec3 aLook; uniform float uPx; varying float vA, vK;
        void main() {
          vA = aLook.y; vK = aLook.z;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aLook.y <= 0.0 ? 0.0 : aLook.x * length(modelViewMatrix[0].xyz) * uPx * projectionMatrix[1][1] / gl_Position.w;
        }`,
      fragmentShader: /* glsl */`
        varying float vA, vK; uniform float uShow;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
          if (r > 1.0 || vA <= 0.0) discard;
          vec3 c; float a;
          if (vK < 0.5) {            // bubble: a bright rim and a highlight
            float rim = smoothstep(0.55, 0.9, r) * (1.0 - smoothstep(0.92, 1.0, r));
            float hi = 1.0 - smoothstep(0.0, 0.28, length(q - vec2(-0.35, -0.38)));
            c = mix(vec3(0.35, 0.70, 0.82), vec3(1.0), hi); a = 0.12 + rim * 0.7 + hi * 0.8;
          } else if (vK < 1.5) {     // droplet
            c = mix(vec3(1.0), vec3(0.50, 0.76, 0.87), smoothstep(0.25, 0.95, length(q - vec2(-0.15, -0.2))));
            a = 1.0 - smoothstep(0.75, 1.0, r);
          } else {                   // mist
            c = vec3(0.93, 0.97, 1.0); a = pow(1.0 - r, 1.5) * 0.55;
          }
          gl_FragColor = vec4(c, a * vA * uShow);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  add(kind, p, v, size, life) {
    const i = this.cursor; this.cursor = (i + 1) % this.n;
    this.pos.set(p, i * 3); this.vel.set(v, i * 3);
    this.size[i] = size; this.life[i] = life; this.age[i] = 0; this.look[i * 3 + 2] = kind;
  }

  step(dt, time) {
    const { pos, vel, look, life, age, size } = this, zs = this.surface;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) { look[i * 3 + 1] = 0; continue; }
      age[i] += dt;
      const j = i * 3, kind = look[j + 2], f = age[i] / life[i];
      if (f >= 1) { life[i] = 0; look[j + 1] = 0; continue; }
      if (kind === 0) {
        vel[j + 2] += (0.11 - vel[j + 2]) * dt * 2;
        pos[j] += (vel[j] + 0.012 * Math.sin(time * 4 + i)) * dt; pos[j + 1] += (vel[j + 1] + 0.012 * Math.cos(time * 3.4 + i * 2)) * dt;
        vel[j] *= 1 - dt; vel[j + 1] *= 1 - dt;
        if (pos[j + 2] > zs) life[i] = 0;
      } else {
        vel[j + 2] -= this.gravity * (kind === 2 ? 0.7 : 1) * dt;
        const drag = kind === 2 ? 1 - 1.6 * dt : 1;
        vel[j] *= drag; vel[j + 1] *= drag; vel[j + 2] *= drag;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt;
        if (pos[j + 2] < zs && vel[j + 2] < 0) life[i] = 0;
      }
      pos[j + 2] += vel[j + 2] * dt;
      look[j] = size[i] * (kind === 2 ? 0.6 + 1.4 * f : 1);
      look[j + 1] = life[i] <= 0 ? 0 : Math.min(1, f * 12) * (1 - Math.max(0, (f - 0.7) / 0.3));
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aLook.needsUpdate = true;
  }
  clear() { this.life.fill(0); for (let i = 0; i < this.n; i++) this.look[i * 3 + 1] = 0; }
}
