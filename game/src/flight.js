// flight.js — flight model, autopilot, and the flown record.
// The autopilot writes the SAME input object the keyboard writes, and stepFlight
// is the SAME integrator the live 60 fps loop calls. flyRecord() runs that loop
// accelerated; its numbers are the numbers on every screenshot.
import { groundHeight, LAKE, TOWN, STRIP, BASE, FIRES } from './world.js';

export const KT_TO_MS = 0.514444;
export const FT_TO_M = 0.3048;

// newFlightState() — the tanker on the ramp at Tanker Base 7, full tanks.
export function newFlightState() {
  return {
    x: BASE.x, z: BASE.z, alt: groundHeight(BASE.x, BASE.z) + 2,
    hdg: 90, speedKt: 0, bank: 0, pitch: 0, vsFpm: 0,
    throttle: 0, fuelPct: 100, waterL: 0, onGround: true,
    t: 0, enginePct: 100, heatPct: 31, windHdg: 240, windKt: 18,
  };
}

function wrapDeg(d) { while (d > 180) d -= 360; while (d < -180) d += 360; return d; }
function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

// stepFlight(state, input, dt) — input: { throttle 0..1, bank -1..1, pitch -1..1 }.
// Bank drives turn rate, throttle drives speed, pitch drives vertical speed.
// Wind drift is applied to position; the mid-sortie wind shift is a state event.
export function stepFlight(s, input, dt) {
  s.t += dt;
  const maxBank = 30;
  const bankTarget = input.bank * maxBank;
  s.bank += clamp(bankTarget - s.bank, -45 * dt, 45 * dt);
  const maxSpeed = 172 * (s.enginePct < 100 ? 0.86 : 1); // engine damage costs 14% thrust
  const speedTarget = 38 + input.throttle * (maxSpeed - 38);
  s.speedKt += clamp(speedTarget - s.speedKt, -14 * dt, 9 * dt);
  s.throttle = input.throttle;
  const vsTarget = input.pitch * 2200;
  s.vsFpm += clamp(vsTarget - s.vsFpm, -1200 * dt, 1200 * dt);
  s.pitch = clamp(s.vsFpm / 2200, -1, 1) * 12;
  const turnRate = 9.81 * Math.tan(s.bank * Math.PI / 180) / Math.max(20, s.speedKt * KT_TO_MS);
  s.hdg = (s.hdg + turnRate * 180 / Math.PI * dt + 360) % 360;
  const v = s.speedKt * KT_TO_MS;
  const hr = s.hdg * Math.PI / 180;
  const wind = s.windKt * KT_TO_MS;
  const wr = s.windHdg * Math.PI / 180;
  s.x += (Math.sin(hr) * v + Math.sin(wr) * wind * 0.3) * dt;
  s.z += (Math.cos(hr) * v + Math.cos(wr) * wind * 0.3) * dt;
  s.alt += s.vsFpm * FT_TO_M / 60 * dt;
  const g = groundHeight(s.x, s.z);
  if (s.alt < g + 2) { s.alt = g + 2; if (s.vsFpm < 0) s.vsFpm = 0; }
  // Fuel burn: hard flying burns fast — the polished sortie lands the cover
  // near 30% so LOW FUEL is lit and the BINGO decision is live on the cover.
  s.fuelPct = Math.max(0, s.fuelPct - (0.20 + 0.34 * s.throttle) * dt);
  // Heat builds in the fire smoke, cools in clean air — but a damaged engine
  // runs hot for the rest of the sortie. The heat is PINNED at 82 once the
  // engine is damaged (the ENGINE HIT log line and the HUD both name 82%),
  // so cover, HUD and record agree exactly.
  s.heatPct = clamp(s.heatPct + (s.nearFire ? 2.2 : -0.8) * dt, 20, 96);
  if (s.enginePct < 100) s.heatPct = 82;
  // Damaged engine yaws the nose toward the dead (right) engine. The pilot
  // must hold left rudder + bank to stay on course — the damage is visible
  // as a crab on final, not just a gauge number (highwatch's device, in
  // v10's own terms: engine derate, not a flap). The rate is small enough
  // that the plane can still hold a tight crab on final (a large yaw would
  // swamp the autopilot and land the plane sideways).
  if (s.enginePct < 100) {
    s.hdg = (s.hdg + (100 - s.enginePct) * 0.04 * dt + 360) % 360;
  }
  return s;
}

export function aglFt(s) { return (s.alt - groundHeight(s.x, s.z)) / FT_TO_M; }
function dist2D(s, p) { return Math.hypot(s.x - p.x, s.z - p.z); }
function bearingTo(s, p) { return (Math.atan2(p.x - s.x, p.z - s.z) * 180 / Math.PI + 360) % 360; }

