// ============================================================
//  SETTINGS for this model.
//  Distances: 1.0 = the width of the tag.  Times: seconds.
// ============================================================
export default {
  thing: 'the boat',           // used in messages, as in "To see the boat, allow camera access"
  files: { model: 'model.glb', tracking: 'targets.mind', art: 'target.png' },
  lightArt: false,             // true if target.png is light lines on a dark background

  // Wording. More lines you can replace are listed in engine/v1/defaults.js.
  text: {
    start: 'Tap to meet the boat',
    hint: 'Point your camera at the engraving',
    loading: 'Launching the boat…',
  },

  // Camera and tracking. Empty = the standard ones in engine/v1/defaults.js.
  camera: {},

  // --- size and place ---
  modelLength: 0.45,
  floatHeight: 0.06,           // middle of the model above the water
  turnModel: 0,                // degrees. Change this if the model faces the wrong way

  // --- movement ---
  circleSize: 0.25,
  time: { appear: 1.5, sail: 10 },
  hopHeight: 0.3,
  hopTime: 1.2,

  // --- water ---
  surfaceHeight: 0.3,
  waterRadius: 0.7,
  maxParticles: 150,
  dropGravity: 0.75,
};
