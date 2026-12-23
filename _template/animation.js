// How this model moves. It is a small working example: a boat sails in a circle
// and hops when tapped. Change animate() to make your own.
//
// Axes: X right, Y up along the tag, Z out of the tag toward the viewer.
import { THREE, Show, loadModel, fitModel, pointsOf, makeShadow, smooth, TAU, RAD } from '../engine/v1/index.js';
import S from './config.js';

const START = S.time.appear, END = START + S.time.sail;

class ModelShow extends Show {
  constructor(scene) {
    super(S);
    const fitted = fitModel(scene);                 // centered, 1 unit long
    fitted.rotation.y = S.turnModel * RAD;
    this.shadow = makeShadow(pointsOf(fitted));
    const upright = new THREE.Group();              // most files use Y as up; the tag uses Z
    upright.rotation.x = Math.PI / 2;
    upright.add(fitted);
    this.model = new THREE.Group();
    this.model.add(upright);
    this.root.add(this.shadow, this.model);

    this.duration = END;
    this.stages = [['Appear', 0], ['Sail', START]];
    this.actionLabel = 'Hop now';
    this.reset();
  }

  // Put everything back to the beginning. Called when the slider moves.
  reset() { super.reset(); this.hopFrom = null; }

  // A tap on the screen, or the preview button.
  get canTrigger() { return this.time >= START && this.hopFrom === null; }
  trigger() {
    if (!this.canTrigger) return false;
    this.hopFrom = this.clock;
    return true;
  }

  // Called for every small step of time.
  // this.time = place on the timeline, this.clock = total time (use it for endless motion).
  animate(dt) {
    if (this.time >= END) this.time -= END - START;               // loop, without "Appear"
    const grow = smooth(0, START, this.time);
    const angle = (this.time - START) / S.time.sail * TAU;        // one full circle per loop

    let hop = 0;
    if (this.hopFrom !== null) {
      const f = (this.clock - this.hopFrom) / S.hopTime;
      hop = Math.max(0, 4 * f * (1 - f)) * S.hopHeight;
      if (f >= 1) { this.hopFrom = null; this.splash(); }
    }

    const m = this.model;
    m.position.set(Math.cos(angle) * S.circleSize, Math.sin(angle) * S.circleSize * 0.7,
      (S.surfaceHeight + S.floatHeight) * grow + hop + 0.006 * Math.sin(this.clock * 1.8));
    m.rotation.set(0.05 * Math.sin(this.clock * 1.3), 0.06 * Math.sin(this.clock * 1.7), angle + Math.PI / 2);
    m.scale.setScalar(S.modelLength * Math.max(0.01, grow));

    this.shadow.position.set(m.position.x, m.position.y, 0.003);
    this.shadow.rotation.z = m.rotation.z;
    this.shadow.scale.setScalar(m.scale.x * 1.2);
    this.shadow.material.opacity = 0.35 * grow;
    this.water.uniforms.uShow.value = grow;
  }

  // Droplets and a ring of foam where the model lands.
  // drops.add(kind, position, velocity, size, seconds): kind 0 bubble, 1 droplet, 2 mist
  splash() {
    const { x, y } = this.model.position, z = S.surfaceHeight + 0.004;
    this.water.ripple(x, y, this.clock, 0.8);
    for (let i = 0; i < 60; i++) {
      const a = this.rand(0, TAU), s = this.rand(0.1, 0.4);
      this.drops.add(1, [x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1, z], [Math.cos(a) * s, Math.sin(a) * s, this.rand(0.15, 0.5)], this.rand(0.006, 0.016), 2);
    }
  }
}

// The engine calls this once, and gets the scene back.
export const load = async onProgress => new ModelShow((await loadModel(S.files.model, onProgress)).scene);
