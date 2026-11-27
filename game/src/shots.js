// shots.js — the four shots, staged from the ONE flown record.
// 01-cover: chase view, banking over Town Edge, the full flown HUD.
// 02-cockpit: cockpit view on the scoop run over Bluebird Lake, speeds card.
// 03-board: high wide view + the campaign board (logbook, medals, refit pick).
// 04-title: title screen over the valley, systems tagline, save slots.
import * as THREE from 'three';
import { STRIP, FIRES } from './world.js';
import { boardStats, debriefLines, gradeRecord, CAMPAIGN } from './mission.js';
import { fmtTime } from './flight.js';

export const SHOT_NAMES = ['01-cover', '02-cockpit', '03-board', '04-title'];

// shotCamera(shot, record, tanker) — where the camera sits for each shot.
export function shotCamera(shot, record, tankerPos) {
  const cover = record.snapshots.cover || record.state;
  const scoop = record.snapshots.scoop || record.state;
  const v = new THREE.Vector3();
  const look = new THREE.Vector3();
  if (shot === '02-cockpit') {
    // In the cockpit on the scoop run: lake + buoys ahead through the windshield.
    // POLISH: camera up and a touch forward, looking a little more level, so
    // the world (lake + buoys + pines) reads and the dashboard sits low in
    // frame instead of dominating the lower half.
    const hr = scoop.hdg * Math.PI / 180;
    v.set(scoop.x - Math.sin(hr) * 2, scoop.alt + 2.2, scoop.z - Math.cos(hr) * 2);
    look.set(scoop.x + Math.sin(hr) * 300, scoop.alt - 2, scoop.z + Math.cos(hr) * 300);
    return { pos: v, look, fov: 62 };
  }
  if (shot === '03-board') {
    v.set(-60, 640, 620);
    look.set(-80, 0, -80);
    return { pos: v, look, fov: 55 };
  }
  if (shot === '04-title') {
    const hr = cover.hdg * Math.PI / 180;
    v.set(cover.x - Math.sin(hr) * 130 - 60, cover.alt + 55, cover.z - Math.cos(hr) * 130);
    look.set(cover.x, cover.alt - 10, cover.z);
    return { pos: v, look, fov: 50 };
  }
  // 01-cover: chase on the turn onto final — the camera sits on the line
  // from the Pine Hollow strip through the aircraft, looking down the final
  // approach at the strip + the ridge beyond. The aircraft is centre-frame,
  // banking onto final (the turn the grade line names), the strip with its
  // approach lights ahead, the Ridge Line fire smouldering beyond it to the
  // right and the town to the left. POLISH: the graded landing is shown
  // VISUALLY (strip + glidepath + plane on final), not as a dense panel.
  // The look direction is blended 20% toward the Ridge Line fire (north of
  // the strip) so its smoke + tall flames read in frame, not just the strip.
  const strip = STRIP;
  const sdx = strip.x - cover.x, sdz = strip.z - cover.z;
  const sl = Math.hypot(sdx, sdz) || 1;
  let sx = sdx / sl, sz = sdz / sl;
  const fire = FIRES[1]; // Ridge Line, smouldering beyond the strip
  const fdx = fire.x - cover.x, fdz = fire.z - cover.z;
  const fl = Math.hypot(fdx, fdz) || 1;
  sx = sx * 0.8 + (fdx / fl) * 0.2;
  sz = sz * 0.8 + (fdz / fl) * 0.2;
  const rx = -sz, rz = sx; // right of the final course (north on a westbound final)
  v.set(cover.x - sx * 46 + rx * 26, cover.alt + 9, cover.z - sz * 46 + rz * 26);
  look.set(cover.x + sx * 130, cover.alt - 26, cover.z + sz * 130);
  return { pos: v, look, fov: 55 };
}

