// Starts the client: checks the browser, prepares the bridge, then loads the Unity build named in
// /unity/build.json (written by unity/Assets/Editor/BuildClient.cs).
import * as data from '/shared/data/index.js';
import { Bridge } from './bridge.js';
import { Controllers } from './gamepad.js';

const $ = (id) => document.getElementById(id);
const cover = $('cover');

const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const MB = 1024 * 1024;
const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;

// A problem the player can understand, with an optional second line.
class Problem extends Error {
  constructor(title, detail) {
    super(title);
    this.detail = detail;
  }
}

function progress(fraction, status, detail = '') {
  const pct = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  $('bar').firstElementChild.style.transform = `scaleX(${pct / 100})`;
  $('bar').setAttribute('aria-valuenow', pct);
  if (status) $('status').textContent = status;
  $('detail').textContent = detail;
}

function fail(err) {
  console.error(err);
  cover.classList.remove('done');
  cover.classList.add('failed');
  $('status').textContent = err instanceof Problem ? err.message : 'The game could not start.';
  $('detail').textContent = err instanceof Problem ? err.detail : 'Reload the page. If it keeps happening, try another browser.';
  $('retry').hidden = false;
}

function checkBrowser() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) {
    throw new Problem('This browser has no WebGL 2.',
      'Galebreak runs in current versions of Chrome, Edge, Firefox and Safari. If yours is one of them, switch on hardware acceleration in its settings.');
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}

async function readManifest() {
  const res = await fetch('/unity/build.json', { cache: 'no-cache' }).catch(() => null);
  if (!res) throw new Problem('No connection to the game server.', 'Check your internet connection and try again.');
  if (!res.ok) {
    throw new Problem('The game client has not been built yet.',
      'The server is running, but the folder public/unity is empty. Build the Unity project with BuildClient.Run, then reload.');
  }
  return res.json();
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Problem('The game files did not load.', 'Check your internet connection and try again.'));
    document.head.append(s);
  });
}

// Development only: ?debug=... swaps the server for a scripted one. See sandbox.js.
async function makeSandbox(bridge) {
  const what = new URLSearchParams(location.search).get('debug');
  if (!LOCAL || what === null) return null;
  const { Sandbox, showIndex } = await import('./sandbox.js');
  if (what === '') {
    showIndex(data, document.body);
    return new Promise(() => {}); // the list replaces the game
  }
  return new Sandbox(bridge, data, what);
}

// Browsers may refuse the pointer, for instance right after Escape. The game sees that by itself and asks for a
// click, but Unity leaves the refusal unhandled, which would count as a crash.
function forgiveRefusedLock(canvas) {
  const request = canvas.requestPointerLock.bind(canvas);
  canvas.requestPointerLock = (...args) => {
    const asked = request(...args);
    return asked?.catch ? asked.catch(() => {}) : asked;
  };
}

async function start() {
  progress(0, 'Checking your browser');
  checkBrowser();

  const bridge = new Bridge({
    wsUrl: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`,
    fetchImpl: window.fetch.bind(window),
    storage: window.localStorage,
    WebSocketImpl: window.WebSocket,
    page: {
      ready() {
        progress(1);
        cover.classList.add('done');
        $('game').focus();
      },
      reload: () => location.reload(),
      status: (text) => { $('status').textContent = text; },
    },
  });
  bridge.setData(data);
  bridge.sandbox = await makeSandbox(bridge);
  window.GameBridge = bridge; // looked up by unity/Assets/Plugins/WebGL/bridge.jslib

  const controllers = window.GameControllers = new Controllers(); // before Unity, which then sees them through it

  const build = await readManifest();
  await loadScript(build.loader);
  const size = build.bytes ? `${(build.bytes / MB).toFixed(0)} MB, kept by your browser for next time` : '';
  const canvas = $('game');
  forgiveRefusedLock(canvas);
  await window.createUnityInstance(canvas, {
    dataUrl: build.data,
    frameworkUrl: build.framework,
    codeUrl: build.code,
    companyName: 'Galebreak',
    productName: 'Galebreak',
    productVersion: build.version,
    matchWebGLToCanvasSize: true,
    devicePixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), // GraphicsQuality.cs draws the world at less than this, only the text gets all of it
    showBanner: (msg, type) => { if (type === 'error') fail(new Problem('The game stopped.', msg)); else console.warn(msg); },
  }, (p) => progress(p * 0.95, p < 0.9 ? 'Downloading the game' : 'Preparing the island', size));
  controllers.ready();
  canvas.addEventListener('webglcontextlost', () => fail(new Problem('The graphics driver stopped the game.', 'Reload the page to continue. A running match keeps your place for a short while.')));
}

// A phone's address bar takes a sixth of the height. The first tap hides it where the browser allows that (Android);
// on an iPhone "Add to Home Screen" does the same.
function fillScreen() {
  const page = document.documentElement;
  if (document.fullscreenElement || !page.requestFullscreen) return;
  page.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}
// (a moment later, and not when the tap opened the keyboard: the change would close it again)
if (TOUCH) $('game').addEventListener('touchend', () => setTimeout(() => /INPUT|TEXTAREA/.test(document.activeElement?.tagName) || fillScreen(), 300), { passive: true });

$('retry').addEventListener('click', () => location.reload());
document.addEventListener('contextmenu', (e) => { if (e.target === $('game')) e.preventDefault(); });
start().catch(fail);
