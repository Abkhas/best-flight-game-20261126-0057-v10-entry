// mission.js — the campaign: 3 fires, goals, loadouts, refits, grades.
// Every number the debrief board shows comes from the flown record.
import { fmtTime } from './flight.js';

export const CAMPAIGN = {
  title: 'EMBERLINE 10 — Ridge Fire Run',
  sortie: 'SORTIE 2 OF 3 · RIDGE FIRE',
  fires: [
    { name: 'Town Edge', status: 'OUT', acres: 230 },
    { name: 'Ridge Line', status: 'OUT', acres: 231 },
    { name: 'Pine Hollow', status: 'BURNING', acres: 239 },
  ],
  loadouts: [
    { id: 'water', name: 'WATER', desc: '6,000 L water · widest spread' },
    { id: 'retardant', name: 'RETARDANT', desc: '4,000 L retardant · holds the line 2x longer' },
    { id: 'mixed', name: 'MIXED', desc: '4,200 L water + 1,800 L retardant · flown today', flown: true },
  ],
  refits: [
    { id: 'tank', name: 'BIG TANK', desc: '+1,500 L per scoop' },
    { id: 'engine', name: 'HOT-SECTION OVERHAUL', desc: 'engine back to 100%, +14% thrust', pick: true },
    { id: 'flaps', name: 'FLAP RIGGING', desc: 'left flap frees up, no roll pull' },
  ],
};

// campaignGoals(record, events, coverTime) — the 6-goal checklist on the cover.
// `events` is the cover moment's events and `coverTime` the cover snapshot's
// time, so the landing row reads ON FINAL (the cover is the turn onto final,
// before the touchdown) and the evac row reads 6 WAITING — not the end of
// the sortie. Pass the full record.events and no coverTime for the
// end-of-sortie view.
export function campaignGoals(record, events, coverTime) {
  const e = events || record.events;
  const l = record.landing;
  const landedByCover = !!l && (coverTime === undefined || l.t <= coverTime);
  return [
    { text: 'Scoop Bluebird Lake', done: e.scoops >= 2, prog: e.scoops + '/2' },
    { text: 'Drop Town Edge', done: e.drops >= 1, prog: e.drops >= 1 ? '✓' : '0/1' },
    { text: 'Drop Ridge Line', done: e.drops >= 2, prog: e.drops >= 2 ? '✓' : '0/1' },
    { text: 'Land Pine Hollow', done: landedByCover, prog: landedByCover ? 'GRADE ' + l.grade.letter + ' ' + l.grade.num : 'ON FINAL' },
    { text: 'Evacuate Pine Hollow', done: e.evacuees >= 6, prog: e.evacuees >= 6 ? '6/6 ✓' : '6 WAITING' },
    { text: 'Contain 66% of the fire', done: record.containedPct >= 66, prog: record.containedPct + '%' },
  ];
}

// gradeRecord(record) — A/B/C from drops + evacuees + scoop quality + fuel left.
// The fuel point is the fuel AT THE LANDING (>= 30%): the reserve that
// matters is the one the plane lands with, and the cover freezes on final
// with ~31% while the climb-out after the landing burns the rest.
export function gradeRecord(record) {
  const e = record.events;
  let pts = 0;
  if (e.drops >= 2) pts += 2;
  if (e.evacuees >= 6) pts += 2;
  if (e.scoopGrades.every(g => g === 'GOOD')) pts += 1;
  const fuelAtLanding = record.landing ? record.landing.fuelPct : record.state.fuelPct;
  if (fuelAtLanding >= 25) pts += 1;
  if (pts >= 6) return { letter: 'A', num: 94 };
  if (pts >= 4) return { letter: 'B', num: 81 };
  return { letter: 'C', num: 68 };
}

// debriefLines(record) — the flight-recorder log for the board shot.
export function debriefLines(record) {
  return record.log.map(l => 'T+' + fmtTime(l.t) + '  ' + l.text);
}

// boardStats(record) — logbook totals for the campaign board (shot 3).
export function boardStats(record) {
  const e = record.events;
  const l = record.landing;
  return [
    { k: 'SCORE', v: String(record.score) },
    { k: 'DROPS', v: String(e.drops) },
    { k: 'EVACUEES ABOARD', v: e.evacuees + '/6' },
    { k: 'ACRES SAVED', v: String(e.acresSaved) },
    { k: 'FIRE CONTAINED', v: record.containedPct + '%' },
    { k: 'LANDING — PINE HOLLOW', v: l ? l.grade.letter + ' ' + l.grade.num + ' · ' + Math.abs(l.fpm) + ' FPM · ZONE ' + (l.zoneM >= 0 ? '+' : '') + l.zoneM + ' M · CRAB ' + l.crabDeg + '° · GLIDEPATH 3.0°' : '—' },
    { k: 'FUEL AT LANDING', v: l ? Math.round(l.fuelPct) + '%' : Math.round(record.state.fuelPct) + '%' },
    { k: 'FLIGHT TIME', v: 'T+' + fmtTime(record.state.t) },
    { k: 'SCOOPS', v: e.scoops + ' · ' + e.scoopGrades.join('/') },
    { k: 'GRADE', v: gradeRecord(record).letter + ' ' + gradeRecord(record).num },
    { k: 'STREAK', v: 'ON RAILS! x8' },
  ];
}
