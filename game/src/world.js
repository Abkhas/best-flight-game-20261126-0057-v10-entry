// world.js — Emberline Valley: terrain, town, lake, ridge, fires, sky.
// One heightfield function drives both the mesh and the flight model's AGL.
import * as THREE from 'three';

export const LAKE = { x: 350, z: 250, r: 170 };
export const TOWN = { x: -250, z: 150 };
export const STRIP = { x: -450, z: -150, hdg: 90 };
export const BASE = { x: -700, z: 400 };
export const FIRES = [
  { id: 'town', name: 'Town Edge', x: -180, z: 180, acres: 230, r: 90 },
  { id: 'ridge', name: 'Ridge Line', x: -100, z: -500, acres: 231, r: 110 },
  { id: 'hollow', name: 'Pine Hollow', x: 300, z: -350, acres: 239, r: 80 },
];

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// groundHeight(x, z) — metres. Valley floor ~10, ridge rises north, lake basin dips.
export function groundHeight(x, z) {
  let h = 10 + 6 * Math.sin(x * 0.004) * Math.cos(z * 0.005) + 3 * Math.sin(x * 0.011 + 1.7);
  h += 320 * smoothstep(-480, -1050, z);                    // north ridge
  h += 140 * smoothstep(700, 1150, Math.abs(x));            // east/west high ground
  h += 60 * smoothstep(500, 1000, z);                       // south rise
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  h -= 16 * (1 - smoothstep(60, LAKE.r, dl));               // lake basin
  const dt = Math.hypot(x - TOWN.x, z - TOWN.z);
  h = h * smoothstep(40, 160, dt) + 12 * (1 - smoothstep(40, 160, dt)); // flat town pad
  const ds = Math.hypot(x - STRIP.x, z - STRIP.z);
  h = h * smoothstep(30, 120, ds) + 14 * (1 - smoothstep(30, 120, ds)); // flat strip pad
  return h;
}

function makeGlowTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, inner); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
}