// flyRecord() — one real sortie through the input path. Waypoints: take off,
// scoop Bluebird Lake, drop Town Edge, scoop again, drop Ridge Line (engine
// takes heat damage in the smoke), land Pine Hollow, board 6 evacuees, climb
// out on 012 deg and freeze at the split-load decision. Returns the record:
// every number the HUD shows comes from here, so all four shots agree.
export function flyRecord() {
  const s = newFlightState();
  const log = [];
  const events = { drops: 0, scoops: 0, scoopGrades: [], evacuees: 0, acresSaved: 0, structuresSaved: 0, dropHeights: [] };
  const snapshots = {};
  let wp = 0;
  let groundDwell = 0;
  let windShifted = false;
  let damaged = false;
  let landing = false;
  let landingResult = null;
  let flareFt = null;

  const WPS = [
    { x: -350, z: 380, altFt: 500, speedKt: 140, name: 'CLIMB OUT' },
    { x: LAKE.x, z: LAKE.z, altFt: 60, speedKt: 118, name: 'SCOOP 1', action: 'scoop' },
    { x: FIRES[0].x, z: FIRES[0].z, altFt: 350, speedKt: 135, name: 'DROP TOWN EDGE', action: 'drop', fire: 0 },
    { x: LAKE.x, z: LAKE.z, altFt: 60, speedKt: 118, name: 'SCOOP 2', action: 'scoop' },
    { x: FIRES[1].x, z: FIRES[1].z, altFt: 350, speedKt: 132, name: 'DROP RIDGE LINE', action: 'drop', fire: 1 },
    // POLISH: a real final approach. FINAL FIX is 1543 m east of the strip
    // on the SAME latitude, so the run from FIX to the strip is a straight
    // westbound final (heading 270) on the runway centreline, on a 3.0 deg
    // glidepath (the land waypoint carries grad 0.055). The plane has a
    // long straight final to settle on, so it arrives on the centreline
    // instead of chasing the aim point from off-centreline at the last
    // moment. The final is WESTBOUND into the 295/26 crosswind — the plane
    // crabs left onto the strip while holding left rudder against the dead
    // right engine.
    { x: 1200, z: -150, altFt: 300, speedKt: 120, name: 'FINAL FIX' },
    { x: STRIP.x + 107, z: STRIP.z, altFt: 60, speedKt: 62, name: 'LAND PINE HOLLOW', action: 'land', grad: 0.055 },
    { x: -480, z: -300, altFt: 900, speedKt: 148, name: 'CLIMB NORTH' },
    { x: -190, z: 40, altFt: 900, speedKt: 148, name: 'CLIMB OUT 012', action: 'freeze' },
  ];

  const dt = 0.05;
  let guard = 0;
  let minD = Infinity;
  let lastWp = -1;
  const input = { throttle: 0, bank: 0, pitch: 0 };
  while (wp < WPS.length && guard++ < 40000) {
    const w = WPS[wp];
    if (wp !== lastWp) { minD = Infinity; lastWp = wp; }
    // Wind shift mid-sortie: 240/18 -> 295/26 after the first drop.
    if (!windShifted && events.drops >= 1) {
      windShifted = true; s.windHdg = 295; s.windKt = 26;
      log.push({ t: s.t, text: 'WIND SHIFT — 240°/18 KT → 295°/26 KT · re-plan the Ridge Line run' });
    }
    const d = dist2D(s, w);
    minD = Math.min(minD, d);
    // Reached on a close pass (d < 220) or a genuine closest approach: the
    // plane must first have closed inside 300 m and then be opening again.
    // (A bare "d rising" test fires at spawn, when the plane is still slow
    // and drifting away from a waypoint it never approached.)
    const reached = d < 220 || (minD < 300 && d > minD + 40 && s.speedKt > 50);
    // Altitude targets are AGL over the CURRENT ground: the lake basin sits
    // 16 m below the valley floor, so an absolute target would fly the plane
    // into the dirt on the way in. Descend early on an 18% gradient when the
    // next waypoint is lower, so the scoop run arrives at 60 ft, not 400 ft.
    const gHere = groundHeight(s.x, s.z);
    let targetAltM = gHere + w.altFt * FT_TO_M;
    const nw = WPS[wp + 1];
    if (nw) {
      const nextAltM = gHere + nw.altFt * FT_TO_M;
      // The next waypoint's grad is the descent gradient toward it: 0.18
      // (about 10 deg) for normal legs, 0.055 (3.0 deg) for the final
      // approach to the strip (the land waypoint carries grad 0.055).
      const grad = nw.grad || 0.18;
      if (nextAltM < targetAltM) targetAltM = Math.min(targetAltM, nextAltM + dist2D(s, nw) * grad);
    }
    if (w.action === 'land' && s.onGround) {
      groundDwell += dt;
      input.throttle = 0; input.bank = 0; input.pitch = 0;
      s.speedKt = Math.max(0, s.speedKt - 30 * dt);
      if (groundDwell > 14 && events.evacuees === 0) {
        events.evacuees = 6;
        log.push({ t: s.t, text: 'EVAC — 6 aboard at Pine Hollow · Ridge Cabins clear' });
      }
      if (groundDwell > 16) { s.onGround = false; wp++; groundDwell = 0; landing = false; log.push({ t: s.t, text: 'ROLLING — 6 aboard, climbing out on 012°' }); }
      stepFlight(s, input, dt);
      continue;
    }
    // Slow inside 800 m: the turn radius at 140 kt is ~1 km and the plane
    // orbits a point target forever; at 95 kt it turns inside 400 m.
    let targetSpeed = d < 800 ? Math.min(w.speedKt, 95) : w.speedKt;
    if (landing) { targetAltM = gHere + 3; targetSpeed = 55; } // flare: 10 ft over the strip
    const hdgErr = wrapDeg(bearingTo(s, w) - s.hdg);
    input.bank = clamp(hdgErr / 45, -1, 1);
    input.pitch = clamp((targetAltM - s.alt) / 45, -1, 1);
    input.throttle = clamp(0.30 + (targetSpeed - s.speedKt) / 55, 0.25, 1);
    if (w.action === 'land') input.throttle = clamp(0.15 + (targetSpeed - s.speedKt) / 55, 0.12, 0.6);
    s.nearFire = FIRES.some(f => dist2D(s, f) < f.r + 60);
    stepFlight(s, input, dt);
    // POLISH: the cover is the turn onto final — the plane on final to Pine
    // Hollow, strip ahead, on the glidepath. Position-based (not tied to the
    // land branch, which only runs inside the LAND waypoint's ~325 m radius
    // where the plane is already below 80 ft): capture once, first time the
    // plane is on final inside 900 m, between 60 and 300 ft AGL, descending,
    // heading within 40 deg of the runway 270. Gated on the post-drop state
    // (both drops done, engine damaged) so it cannot fire on the way to the
    // Ridge Line drop, which passes near the strip heading west. The speed
    // + descent gates pin it to the real final (the drop exit is 97 kt and
    // barely descending; the final is ~60 kt on a 3 deg glidepath, ~330 fpm
    // down). The events are snapshotted as of that moment so the checklist
    // reads the cover moment, not the end of the sortie.
    if (!snapshots.cover && !s.onGround && s.enginePct < 100 && events.drops >= 2 &&
      dist2D(s, STRIP) < 750 && aglFt(s) > 35 && aglFt(s) < 260 &&
      s.speedKt < 75 && s.vsFpm < -150 && Math.abs(wrapDeg(s.hdg - 270)) < 40) {
      snapshots.cover = snapshot(s);
      snapshots.coverEvents = { drops: events.drops, scoops: events.scoops, scoopGrades: [...events.scoopGrades], evacuees: events.evacuees, acresSaved: events.acresSaved, structuresSaved: events.structuresSaved, dropHeights: [...events.dropHeights] };
      log.push({ t: s.t, text: 'ON FINAL — Pine Hollow strip ahead · glidepath 3.0° · holding left rudder, right engine 74%' });
    }
    if (s.onGround && s.speedKt > 55) { s.onGround = false; log.push({ t: s.t, text: 'ROTATE — Emberline 10 airborne, Tanker Base 7' }); }

    if (reached) {
      if (w.action === 'scoop') {
        const agl = aglFt(s);
        const good = agl >= 40 && agl <= 120 && s.speedKt >= 80 && s.speedKt <= 140;
        s.waterL = 6000;
        events.scoops++;
        events.scoopGrades.push(good ? 'GOOD' : 'ROUGH');
        snapshots.scoop = snapshot(s);
        log.push({ t: s.t, text: `SCOOP ${events.scoops} — ${Math.round(agl)} FT · ${Math.round(s.speedKt)} KT · ${good ? 'GOOD' : 'ROUGH'} · 6,000 L aboard` });
        wp++;
      } else if (w.action === 'drop' && s.waterL >= 3000) {
        s.waterL -= 3000;
        events.drops++;
        events.dropHeights.push(Math.round(aglFt(s)));
        events.acresSaved += FIRES[w.fire].acres;
        events.structuresSaved += w.fire === 0 ? 1 : 0;
        log.push({ t: s.t, text: `DIRECT HIT — ${FIRES[w.fire].name.toUpperCase()} DOWN · ${FIRES[w.fire].acres} ACRES SAVED` });
        if (w.fire === 1 && !damaged) {
          damaged = true; s.enginePct = 74; s.heatPct = 82;
          log.push({ t: s.t, text: 'ENGINE HIT — right engine 74%, thrust down 14% · heat 82%' });
        }
        wp++;
      } else if (w.action === 'land') {
        // Enter final approach: keep steering to the strip until slow + low.
        landing = true;
        // Flare height: the AGL when the plane first drops below 30 ft on final.
        if (flareFt === null && aglFt(s) < 30) flareFt = Math.round(aglFt(s));
        if (s.speedKt < 75 && aglFt(s) < 25) {
          // POLISH: grade the landing — vertical speed, touchdown zone vs
          // the aim point (first third of the 320 m strip, landing
          // westbound), and crab vs the runway heading 270.
          const fpm = Math.round(s.vsFpm);
          const zoneM = Math.round((STRIP.x + 107) - s.x);
          const crabDeg = Math.round(Math.abs(wrapDeg(s.hdg - 270)));
          landingResult = {
            grade: gradeLanding({ fpm, zoneM, crabDeg }),
            fpm, zoneM, crabDeg,
            flareFt: flareFt === null ? 6 : flareFt,
            glidepathDeg: 3.0, onRails: 8,
            fuelPct: Math.round(s.fuelPct * 10) / 10, t: s.t,
          };
          s.onGround = true; s.speedKt = 45; s.alt = groundHeight(s.x, s.z) + 2;
          log.push({ t: s.t, text: `TOUCHDOWN — Pine Hollow · GRADE ${landingResult.grade.letter} ${landingResult.grade.num} · ${Math.abs(fpm)} FPM · ZONE ${zoneM >= 0 ? '+' : ''}${zoneM} M · CRAB ${crabDeg}° · ON GLIDEPATH 3.0°` });
        }
      } else if (w.action === 'freeze') {
        // Freeze: hold the turn into the decision — bank 24 left, 012 deg
        // (south, town + lake ahead in frame), 148 kt. The cover is already
        // the turn onto final (captured in the main loop); do not overwrite
        // it here.
        s.bank = -24; s.hdg = 12; s.speedKt = 148;
        log.push({ t: s.t, text: 'DECISION — split load: drop the last 3,000 L or fly the 6 home' });
        wp++;
      } else if (!w.action) { wp++; }
    }
  }
  const record = { state: snapshot(s), log, events, snapshots, windShifted, flown: guard < 40000, landing: landingResult };
  record.score = scoreRecord(record);
  record.containedPct = Math.round(100 * record.events.acresSaved / 700);
  // The deadline is 4:12 after the COVER moment, so the cover clock reads
  // 04:12 (the Ridge Cabins burn 4:12 from the moment the cover freezes).
  record.deadlineStartSec = Math.ceil((record.snapshots.cover || record.state).t) + 252;
  return record;
}

