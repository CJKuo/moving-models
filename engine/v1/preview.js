// Preview without a camera: add ?preview=1 to a model's address
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';

export async function startPreview(config, loadAnimation, message) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb9c6c9);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 30); camera.position.set(0.3, 1.5, 2.55);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.46, 0); controls.enableDamping = true; controls.maxDistance = 6; controls.minDistance = 0.4;

  const table = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshBasicMaterial({ color: 0xb9c6c9 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -0.006; scene.add(table);

  // The tag lies flat: its "toward the viewer" axis (Z) becomes up.
  const tag = new THREE.Group(); tag.rotation.x = -Math.PI / 2; scene.add(tag);
  const art = await new THREE.TextureLoader().loadAsync(config.files.art);
  art.colorSpace = THREE.SRGBColorSpace; art.anisotropy = 8;
  tag.add(new THREE.Mesh(new THREE.PlaneGeometry(1, art.image.height / art.image.width), new THREE.MeshBasicMaterial({ map: art })));

  const show = await (await loadAnimation()).load(e => { if (e.total) message(`Loading ${config.thing}… ${Math.round(100 * e.loaded / e.total)}%`); });
  tag.add(show.root);
  message('');

  const $ = id => document.getElementById(id);
  const slider = $('time'), pause = $('pause');
  $('panel').hidden = false; slider.max = show.duration;
  show.stages.forEach(([name, at], i) => {
    const s = document.createElement('span'); s.textContent = name;
    s.style.flex = (show.stages[i + 1]?.[1] ?? show.duration) - at; $('stages').append(s);
  });
  let playing = true;
  const setPlaying = on => { playing = on; pause.textContent = on ? 'Pause' : 'Play'; };
  pause.onclick = () => setPlaying(!playing);
  const buttons = show.actions.map(a => {
    const b = document.createElement('button');
    b.className = 'action'; b.textContent = a.label;
    b.onclick = () => { if (a.run()) setPlaying(true); };
    $('clock').before(b);
    return [b, a];
  });
  slider.oninput = () => { setPlaying(false); show.seek(+slider.value); };

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 58 : 38; camera.updateProjectionMatrix();
    show.setPixelHeight(renderer.domElement.height);
  };
  addEventListener('resize', resize); resize();

  const draw = () => {
    if (document.activeElement !== slider || playing) slider.value = show.time;
    $('clock').textContent = `${show.time.toFixed(1)} s · ${show.stages.filter(s => s[1] <= show.time).pop()[0]}`;
    for (const [b, a] of buttons) b.disabled = !a.ready();
    controls.update(); renderer.render(scene, camera);
  };
  let last = performance.now();
  renderer.setAnimationLoop(now => { const dt = (now - last) / 1000; last = now; if (playing && dt > 0) show.update(dt); draw(); });
  window.arPreview = { show, camera, controls, renderer, scene, draw, setPlaying };   // for testing
}
