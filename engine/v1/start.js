// The first thing a model page runs. Shows the camera page, or the preview if the
// address ends in ?preview=1. Kept small so the start screen appears at once.
const PAGE = /* html */`
<div id="message" role="status">Loading…</div>
<div id="panel" hidden>
  <div id="row"><button id="pause">Pause</button><span id="clock"></span></div>
  <input id="time" type="range" min="0" max="20" step="0.01" value="0" aria-label="Timeline">
  <div id="stages"></div>
</div>
<div id="view"></div>
<div id="start" class="screen" hidden><img alt=""><p id="start-line"></p><button id="start-button"></button></div>
<div id="progress" class="screen" hidden role="status"><p id="progress-text"></p><progress id="bar" max="1" value="0"></progress></div>
<div id="hint" hidden><i></i><span id="hint-text" role="status"></span></div>
<div id="actions" hidden></div>
<div id="problem" class="screen" hidden role="alert"><p id="problem-text"></p><button id="problem-button"></button></div>`;

// config: the model's config.js.  loadAnimation: () => import('./animation.js')
export function start(config, loadAnimation) {
  const preview = new URLSearchParams(location.search).get('preview') === '1';
  document.body.classList.toggle('ar', !preview);
  document.body.innerHTML = PAGE;
  const art = document.querySelector('#start img');
  art.src = config.files.art;
  art.classList.toggle('light', !!config.lightArt);

  const message = text => { const m = document.getElementById('message'); m.textContent = text; m.hidden = !text; };
  if (preview) {
    message(`Loading ${config.thing}…`);
    import('./preview.js').then(m => m.startPreview(config, loadAnimation, message))
      .catch(e => { console.error(e); message('The preview could not start. ' + e.message); });
  } else {
    message('');
    import('./ar.js').then(m => m.startAR(config, loadAnimation))
      .catch(e => { console.error(e); message('This page could not load. Check your connection, then reload it.'); });
  }
}
