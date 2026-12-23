// The base for every model's scene. The preview and the AR page both drive it,
// so they always show the same animation.
//
// A model extends this and sets:   duration, stages, actionLabel (or actions)
// and writes:                      animate(dt), canTrigger, trigger(), reset()
//
// Axes: X right, Y up along the tag, Z out of the tag toward the viewer. 1.0 = tag width.
import * as THREE from './vendor/three.module.min.js';
import { Water } from './water.js';
import { Particles } from './particles.js';

export class Show {
  constructor({ surfaceHeight, waterRadius, maxParticles, dropGravity }) {
    this.root = new THREE.Group();
    this.water = new Water({ height: surfaceHeight, radius: waterRadius });
    this.drops = new Particles({ max: maxParticles, surface: surfaceHeight, gravity: dropGravity });
    this.root.add(this.water.mesh, this.drops.mesh);

    // soft light from above the tag, a little blue from below
    const sky = new THREE.HemisphereLight(0xf4fbff, 0x4a90b8, 2.4); sky.position.set(0, 0, 1);
    const sun = new THREE.DirectionalLight(0xfff6e8, 2.1); sun.position.set(-0.5, 0.45, 1.6);
    const fill = new THREE.DirectionalLight(0x4fb0e6, 0.8); fill.position.set(0.4, -0.6, -1);
    this.root.add(sky, sun, sun.target, fill, fill.target);

    this.time = 0;         // where we are on the timeline
    this.clock = 0;        // total time, never jumps back
    this.duration = 10;
    this.stages = [['Start', 0]];     // [name, start time], shown under the preview slider
    this.actionLabel = 'Play action';
  }

  // Buttons in the camera view and the preview. A model with several actions can set its own list.
  get actions() { return this._actions || [{ label: this.actionLabel, ready: () => this.canTrigger, run: () => this.trigger() }]; }
  set actions(list) { this._actions = list; }

  // --- a model replaces these ---
  animate(dt) {}
  get canTrigger() { return false; }
  trigger() { return false; }          // a tap. Return true if something started
  reset() { this.seed = 7; this.drops.clear(); this.water.clear(); }

  // Repeatable random numbers, so the slider always shows the same splash.
  rand(a = 0, b = 1) { this.seed = (this.seed * 16807) % 2147483647; return a + (b - a) * this.seed / 2147483647; }

  // Jump to a time. Replays the last few seconds so the splash is right too.
  seek(t) {
    this.reset();
    this.time = Math.max(0, t - 3.5);
    this.clock = this.time;
    const n = Math.ceil((t - this.time) * 60);
    for (let i = 0, dt = (t - this.time) / n; i < n; i++) this.step(dt);
    if (!n) this.step(0);
  }

  update(dt) {
    dt = Math.min(dt, 0.1);
    const n = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < n; i++) this.step(dt / n);
  }

  step(dt) {
    this.clock += dt; this.time += dt;
    this.animate(dt);
    this.water.uniforms.uTime.value = this.clock;
    this.drops.step(dt, this.clock);
  }

  setPixelHeight(px) { this.drops.uniforms.uPx.value = px / 2; }
}
