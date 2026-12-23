// Settings and wording every model starts with. A model's config.js can replace any of them.
export const CAMERA = {
  holdSeconds: 0.5,      // if the tag is lost, keep the model in place this long ...
  fadeSeconds: 0.4,      // ... then fade it out over this long
  cameraWidth: 960, cameraHeight: 720,   // lower these if tracking is slow
  jitterFilter: 0.001,   // MindAR filterMinCF: lower = steadier but slower to react
  jitterSpeed: 0.01,     // MindAR filterBeta: higher = keeps up better with quick movement
};

export const wording = config => {
  const it = config.thing;      // for example 'the whale'
  return {
    start: `Tap to meet ${it}`,
    button: 'Open the camera',
    hint: 'Point your camera at the engraving',
    loading: 'Loading…',
    retry: 'Try again',
    blocked: `The camera is blocked. To see ${it}, allow camera access for this page in your browser\u2019s settings, then try again.`,
    noCamera: 'No camera was found. Please open this page on a phone.',
    busy: 'Another app is using the camera. Close it, then try again.',
    unsupported: `This browser can\u2019t show ${it}. Please open this page in Safari on an iPhone, or Chrome on Android.`,
    stopped: 'The camera stopped. Tap below to start it again.',
    failed: 'Something went wrong while loading. Check your connection, then try again.',
    ...config.text,
  };
};
