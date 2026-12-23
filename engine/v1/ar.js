// The camera page: start screen, camera, tracking, and friendly messages.
import { CAMERA, wording } from './defaults.js';

const $ = id => document.getElementById(id);
const fail = (text, cause) => Object.assign(new Error(text), { friendly: text, cause });
let S, TEXT;       // camera settings and wording for this model

function supported() {
  if (!navigator.mediaDevices?.getUserMedia || !window.Worker || !window.WebAssembly) return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

async function openCamera() {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'environment', width: { ideal: S.cameraWidth }, height: { ideal: S.cameraHeight } },
    });
  } catch (e) {
    const text = { NotAllowedError: TEXT.blocked, SecurityError: TEXT.blocked, NotFoundError: TEXT.noCamera, NotReadableError: TEXT.busy, AbortError: TEXT.busy }[e?.name];
    throw fail(text || TEXT.failed, e);
  }
}

export function startAR(config, loadAnimation) {
  S = { ...CAMERA, ...config.camera };
  TEXT = wording(config);
  $('start-line').textContent = TEXT.start;
  $('start-button').textContent = TEXT.button;
  $('hint-text').textContent = TEXT.hint;
  $('start').hidden = false;

  const problem = (text, retry = true) => {
    $('start').hidden = true; $('hint').hidden = true; $('progress').hidden = true; $('actions').hidden = true;
    $('problem-text').textContent = text; $('problem-button').textContent = TEXT.retry;
    $('problem-button').hidden = !retry; $('problem').hidden = false;
  };
  $('problem-button').onclick = () => location.reload();
  if (!supported()) return problem(TEXT.unsupported, false);

  // Start downloading straight away, so it is often ready by the time they tap.
  let done = 0;
  const parts = { model: 0, tracker: 0, ready: 0 };
  const progress = () => {
    done = Math.max(done, Math.min(1, parts.model * 0.55 + parts.tracker * 0.35 + parts.ready * 0.1));
    $('bar').value = done; $('progress-text').textContent = `${TEXT.loading} ${Math.round(done * 100)}%`;
  };
  const loading = Promise.all([
    loadAnimation().then(a => a.load(e => { if (e.lengthComputable) { parts.model = Math.min(1, e.loaded / e.total); progress(); } }))
      .then(show => { parts.model = 1; progress(); return show; }),
    import('./vendor/mindar-image-three.prod.js').then(m => { parts.tracker += 0.8; progress(); return m; }),
    fetch(config.files.tracking).then(r => { if (!r.ok) throw new Error(config.files.tracking + ' ' + r.status); return r.blob(); })
      .then(b => { parts.tracker += 0.2; progress(); return URL.createObjectURL(b); }),
  ]);
  loading.catch(() => {});       // reported after the tap

  $('start-button').onclick = async () => {
    $('start').hidden = true; $('progress').hidden = false; progress();
    let stream;
    try {
      stream = await openCamera();                      // must come first: it needs the tap
      const [show, { MindARThree }, target] = await loading;
      await run(show, MindARThree, target, stream, problem);
      parts.ready = 1; progress();
      $('progress').hidden = true;
    } catch (e) {
      console.error(e.cause || e);
      stream?.getTracks().forEach(t => t.stop());
      problem(e.friendly || TEXT.failed);
    }
  };
}

async function run(show, MindARThree, target, stream, problem) {
  const THREE = await import('./vendor/three.module.min.js');
  const mind = new MindARThree({
    container: $('view'), imageTargetSrc: target, maxTrack: 1,
    uiLoading: 'no', uiScanning: 'no', uiError: 'no',
    filterMinCF: S.jitterFilter, filterBeta: S.jitterSpeed, warmupTolerance: 3, missTolerance: 5,
  });
  const { renderer, scene, camera } = mind;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));

  // Use the camera we already opened. (MindAR's own version hides the reason for any error.)
  mind._startVideo = () => new Promise((resolve, reject) => {
    const video = mind.video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.autoplay = true;
    video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
    Object.assign(video.style, { position: 'absolute', top: '0', left: '0', zIndex: '-2' });
    $('view').append(video);
    video.onloadeddata = () => { video.width = video.videoWidth; video.height = video.videoHeight; resolve(); };
    video.onerror = reject;
    video.srcObject = stream;
    video.play().catch(() => {});
  });

  // The model sits in its own group rather than in MindAR's anchor, because MindAR
  // hides the anchor the moment tracking drops and we want to hold, then fade.
  const anchor = mind.addAnchor(0), stage = new THREE.Group();
  stage.visible = false; stage.add(show.root); scene.add(stage);
  const goal = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
  let tracked = false, lostFor = Infinity, alpha = 0;
  anchor.onTargetFound = () => { tracked = true; $('hint').hidden = true; };
  anchor.onTargetLost = () => { tracked = false; lostFor = 0; };

  // One button per action. If the model is busy, the button stays lit and the action
  // runs as soon as it can. Pressing a lit button cancels it.
  let waiting = null;
  const buttons = show.actions.map(action => {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { waiting = waiting === action ? null : action; };
    $('actions').append(b);
    return [b, action];
  });

  await mind.start();
  $('hint').hidden = false;

  const canvas = renderer.domElement;
  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if (tracked) {
      lostFor = 0;
      anchor.group.matrix.decompose(goal.p, goal.q, goal.s);
      // glide to each new camera result, so motion between results looks even
      const k = alpha <= 0 ? 1 : 1 - Math.exp(-dt * 22);
      stage.position.lerp(goal.p, k); stage.quaternion.slerp(goal.q, k); stage.scale.lerp(goal.s, k);
      alpha = Math.min(1, alpha + dt / S.fadeSeconds);
    } else {
      lostFor += dt;
      if (lostFor > S.holdSeconds) {
        alpha = Math.max(0, alpha - dt / S.fadeSeconds);
        if (alpha === 0) $('hint').hidden = false;
      }
    }
    stage.visible = alpha > 0;
    $('actions').hidden = alpha <= 0;
    for (const [b, action] of buttons) b.setAttribute('aria-pressed', waiting === action);
    canvas.style.opacity = alpha;
    if (alpha > 0) {                       // the timeline waits while the model is hidden
      if (waiting?.ready() && waiting.run()) waiting = null;
      show.update(dt);
      show.setPixelHeight(canvas.height);
    }
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(frame);

  $('view').addEventListener('pointerdown', () => { if (alpha > 0) show.trigger(); });
  addEventListener('orientationchange', () => setTimeout(() => mind.resize(), 400));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); mind.video.play().catch(() => {}); } });
  stream.getVideoTracks()[0].addEventListener('ended', () => { renderer.setAnimationLoop(null); mind.controller.stopProcessVideo(); problem(TEXT.stopped); });
  window.arPage = { mind, show, stage, state: () => ({ tracked, alpha, time: show.time }) };   // for testing
}
