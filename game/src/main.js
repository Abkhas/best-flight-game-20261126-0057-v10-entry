// main.js — EMBERLINE 10 boot, render loop, keyboard input, shot staging.
// ?shot=cover|cockpit|board|title renders one frozen frame of the flown record.
// No query: the title screen over a live attract orbit of the valley.
import * as THREE from 'three';
import { buildWorld, groundHeight } from './world.js';
import { buildTanker, poseTanker } from './aircraft.js';
import { newFlightState, stepFlight, flyRecord, aglFt, fmtTime } from './flight.js';
import { buildGauges, buildView, updateHud } from './hud.js';
import { shotCamera, overlayHtml, cockpitExtras } from './shots.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
const $ = (id) => document.getElementById(id);

// bootRenderer() — WebGL, golden-hour tone mapping, soft shadows.
function bootRenderer() {
  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(1280, 800, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

const renderer = bootRenderer();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1280 / 800, 0.5, 9000);
const world = buildWorld(scene);
const tanker = buildTanker();
scene.add(tanker.group);

// Cockpit rig: dashboard + canopy struts, shown only on the cockpit shot.
// POLISH: the old rig put a giant dark diagonal strut across the frame and a
// dark dashboard slab dominating the lower half. The struts are gone (clean
// windshield) and the dash is smaller, lower and further forward, with
// bigger, brighter lit gauge faces — it reads as instruments, not a black slab.
const cockpitRig = new THREE.Group();
{
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x2e2418, roughness: 0.7, side: THREE.DoubleSide });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 0.3), dashMat);
  dash.position.set(0, -1.25, 4.6); cockpitRig.add(dash);
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffc860, emissiveIntensity: 1.6, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20), faceMat);
    // On the panel's near side (toward the pilot), facing back at the camera.
    face.position.set(-1.0 + i * 0.4, -1.2, 4.42);
    face.rotation.y = Math.PI;
    cockpitRig.add(face);
  }
}
cockpitRig.visible = false;
scene.add(cockpitRig);

buildGauges();

const keyboard = { throttle: 0.55, bank: 0, pitch: 0 };
const live = { state: newFlightState(), events: { drops: 0, scoops: 0, scoopGrades: [], evacuees: 0, acresSaved: 0, structuresSaved: 0, dropHeights: [] }, score: 0 };
let record = null;
let mode = 'title';
let clock = 0;

function liveRecord() {
  const st = live.state;
  return {
    state: { ...st, aglFt: aglFt(st) }, events: live.events, score: live.score,
    containedPct: Math.round(100 * live.events.acresSaved / 700),
    deadlineStartSec: Math.ceil(st.t) + 252,
    snapshots: { cover: { ...st, aglFt: aglFt(st) } }, log: [],
  };
}

// applyShot(shot) — freeze the record into the HUD + camera + overlays.
function applyShot(shot) {
  mode = shot || 'title';
  // The cockpit shot reads its plane numbers from the SCOOP snapshot (the
  // scoop run), not the cover — otherwise its gauges show the cover's
  // 60 kt / 71 ft while the callout names the scoop's 118 kt target.
  const view = buildView(record, shot === '02-cockpit' ? (record.snapshots.scoop || record.state) : undefined);
  const overlay = $('overlay'), card = $('overlayCard');
  const extraHost = $('cockpitExtra');
  if (extraHost) extraHost.remove();
  if (shot === '03-board' || shot === '04-title') {
    overlay.style.display = 'block';
    card.innerHTML = overlayHtml(shot, record);
  } else {
    overlay.style.display = 'none';
  }
  if (shot === '02-cockpit') {
    const host = document.createElement('div');
    host.id = 'cockpitExtra';
    host.innerHTML = cockpitExtras(shot, view);
    $('hud').appendChild(host);
  }
  updateHud(view, shot === '03-board' ? 'board' : shot === '04-title' ? 'title' : shot === '02-cockpit' ? 'cockpit' : 'cover');
  const st = shot === '02-cockpit' ? (record.snapshots.scoop || record.state) : (record.snapshots.cover || record.state);
  poseTanker(tanker, st);
  tanker.group.visible = shot !== '02-cockpit';
  cockpitRig.visible = shot === '02-cockpit';
  if (shot === '02-cockpit') {
    cockpitRig.position.set(st.x, st.alt, st.z);
    cockpitRig.rotation.order = 'YXZ';
    cockpitRig.rotation.y = st.hdg * Math.PI / 180;
    cockpitRig.rotation.z = -st.bank * Math.PI / 180;
  }
  const cam = shotCamera(shot, record, tanker.group.position);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  document.title = 'EMBERLINE 10 — ' + shot;
  window.__shotApplied = shot;
}

