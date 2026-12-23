// The water surface, with ripples and foam.
import * as THREE from './vendor/three.module.min.js';

const RINGS = 8;

export class Water {
  constructor({ height, radius }) {
    this.ripples = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0)); // x, y, start, strength
    this.next = 0;
    this.uniforms = { uTime: { value: 0 }, uRipples: { value: this.ripples }, uR: { value: radius }, uShow: { value: 1 } };
    const geo = new THREE.RingGeometry(0.0001, radius, 200, 64);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        uniform float uTime; uniform vec4 uRipples[${RINGS}];
        varying vec2 vP; varying vec3 vN, vView;
        float height(vec2 p) {
          float h = 0.0035 * sin(p.x * 11.0 + uTime * 1.1) + 0.003 * sin(p.y * 14.0 - uTime * 0.9 + p.x * 5.0)
                  + 0.002 * sin((p.x - p.y) * 21.0 + uTime * 1.6);
          for (int i = 0; i < ${RINGS}; i++) {
            float age = uTime - uRipples[i].z;
            if (age < 0.0 || age > 5.0) continue;
            float d = distance(p, uRipples[i].xy), front = age * 0.24;
            float pack = exp(-pow((d - front) * 9.0, 2.0)) * exp(-age * 0.85);
            h += uRipples[i].w * 0.018 * pack * cos((d - front) * 34.0) * smoothstep(0.0, 0.15, age);
          }
          return h;
        }
        void main() {
          vP = position.xy;
          float e = 0.006, h = height(vP);
          vN = normalize(normalMatrix * vec3((h - height(vP + vec2(e, 0.0))) / e, (h - height(vP + vec2(0.0, e))) / e, 1.0));
          vec4 mv = modelViewMatrix * vec4(position.xy, h, 1.0);
          vView = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uR, uShow; uniform vec4 uRipples[${RINGS}];
        varying vec2 vP; varying vec3 vN, vView;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec3 N = normalize(vN), V = normalize(vView);
          if (dot(N, V) < 0.0) N = -N;
          float edge = 1.0 - smoothstep(0.55, 1.0, length(vP) / uR);
          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          vec3 Ls = normalize((viewMatrix * vec4(0.35, 0.9, -0.45, 0.0)).xyz);
          float spec = pow(max(dot(N, normalize(Ls + V)), 0.0), 140.0);
          float slope = 1.0 - max(dot(N, V), 0.0);
          vec3 col = mix(vec3(0.10, 0.46, 0.60), vec3(0.72, 0.90, 0.96), clamp(fres * 1.3, 0.0, 1.0));
          float a = 0.20 + 0.32 * fres;
          col = mix(col, vec3(1.0), spec); a += spec * 0.6;

          float foam = 0.0, n = noise(vP * 46.0) * 0.6 + noise(vP * 105.0 + 7.0) * 0.4;
          for (int i = 0; i < ${RINGS}; i++) {
            float age = uTime - uRipples[i].z, k = uRipples[i].w;
            if (age < 0.0 || age > 3.5) continue;
            vec2 q = vP - uRipples[i].xy;
            float d = length(q) + (noise(vP * 13.0 + float(i) * 9.0) - 0.5) * 0.05;
            float r = (0.05 + 0.15 * (1.0 - exp(-age * 2.0)) + 0.02 * age) * (0.45 + 0.65 * k);
            float ring = exp(-pow((d - r) / (0.028 + 0.012 * age), 2.0));
            float fill = (1.0 - smoothstep(r * 0.6, r, d)) * exp(-age * 1.5) * 0.8;
            float life = smoothstep(0.0, 0.12, age) * exp(-age * 0.6) * (1.0 - smoothstep(2.4, 3.5, age));
            foam += (ring + fill) * life * min(1.0, k + 0.15);
          }
          foam = smoothstep(0.16, 0.55, foam * (0.45 + 1.1 * n));
          col = mix(col, vec3(0.97, 0.99, 1.0), foam);
          a = mix(a, 0.92, foam);
          gl_FragColor = vec4(col, a * edge * uShow);
        }`,
    }));
    this.mesh.position.z = height;
    this.mesh.renderOrder = 3;
  }
  ripple(x, y, time, strength) { this.ripples[this.next].set(x, y, time, strength); this.next = (this.next + 1) % RINGS; }
  clear() { this.ripples.forEach(r => r.set(0, 0, -99, 0)); }
}