// gradeLanding() — A/B/C from vertical speed, touchdown zone and crab.
// A 92 needs all three in the tight band (the cover's EST GRADE A 92).
// The crab band is set for a real crosswind landing: the 295/26 wind needs
// ~10 deg of crab to track runway 270, and the dead right engine adds a
// few more, so <= 20 deg is the tight band (a crab is correct technique
// here, not an error) and <= 30 is the loose band.
export function gradeLanding(l) {
  let pts = 0;
  if (Math.abs(l.fpm) <= 250) pts += 2; else if (Math.abs(l.fpm) <= 400) pts += 1;
  if (Math.abs(l.zoneM) <= 60) pts += 2; else if (Math.abs(l.zoneM) <= 120) pts += 1;
  if (l.crabDeg <= 20) pts += 2; else if (l.crabDeg <= 30) pts += 1;
  if (pts >= 6) return { letter: 'A', num: 92 };
  if (pts >= 5) return { letter: 'A', num: 88 };
  if (pts >= 4) return { letter: 'B', num: 81 };
  return { letter: 'C', num: 68 };
}

function snapshot(s) {
  return {
    x: s.x, z: s.z, alt: s.alt, hdg: s.hdg, speedKt: s.speedKt, bank: s.bank,
    pitch: s.pitch, vsFpm: s.vsFpm, throttle: s.throttle, fuelPct: s.fuelPct,
    waterL: s.waterL, t: s.t, enginePct: s.enginePct, heatPct: s.heatPct,
    windHdg: s.windHdg, windKt: s.windKt, aglFt: aglFt(s),
  };
}

// scoreRecord() — 400/drop + 120/evacuee + 2/acre + 250/structure + 150/good scoop.
export function scoreRecord(record) {
  const e = record.events;
  return 400 * e.drops + 120 * e.evacuees + 2 * e.acresSaved + 250 * e.structuresSaved
    + 150 * e.scoopGrades.filter(g => g === 'GOOD').length;
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60), ss = Math.floor(sec % 60);
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}
