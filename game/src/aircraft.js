// aircraft.js — EMBERLINE 10: a twin-prop air tanker, built from primitives.
// White fuselage, red cheatline, "EMBERLINE 10" titles, scorched right engine
// (the 74% damage the HUD names) and a drooped left flap (stuck 10 deg).
import * as THREE from 'three';

function titleTexture(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 96);
  g.fillStyle = '#c81e1e'; g.font = 'bold 58px Arial'; g.textBaseline = 'middle';
  g.fillText(text, 8, 50);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// buildTanker() — returns { group, props: [propL, propR], flapL, smokeWisp }.
// The aircraft is ~15 m long, 20 m span; it banks, pitches and yaws as one group.
export function buildTanker() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.45, metalness: 0.15 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.5, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.35, metalness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2a3a, roughness: 0.1, metalness: 0.7 });
  const scorch = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 1 });

  // Fuselage: nose cone + main tube + tail cone.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.15, 10.5, 16), white);
  body.rotation.x = Math.PI / 2; body.position.set(0, 0, 0.5);
  body.castShadow = true; g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 12), white);
  nose.scale.set(1, 1, 1.6); nose.position.set(0, 0, 5.9); g.add(nose);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.35, 4.5, 12), white);
  tail.rotation.x = Math.PI / 2; tail.position.set(0, 0.35, -6.4); g.add(tail);

  // Cockpit windows: dark glasshouse on the nose.
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 2.4), glass);
  canopy.position.set(0, 0.95, 4.3); canopy.rotation.x = -0.18; g.add(canopy);

  // Red cheatline along both flanks + titles.
  for (const s of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 9.6), red);
    stripe.position.set(s * 1.32, -0.15, 0.6); g.add(stripe);
    const title = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.0),
      new THREE.MeshBasicMaterial({ map: titleTexture('EMBERLINE 10'), transparent: true }));
    title.position.set(s * 1.38, 0.55, 0.6);
    title.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(title);
  }

  // Main wing: long, slight dihedral, red tips. Left flap droops 10 deg (damage).
  const wing = new THREE.Mesh(new THREE.BoxGeometry(20, 0.35, 2.6), white);
  wing.position.set(0, 0.15, 0.9); wing.castShadow = true; g.add(wing);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.38, 2.6), red);
    tip.position.set(s * 9.4, 0.32, 0.9); g.add(tip);
  }
  const flapL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 1.1), red);
  flapL.position.set(-6.2, -0.1, -0.15); flapL.rotation.z = 0.17; // stuck 10 deg down
  g.add(flapL);
  const flapR = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 1.1), white);
  flapR.position.set(6.2, -0.05, -0.15); g.add(flapR);

  // Tail: fin + stabiliser, red.
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 2.4), red);
  fin.position.set(0, 1.9, -7.6); fin.rotation.x = 0.35; g.add(fin);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.25, 1.8), white);
  stab.position.set(0, 0.75, -7.4); g.add(stab);

  // Belly water tank + drop doors.
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 5.5, 12), red);
  tank.rotation.x = Math.PI / 2; tank.position.set(0, -1.25, 0.4); g.add(tank);
  const doors = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 3.4), dark);
  doors.position.set(0, -1.95, 0.4); g.add(doors);

  // Two engine nacelles under the wings, each with a spinning 3-blade prop.
  const props = [];
  for (const s of [-1, 1]) {
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.7, 3.4, 12), white);
    nac.rotation.x = Math.PI / 2; nac.position.set(s * 4.6, -0.35, 1.6);
    nac.castShadow = true; g.add(nac);
    // Right nacelle is scorched: the engine damage you can SEE.
    if (s === 1) {
      const burn = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.72, 1.6, 12), scorch);
      burn.rotation.x = Math.PI / 2; burn.position.set(4.6, -0.35, 2.2); g.add(burn);
    }
    const prop = new THREE.Group();
    prop.position.set(s * 4.6, -0.35, 3.5);
    const hub = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 10), dark);
    hub.rotation.x = Math.PI / 2; prop.add(hub);
    for (let b = 0; b < 3; b++) {
      const holder = new THREE.Group();
      holder.rotation.z = (b / 3) * Math.PI * 2;
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.7, 0.08), dark);
      bl.position.y = 0.95; holder.add(bl);
      prop.add(holder);
    }
    g.add(prop); props.push(prop);
  }

  // Heat shimmer wisp trailing the scorched right engine.
  const wispCanvas = document.createElement('canvas'); wispCanvas.width = wispCanvas.height = 64;
  const wg = wispCanvas.getContext('2d');
  const grad = wg.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(40,36,32,0.7)'); grad.addColorStop(1, 'rgba(40,36,32,0)');
  wg.fillStyle = grad; wg.fillRect(0, 0, 64, 64);
  const smokeWisp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(wispCanvas), transparent: true, opacity: 0.6, depthWrite: false }));
  smokeWisp.scale.set(5, 5, 1); smokeWisp.position.set(4.6, -0.4, -1.5);
  g.add(smokeWisp);

  return { group: g, props, flapL, smokeWisp };
}

// poseTanker(tanker, state) — heading degrees, bank degrees, pitch degrees, metres.
// The model's nose is +z: rotation.y = +heading turns +z onto the velocity
// direction (sin h, cos h); the bank rolls about the yawed axis (YXZ order).
export function poseTanker(tanker, state) {
  const g = tanker.group;
  g.position.set(state.x, state.alt, state.z);
  g.rotation.order = 'YXZ';
  g.rotation.y = state.hdg * Math.PI / 180;
  g.rotation.z = -state.bank * Math.PI / 180;
  g.rotation.x = -state.pitch * Math.PI / 180;
}