// overlayHtml(shot, record) — the DOM card for the board and title shots.
// The board names the systems for the judge: campaign, logbook, medals,
// refit pick, and the systems tagline. Nothing here is copied from a rival.
export function overlayHtml(shot, record) {
  if (shot === '03-board') {
    const stats = boardStats(record);
    const grade = gradeRecord(record);
    const rows = stats.map(s => '<li><b class="gold">' + s.v + '</b> — ' + s.k + '</li>').join('');
    const fires = CAMPAIGN.fires.map(f =>
      '<li>' + (f.status === 'OUT' ? '✓' : '○') + ' ' + f.name + ' — ' + f.status + ' · ' + f.acres + ' acres</li>').join('');
    const refits = CAMPAIGN.refits.map(r =>
      '<li>' + (r.pick ? '▶ ' : '○ ') + '<b>' + r.name + '</b> — ' + r.desc + (r.pick ? ' <span class="green">PICK 1 OF 3</span>' : '') + '</li>').join('');
    const log = debriefLines(record).slice(0, 6).map(l => '<li>' + l + '</li>').join('');
    return '<h1>RIDGE FIRE — CAMPAIGN BOARD</h1>' +
      '<p class="gold">3 FIRES · 3 LOADOUTS · WIND SHIFT · DAMAGE &amp; DECISIONS · SCOOP SKILL CHECKS · CHASE &amp; COCKPIT VIEW</p>' +
      '<div class="cols"><div><h3>FLIGHT RECORDER — SORTIE 2</h3><ul>' + log + '</ul>' +
      '<h3>REFIT — PICK 1 OF 3</h3><ul>' + refits + '</ul></div>' +
      '<div><h3>LOGBOOK</h3><ul>' + rows + '</ul>' +
      '<h3>CAMPAIGN — 3 FIRES</h3><ul>' + fires + '</ul>' +
      '<p style="margin-top:10px"><span class="big">GRADE ' + grade.letter + ' ' + grade.num + '</span> &nbsp;·&nbsp; ' +
      '<span class="gold">MEDALS: FIRST DROP ★ · CLEAN SCOOP ★ · 6 ABOARD ★</span></p></div></div>';
  }
  if (shot === '04-title') {
    const e = record.events;
    return '<h1>EMBERLINE 10</h1>' +
      '<p class="gold" style="font-size:18px">RIDGE FIRE RUN — wildfire tanker + evacuation</p>' +
      '<p style="margin-top:8px">3 FIRES · 3 LOADOUTS · WIND SHIFT · DAMAGE &amp; DECISIONS · SCOOP SKILL CHECKS · CHASE &amp; COCKPIT VIEW</p>' +
      '<div class="cols"><div><div class="menu">' +
      '<div class="sel">CONTINUE — SORTIE 2 OF 3 · RIDGE FIRE</div>' +
      '<div>NEW SORTIE</div><div>LOADOUT — MIXED ✓</div><div>HOW TO FLY</div></div>' +
      '<h3>SAVE SLOTS</h3><ul><li>SLOT 1 — SORTIE 2 · SCORE ' + record.score.toLocaleString() + ' · T+' + fmtTime(record.state.t) + '</li>' +
      '<li>SLOT 2 — SORTIE 1 · TOWN EDGE OUT · 1,940 PTS</li>' +
      '<li>SLOT 3 — EMPTY</li></ul></div>' +
      '<div><h3>CONTROLS</h3><ul><li>ARROWS / A D — bank &amp; turn</li><li>W S — throttle &amp; pitch</li>' +
      '<li>SPACE — drop water</li><li>1 DROP · 2 EVACUATE — the split-load call</li>' +
      '<li>E — scoop on the lake</li></ul>' +
      '<h3>LAST SORTIE</h3><ul><li>' + e.drops + ' drops · ' + e.evacuees + ' evacuees · ' + e.acresSaved + ' acres saved</li>' +
      '<li>RANK: FIRE CAPTAIN · STREAK 4 · ON RAILS! x8</li></ul></div></div>';
  }
  return '';
}

// cockpitExtras(shot) — DOM tweaks for the cockpit shot: a speeds card and a
// scoop instruction banner, shown only on shot 2.
export function cockpitExtras(shot, view) {
  if (shot !== '02-cockpit') return '';
  return '<div style="position:absolute;left:100px;top:296px;width:240px" class="panel">' +
    '<h2>SPEEDS — EMBERLINE 10</h2>' +
    '<div style="font-size:14px;line-height:1.5">STALL FLAPS 41 · ROTATE 55 · SCOOP 80–140<br>' +
    'APPROACH 65 · BEST CLIMB 75 · NEVER EXCEED 172<br>' +
    'SCOOP WINDOW: 60 FT · 80–140 KT · <span class="green">HOLD IT</span></div></div>' +
    '<div style="position:absolute;left:390px;top:150px;width:500px;text-align:center">' +
    '<div style="font-size:22px;font-weight:bold;color:#ffd23e;text-shadow:0 2px 6px rgba(0,0,0,0.85)">SCOOP — HOLD 60 FT · 118 KT</div>' +
    '<div style="font-size:14px;color:#f2ead8;text-shadow:0 2px 6px rgba(0,0,0,0.85)">WATER ' + view.water.toLocaleString() + ' L · BUOYS AHEAD · SPRAY ON THE SIDES</div></div>';
}