// runRecord() — fly the record through the game's own input path, then stage it.
function runRecord() {
  record = flyRecord();
  return record;
}

function attractStep(dt) {
  const s = live.state;
  keyboard.bank = 0.45; keyboard.throttle = 0.6;
  keyboard.pitch = (groundHeight(s.x, s.z) + 260 - s.alt) / 60;
  keyboard.pitch = Math.max(-1, Math.min(1, keyboard.pitch));
  stepFlight(s, keyboard, dt);
  poseTanker(tanker, s);
  const hr = s.hdg * Math.PI / 180;
  camera.position.set(s.x - Math.sin(hr) * 60, s.alt + 18, s.z - Math.cos(hr) * 60);
  camera.lookAt(s.x + Math.sin(hr) * 100, s.alt - 10, s.z + Math.cos(hr) * 100);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, 0.016);
  clock += dt;
  for (const p of tanker.props) p.rotation.z += dt * 22;
  world.dropRing.rotation.z += dt * 0.4;
  world.dropRing.scale.setScalar(1 + Math.sin(clock * 2) * 0.03);
  world.flameMeshes.forEach((f, i) => { f.scale.y = 1 + Math.sin(clock * 3 + i) * 0.15; });
  world.smokeSprites.forEach((sm, i) => { sm.position.y += dt * 1.5; if (sm.position.y > 320) sm.position.y = 60; });
  tanker.smokeWisp.material.opacity = 0.35 + Math.sin(clock * 2.2) * 0.15;
  if (!SHOT) {
    attractStep(dt);
    if (live.state.t < 0.1) {
      live.state.alt = groundHeight(live.state.x, live.state.z) + 260;
      live.state.speedKt = 140; live.state.hdg = 120;
    }
  }
  renderer.render(scene, camera);
}

// Keyboard: arrows bank/turn, W/S throttle+pitch, SPACE drop, E scoop, 1/2 call.
window.addEventListener('keydown', (ev) => {
  if (ev.key === 'ArrowLeft' || ev.key === 'a') keyboard.bank = -1;
  if (ev.key === 'ArrowRight' || ev.key === 'd') keyboard.bank = 1;
  if (ev.key === 'ArrowUp' || ev.key === 'w') keyboard.throttle = Math.min(1, keyboard.throttle + 0.1);
  if (ev.key === 'ArrowDown' || ev.key === 's') keyboard.throttle = Math.max(0, keyboard.throttle - 0.1);
  if (ev.code === 'Space') {
    ev.preventDefault();
    if (live.state.waterL >= 3000) {
      live.state.waterL -= 3000; live.events.drops++;
      live.events.acresSaved += 230; live.score += 400 + 460;
    }
  }
  if (ev.key === 'e' || ev.key === 'E') {
    if (aglFt(live.state) < 90 && live.state.speedKt > 80 && live.state.speedKt < 140) {
      live.state.waterL = 6000; live.events.scoops++; live.events.scoopGrades.push('GOOD'); live.score += 150;
    }
  }
});
window.addEventListener('keyup', (ev) => {
  if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'ArrowRight' || ev.key === 'd') keyboard.bank = 0;
});

// Public API for the capture harness (and for a human pressing R to fly it).
window.__game = {
  flyRecord: runRecord,
  applyShot,
  getRecord: () => record,
  getState: () => live.state,
  ready: false,
};

if (SHOT) {
  runRecord();
  applyShot(SHOT);
  // Keep the props/spray alive for the capture; numbers stay frozen.
  const frozen = record;
  window.__game.getRecord = () => frozen;
} else {
  record = liveRecord();
  updateHud(buildView(record), 'title');
  $('overlay').style.display = 'block';
  $('overlayCard').innerHTML = overlayHtml('04-title', record);
  live.state.alt = groundHeight(live.state.x, live.state.z) + 260;
  live.state.speedKt = 140; live.state.hdg = 120;
  poseTanker(tanker, live.state);
}
animate();
window.__game.ready = true;
