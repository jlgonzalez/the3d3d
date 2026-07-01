import * as THREE from 'three';
import { buildTrack } from './track.js';
import { Ship } from './ship.js';
import { Controls } from './controls.js';
import { StereoRig } from './stereo.js';
import { Hud, showFinish, hideFinish } from './hud.js';
import { GameAudio } from './audio.js';

const BEST_TIME_KEY = 'vertigo3d-best-time';

const canvas = document.getElementById('stereo-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05010f);
scene.fog = new THREE.FogExp2(0x05010f, 0.012);

scene.add(new THREE.AmbientLight(0x8899ff, 0.5));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(30, 60, 20);
scene.add(sun);

// Starfield backdrop
{
  const starGeo = new THREE.BufferGeometry();
  const count = 800;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 180 + Math.random() * 120;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xaad4ff, size: 1.4, sizeAttenuation: true });
  scene.add(new THREE.Points(starGeo, starMat));
}

const track = buildTrack(scene);
const ship = new Ship(scene, track);

const stereoRig = new StereoRig(renderer);
stereoRig.convergenceDistance = 11;

const controls = new Controls(canvas);
const hud = new Hud();
const audio = new GameAudio();

// --- Chase camera rig (position/orientation the two eyes are derived from) ---
// The camera rides the same spline as the ship (offset behind/ahead by arc
// length) rather than extrapolating in a straight line from the ship's
// position — a straight-line offset drifts off the tunnel's curved path and
// can point the camera away from the ship entirely on tight bends.
const CHASE_ARC = 9;
const LOOK_AHEAD_ARC = 7;
const CHASE_HEIGHT = 2.6;
const camPos = new THREE.Vector3();
const camQuat = new THREE.Quaternion();
const _lookMatrix = new THREE.Matrix4();
const _desiredQuat = new THREE.Quaternion();
let camInit = false;

function updateChaseCamera(dt) {
  const camT = ship.t - CHASE_ARC / track.length;
  const camFrame = track.getFrameAt(camT);
  const desiredPos = track.getPointAt(camT)
    .add(camFrame.normal.clone().multiplyScalar(ship.offsetU * 0.3))
    .add(camFrame.binormal.clone().multiplyScalar(ship.offsetV * 0.3 + CHASE_HEIGHT));

  const lookT = ship.t + LOOK_AHEAD_ARC / track.length;
  const lookFrame = track.getFrameAt(lookT);
  const lookTarget = track.getPointAt(lookT)
    .add(lookFrame.normal.clone().multiplyScalar(ship.offsetU * 0.3))
    .add(lookFrame.binormal.clone().multiplyScalar(ship.offsetV * 0.3));

  // Matrix4.lookAt uses the camera convention (-Z toward target), unlike
  // Object3D.lookAt which points +Z at the target for regular meshes.
  _lookMatrix.lookAt(desiredPos, lookTarget, camFrame.binormal);
  _desiredQuat.setFromRotationMatrix(_lookMatrix);

  if (!camInit) {
    camPos.copy(desiredPos);
    camQuat.copy(_desiredQuat);
    camInit = true;
  } else {
    const posF = 1 - Math.exp(-14 * dt);
    const rotF = 1 - Math.exp(-10 * dt);
    camPos.lerp(desiredPos, posF);
    camQuat.slerp(_desiredQuat, rotF);
  }

  stereoRig.updateFromBase(camPos, camQuat);
}

// --- Resize / orientation handling ---
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  stereoRig.resize(w, h);

  const rotateOverlay = document.getElementById('rotate-overlay');
  rotateOverlay.classList.toggle('active', h > w);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

// --- Menu wiring ---
const menuOverlay = document.getElementById('menu-overlay');
const finishOverlay = document.getElementById('finish-overlay');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const sepSlider = document.getElementById('sep-slider');
const swapBtn = document.getElementById('swap-eyes-btn');
const muteBtn = document.getElementById('mute-btn');
const pauseBtn = document.getElementById('pause-btn');
const bestTimeLabel = document.getElementById('best-time-label');

stereoRig.setEyeSeparationLevel(Number(sepSlider.value));
sepSlider.addEventListener('input', () => stereoRig.setEyeSeparationLevel(Number(sepSlider.value)));

let eyesSwapped = false;
swapBtn.addEventListener('click', () => {
  eyesSwapped = !eyesSwapped;
  stereoRig.swapEyes = eyesSwapped;
  swapBtn.classList.toggle('active', eyesSwapped);
});

let muted = false;
muteBtn.addEventListener('click', () => {
  muted = !muted;
  audio.setMuted(muted);
  muteBtn.textContent = muted ? '🔇 Sonido' : '🔊 Sonido';
  muteBtn.classList.toggle('active', muted);
});

function loadBestTime() {
  const v = localStorage.getItem(BEST_TIME_KEY);
  return v ? parseFloat(v) : null;
}
function saveBestTimeIfBetter(t) {
  const best = loadBestTime();
  if (best === null || t < best) {
    localStorage.setItem(BEST_TIME_KEY, String(t));
    return t;
  }
  return best;
}
function refreshBestTimeLabel() {
  const best = loadBestTime();
  bestTimeLabel.textContent = best ? `Mejor tiempo: ${best.toFixed(1)}s` : '';
}
refreshBestTimeLabel();

let running = false;
let paused = false;

function resetRace() {
  ship.t = 0;
  ship.offsetU = 0;
  ship.offsetV = 0;
  ship.speed = 14;
  ship.boostTimer = 0;
  ship.crashTimer = 0;
  ship.energy = 100;
  ship.lap = 0;
  ship.finished = false;
  ship.lapTimes = [];
  ship.raceTime = 0;
  camInit = false;
}

function beginGame() {
  resetRace();
  menuOverlay.classList.add('hidden');
  hideFinish();
  pauseBtn.classList.remove('hidden');
  running = true;
  paused = false;
  audio.start();

  const fsTarget = document.documentElement;
  if (fsTarget.requestFullscreen) {
    fsTarget.requestFullscreen().catch(() => {});
  }
  const orient = screen.orientation;
  if (orient && orient.lock) {
    orient.lock('landscape').catch(() => {});
  }
}

startBtn.addEventListener('click', beginGame);
restartBtn.addEventListener('click', beginGame);

pauseBtn.addEventListener('click', () => {
  paused = !paused;
  pauseBtn.textContent = paused ? '▶' : '⏸';
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) paused = true;
});

// --- Game loop ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (running && !paused) {
    const input = controls.update();
    const events = ship.update(dt, input);

    if (events.boost) { audio.boost(); hud.triggerBoostFlash(); }
    if (events.crash) { audio.crash(); hud.triggerCrashFlash(); }
    if (events.lap && !events.finish) audio.lap();
    if (events.finish) {
      audio.finish();
      const best = saveBestTimeIfBetter(ship.raceTime);
      showFinish(ship, best);
      refreshBestTimeLabel();
      running = false;
      pauseBtn.classList.add('hidden');
    }

    audio.updateEngine(Math.min(1, ship.speed / 55));
    updateChaseCamera(dt);
    hud.update(ship, dt);
  }

  stereoRig.render(scene);
}

animate();
