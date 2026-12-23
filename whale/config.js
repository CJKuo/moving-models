// ============================================================
//  WHALE SETTINGS: everything you might want to change is in here.
//  Distances: 1.0 = the width of the tag (3.25 in).
//  Times: seconds.  Angles: degrees.
// ============================================================
export default {
  thing: 'the whale',
  files: { model: 'whale.glb', tracking: 'targets.mind', art: 'target.png' },
  lightArt: true,              // target.png is light lines on a dark background

  // Wording. More lines you can replace are listed in engine/v1/defaults.js.
  text: {
    start: 'Tap to meet the whale',
    hint: 'Turn the tag over and point your camera at the whale',
    loading: 'Waking the whale…',
  },

  // Camera and tracking. Empty = the standard ones in engine/v1/defaults.js.
  camera: {},

  // --- sizes and heights above the tag ---
  whaleLength: 0.6,
  swimHeight: 0.25,      // whale's center while cruising
  surfaceHeight: 0.5,    // the water surface
  breachHeight: 0.69,    // whale's center at the top of the leap. Above about 0.72 the tail leaves the water
  waterRadius: 0.8,

  // --- the swim path: an oval ---
  ovalHalfWidth: 0.45,
  ovalHalfDepth: 0.30,
  drift: 0.022,          // gentle rise and fall
  swimLaps: 0.5,         // laps before the breach. Must be 0.5, 1.5, 2.5 ...
  diveSwimLaps: 0.3,     // laps between the breach and the tail-up dive (0.1 to 0.4)

  // --- timeline ---
  time: { appear: 2, swim: 11, charge: 2, breach: 2.75, splash: 2.25,
    surface: 4.2, tailUp: 3.2, away: 3.8 },      // the tail-up dive

  // --- the leap ---
  leapAngle: 64,         // nose-up angle when leaving the water (50 to 70)
  topAngle: 57,          // nose-up angle at the top, before it topples over
  leapRoll: 115,         // how far it rolls over (90 to 140)
  hang: 2.6,             // 2 = plain fall under gravity, higher = longer pause at the top (up to about 3.5)
  fallArch: 60,          // how far the back arches as it falls (head to tail)
  leapForwardSpeed: 0.2,

  // --- hitting the water ---
  waterGrip: 0.09,       // seconds the water takes to stop the fall. Lower = harder slap
  sinkSpeed: 0.14,       // how fast it sinks after that
  rollOn: 13,            // how much further it rolls after landing
  finFlare: 0.5,         // how far the fins are pushed open by the impact (0 to 1)
  plumeDelay: 0.5,       // seconds until the second, smaller plume

  // --- coming up for air, then the tail-up dive ---
  surfaceDepth: 0.04,    // how far the whale's center stays below the surface while it breathes
  humpArch: 46,          // how far the back rounds as it starts down
  diveAngle: 68,         // nose-down angle with the tail in the air
  tailLift: 0.375,       // whale's center when the tail is highest. Higher = more tail showing
  blowHeight: 0.8,       // strength of the breath

  // --- body motion ---
  tailBeat: 2.5,         // seconds per beat while cruising
  chargeBeat: 1.25,      // seconds per beat during the charge
  tailSwing: 0.34,       // size of the tail stroke
  flukeSwing: 0.38,      // extra bend of the flukes
  finSpread: 48,         // how far the side fins open in the breach

  finTuck: 42,           // how far they fold back along the body during the hang

  // --- water ---
  dropGravity: 0.75,     // lower = droplets hang longer
  maxParticles: 300,
};