export function buildWorld(scene) {
  const world = { fireGroups: [], smokeSprites: [], flameMeshes: [], dropRing: null, water: null };

  // Golden-hour sky dome + fog + sun.
  const skyGeo = new THREE.SphereGeometry(4200, 24, 12);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x2e4a7a) }, mid: { value: new THREE.Color(0xf2a65a) }, bot: { value: new THREE.Color(0x7a4a28) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;' +
      'void main(){ float h = normalize(vP).y; vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h)) : mix(bot, mid, smoothstep(-0.12, 0.12, h)); gl_FragColor = vec4(c, 1.0); }',
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
  scene.fog = new THREE.Fog(0xe8a05c, 900, 3600);

  const sun = new THREE.DirectionalLight(0xffb36b, 2.6);
  sun.position.set(-1400, 420, 900); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -700; sun.shadow.camera.right = 700;
  sun.shadow.camera.top = 700; sun.shadow.camera.bottom = -700;
  sun.shadow.camera.far = 4000;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xffd9a0, 0x4a3420, 0.9));

  // Terrain: displaced plane with vertex colours (grass, dry gold, rock, char).
  const tg = new THREE.PlaneGeometry(2600, 2600, 110, 110);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0x5a7a35), dry = new THREE.Color(0xb08a3e),
    rock = new THREE.Color(0x6e6258), char = new THREE.Color(0x2a2018),
    sand = new THREE.Color(0xc2a878);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundHeight(x, z);
    pos.setY(i, h);
    const n = 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.03);
    c.copy(grass).lerp(dry, Math.min(1, Math.max(0, (h - 40) / 160 + n * 0.25)));
    if (h > 180) c.lerp(rock, smoothstep(180, 300, h));
    const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
    if (dl < LAKE.r + 30) c.lerp(sand, 1 - smoothstep(LAKE.r - 10, LAKE.r + 30, dl));
    for (const f of FIRES) {
      const df = Math.hypot(x - f.x, z - f.z);
      if (df < f.r) c.lerp(char, 0.85 * (1 - df / f.r));
    }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Bluebird Lake.
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(LAKE.r, 48),
    new THREE.MeshStandardMaterial({ color: 0x2a6a9a, roughness: 0.12, metalness: 0.35 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE.x, 2, LAKE.z);
  scene.add(water);
  world.water = water;

  // Scoop lane buoys on the lake.
  const buoyMat = new THREE.MeshStandardMaterial({ color: 0xff5a2a, emissive: 0x881800 });
  for (let i = -2; i <= 2; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8), buoyMat);
    b.position.set(LAKE.x + i * 55, 3.5, LAKE.z - 40);
    scene.add(b);
  }

  // Emberline Town: houses, church, water tower, lit windows.
  const town = new THREE.Group();
  const wallCols = [0xe8d8b0, 0xd8b890, 0xc8a878, 0xe0c8a0];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8a4a2a, roughness: 0.9 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffc860, emissiveIntensity: 1.4 });
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, r = 18 + rnd() * 95;
    const bx = TOWN.x + Math.cos(a) * r, bz = TOWN.z + Math.sin(a) * r * 0.8;
    const w = 8 + rnd() * 10, d = 8 + rnd() * 8, h = 7 + rnd() * 12;
    const wall = new THREE.MeshStandardMaterial({ color: wallCols[i % wallCols.length], roughness: 0.85 });
    const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
    house.position.set(bx, groundHeight(bx, bz) + h / 2, bz);
    house.rotation.y = rnd() * Math.PI;
    house.castShadow = true;
    town.add(house);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3.5, 4), roofMat);
    roof.position.set(bx, groundHeight(bx, bz) + h + 1.7, bz);
    roof.rotation.y = Math.PI / 4 + house.rotation.y;
    town.add(roof);
    if (i % 3 === 0) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), winMat);
      win.position.set(bx, groundHeight(bx, bz) + h * 0.55, bz + d / 2 + 0.06);
      town.add(win);
    }
  }
  // Church tower + water tower (town landmarks).
  const tower = new THREE.Mesh(new THREE.BoxGeometry(9, 30, 9),
    new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.85 }));
  tower.position.set(TOWN.x - 30, groundHeight(TOWN.x - 30, TOWN.z - 20) + 15, TOWN.z - 20);
  tower.castShadow = true; town.add(tower);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 8, 12),
    new THREE.MeshStandardMaterial({ color: 0x9a8a70, roughness: 0.6, metalness: 0.4 }));
  tank.position.set(TOWN.x + 45, groundHeight(TOWN.x + 45, TOWN.z + 40) + 22, TOWN.z + 40);
  town.add(tank);
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 18, 6),
    new THREE.MeshStandardMaterial({ color: 0x5a4a38 }));
  legs.position.set(TOWN.x + 45, groundHeight(TOWN.x + 45, TOWN.z + 40) + 9, TOWN.z + 40);
  town.add(legs);
  scene.add(town);

  // Pine Hollow strip: runway + markings + windsock.
  const strip = new THREE.Group();
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(320, 20),
    new THREE.MeshStandardMaterial({ color: 0x2e2e32, roughness: 0.9 }));
  rw.rotation.x = -Math.PI / 2; rw.rotation.z = 0;
  rw.position.set(STRIP.x, groundHeight(STRIP.x, STRIP.z) + 0.4, STRIP.z);
  strip.add(rw);
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xf2ead8 });
  for (let i = -7; i <= 7; i++) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.2), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(STRIP.x + i * 20, groundHeight(STRIP.x, STRIP.z) + 0.5, STRIP.z);
    strip.add(dash);
  }
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 12, 6),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8 }));
  sockPole.position.set(STRIP.x + 40, groundHeight(STRIP.x + 40, STRIP.z + 16) + 6, STRIP.z + 16);
  strip.add(sockPole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(2.2, 7, 8),
    new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0x662200 }));
  sock.rotation.z = -Math.PI / 2 - 0.5;
  sock.position.set(STRIP.x + 44, groundHeight(STRIP.x + 40, STRIP.z + 16) + 11, STRIP.z + 16);
  strip.add(sock);
  // POLISH: the strip must read from the air on final — threshold, edge and
  // approach lights (emissive, so they glow in the golden-hour light). The
  // final is westbound (heading 270), so the threshold is the EAST end and
  // the approach lights run east from it along the extended centreline.
  const lightGeo = new THREE.SphereGeometry(1.6, 8, 6);
  const whiteLight = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.2 });
  const greenLight = new THREE.MeshStandardMaterial({ color: 0x2aff66, emissive: 0x2aff66, emissiveIntensity: 2.2 });
  const redLight = new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff2a1a, emissiveIntensity: 2.2 });
  const amberLight = new THREE.MeshStandardMaterial({ color: 0xffb300, emissive: 0xffb300, emissiveIntensity: 2.2 });
  const addLight = (mat, x, z) => {
    const m = new THREE.Mesh(lightGeo, mat);
    m.position.set(x, groundHeight(x, z) + 1.2, z);
    strip.add(m);
  };
  // Threshold (green, east end, x = STRIP.x + 160) + far-end bar (red, west end).
  for (let dz = -9; dz <= 9; dz += 6) {
    addLight(greenLight, STRIP.x + 160, STRIP.z + dz);
    addLight(redLight, STRIP.x - 160, STRIP.z + dz);
  }
  // Edge lights, both sides, every 40 m.
  for (let dx = -160; dx <= 160; dx += 40) {
    addLight(whiteLight, STRIP.x + dx, STRIP.z - 11);
    addLight(whiteLight, STRIP.x + dx, STRIP.z + 11);
  }
  // Approach lights: 5 white bars on the extended centreline east of the
  // threshold (x = STRIP.x + 210 … +410), the visual glidepath.
  for (let i = 0; i < 5; i++) {
    const ax = STRIP.x + 210 + i * 50;
    for (let dz = -4; dz <= 4; dz += 4) addLight(i === 4 ? amberLight : whiteLight, ax, STRIP.z + dz);
  }
  scene.add(strip);

  // Pines on the slopes (two instanced meshes: trunks + canopies).
  const trunkGeo = new THREE.CylinderGeometry(0.8, 1.2, 6, 6);
  const canopyGeo = new THREE.ConeGeometry(4.5, 16, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 1 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2e5426, roughness: 1 });
  const N = 240, trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, N),
    canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, N);
  const m4 = new THREE.Matrix4();
  let placed = 0; seed = 99;
  while (placed < N) {
    const x = (rnd() - 0.5) * 2200, z = (rnd() - 0.5) * 2200;
    const h = groundHeight(x, z);
    if (h < 30 || h > 260) continue;
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < 150) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 20) continue;
    if (Math.hypot(x - STRIP.x, z - STRIP.z) < 130) continue;
    const s = 0.8 + rnd() * 0.9;
    m4.makeScale(s, s, s); m4.setPosition(x, h + 3 * s, z); trunks.setMatrixAt(placed, m4);
    m4.makeScale(s, s, s); m4.setPosition(x, h + (6 + 8) * s, z); canopies.setMatrixAt(placed, m4);
    placed++;
  }
  trunks.castShadow = true; canopies.castShadow = true;
  scene.add(trunks); scene.add(canopies);

  // Fires: TALL flame columns + smoke columns + glow + one point light each
  // for the two big ones. POLISH: the flames must read as fire at cover
  // distance (the old cones read as a charred patch + flame dots) — 9 cones
  // per fire, 60–140 m tall, bases on the ground, brighter emissive.
  const smokeTex = makeGlowTexture('rgba(60,50,45,0.85)', 'rgba(60,50,45,0)');
  const glowTex = makeGlowTexture('rgba(255,150,40,0.9)', 'rgba(255,80,10,0)');
  const flameMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff5500, emissiveIntensity: 3.0, transparent: true, opacity: 0.95 });
  const flameMat2 = new THREE.MeshStandardMaterial({ color: 0xffc23e, emissive: 0xff8800, emissiveIntensity: 3.4, transparent: true, opacity: 0.95 });
  for (const f of FIRES) {
    const g = new THREE.Group();
    const gy = groundHeight(f.x, f.z);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, rr = f.r * 0.45 * (0.4 + ((i * 37) % 10) / 14);
      const ch = (34 + (i % 4) * 14) * 1.8; // 61–137 m tall
      const cw = (8 + (i % 3) * 4) * 1.4;   // 11–22 m wide
      const cone = new THREE.Mesh(new THREE.ConeGeometry(cw, ch, 7), i % 2 ? flameMat : flameMat2);
      cone.position.set(f.x + Math.cos(a) * rr, gy + ch / 2, f.z + Math.sin(a) * rr);
      g.add(cone); world.flameMeshes.push(cone);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.9, depthWrite: false }));
    glow.scale.set(f.r * 3.2, f.r * 1.8, 1);
    glow.position.set(f.x, gy + 18, f.z);
    g.add(glow);
    for (let i = 0; i < 5; i++) {
      const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.72, depthWrite: false }));
      const s = 60 + i * 22;
      sm.scale.set(s, s * 1.3, 1);
      sm.position.set(f.x + (i - 2) * 14, gy + 45 + i * 26, f.z + (i % 2 ? 10 : -8));
      g.add(sm); world.smokeSprites.push(sm);
    }
    if (f.id !== 'hollow') {
      const pl = new THREE.PointLight(0xff6a20, 1400, 520, 1.6);
      pl.position.set(f.x, gy + 30, f.z);
      g.add(pl);
    }
    scene.add(g);
    world.fireGroups.push(g);
  }

  // Golden drop-zone ring over the Town Edge fire (the target the cover is about).
  const ring = new THREE.Mesh(new THREE.TorusGeometry(28, 1.2, 10, 48),
    new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffb300, emissiveIntensity: 1.6 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(FIRES[0].x, groundHeight(FIRES[0].x, FIRES[0].z) + 70, FIRES[0].z);
  scene.add(ring);
  world.dropRing = ring;

  // High clouds: soft sprites.
  const cloudTex = makeGlowTexture('rgba(255,235,210,0.75)', 'rgba(255,235,210,0)');
  for (let i = 0; i < 12; i++) {
    const cl = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.5, depthWrite: false }));
    const a = (i / 12) * Math.PI * 2;
    cl.scale.set(420 + (i % 4) * 130, 90 + (i % 3) * 40, 1);
    cl.position.set(Math.cos(a) * 1900, 620 + (i % 5) * 60, Math.sin(a) * 1900 - 300);
    scene.add(cl);
  }
  return world;
}
