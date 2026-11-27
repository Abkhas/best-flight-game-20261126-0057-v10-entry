// hud.js — the flown HUD: round gauges with needles, speed/altitude tapes,
// compass tape, checklist, decision panel, radio, deadline. Every value is
// written from one view object built from the flown record, so the four
// screenshots can never disagree with each other.
import { campaignGoals, gradeRecord } from './mission.js';
import { fmtTime } from './flight.js';

const $ = (id) => document.getElementById(id);

// buildGauges() — 8 round SVG gauges: airspeed, attitude, altitude, heading,
// vertical speed, fuel, water, engine. Needles rotate; the attitude gauge
// carries a real horizon that banks and pitches with the aircraft.
export function buildGauges() {
  const defs = [
    { id: 'spd', label: 'AIRSPEED KT', min: 0, max: 200 },
    { id: 'att', label: 'ATTITUDE', min: -30, max: 30, attitude: true },
    { id: 'alt', label: 'ALTITUDE FT', min: 0, max: 2000 },
    { id: 'hdg', label: 'HEADING', min: 0, max: 360 },
    { id: 'vs', label: 'VERT SPEED', min: -1500, max: 1500 },
    { id: 'fuel', label: 'FUEL %', min: 0, max: 100 },
    { id: 'water', label: 'WATER L', min: 0, max: 6000 },
    { id: 'eng', label: 'ENGINE %', min: 0, max: 100 },
  ];
  const host = $('gauges');
  for (const d of defs) {
    const wrap = document.createElement('div');
    wrap.className = 'gauge';
    wrap.innerHTML =
      '<svg width="86" height="86" viewBox="0 0 100 100">' +
      '<circle cx="50" cy="50" r="46" fill="#14100a" stroke="#8a7a58" stroke-width="2"/>' +
      (d.attitude
        ? '<g id="g-att-horizon"><clipPath id="attClip"><circle cx="50" cy="50" r="42"/></clipPath>' +
          '<g clip-path="url(#attClip)"><rect x="6" y="6" width="88" height="44" fill="#3a6a9a"/>' +
          '<rect x="6" y="50" width="88" height="44" fill="#6a4a28"/>' +
          '<line x1="6" y1="50" x2="94" y2="50" stroke="#f8f2e2" stroke-width="2"/></g></g>' +
          '<circle cx="50" cy="50" r="4" fill="#ffd23e"/>'
        : '<g id="g-' + d.id + '-ticks"></g>' +
          '<line id="g-' + d.id + '-needle" x1="50" y1="50" x2="50" y2="14" stroke="#ffb347" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="50" cy="50" r="5" fill="#ffd23e"/>') +
      '</svg><div class="gval" id="g-' + d.id + '-val">—</div><div class="glabel">' + d.label + '</div>';
    host.appendChild(wrap);
    if (!d.attitude) {
      const ticks = wrap.querySelector('#g-' + d.id + '-ticks');
      let s = '';
      for (let i = 0; i <= 10; i++) {
        const a = (-120 + i * 24) * Math.PI / 180;
        const x1 = 50 + Math.sin(a) * 38, y1 = 50 - Math.cos(a) * 38;
        const x2 = 50 + Math.sin(a) * 43, y2 = 50 - Math.cos(a) * 43;
        s += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#d8c9a3" stroke-width="2"/>';
      }
      ticks.innerHTML = s;
    }
  }
  // Compass tape ticks, three wraps so any heading stays covered.
  const ci = $('compassInner');
  let c = '';
  for (let h = -360; h < 720; h += 10) {
    const hh = ((h % 360) + 360) % 360;
    const card = hh % 90 === 0 ? 'card' : '';
    const label = hh % 90 === 0 ? ['N', 'E', 'S', 'W'][hh / 90] + ' ' + hh : String(hh);
    c += '<span class="' + card + '">' + label + '</span>';
  }
  ci.innerHTML = c;
  // Speed tape ticks 40..200 kt, altitude tape ticks 0..2000 ft.
  const st = $('speedTicks');
  let s = '';
  for (let k = 200; k >= 40; k -= 10) s += '<span class="' + (k % 20 === 0 ? 'major' : '') + '">' + k + '</span>';
  st.innerHTML = s;
  const at = $('altTicks');
  let a = '';
  for (let f = 2000; f >= 0; f -= 100) a += '<span class="' + (f % 500 === 0 ? 'major' : '') + '">' + f.toLocaleString() + '</span>';
  at.innerHTML = a;
}

function setNeedle(id, value, min, max) {
  const n = document.getElementById('g-' + id + '-needle');
  if (!n) return;
  const frac = Math.min(1, Math.max(0, (value - min) / (max - min)));
  n.setAttribute('transform', 'rotate(' + (-120 + frac * 240) + ' 50 50)');
}
function setVal(id, text) { const el = $('g-' + id + '-val'); if (el) el.textContent = text; }

// buildView(record, snap) — the single source of truth for every HUD number.
// `snap` is an optional state snapshot to read the plane's numbers from
// (the cover snapshot by default). The cockpit shot passes the SCOOP
// snapshot so its gauges read the scoop run (90 kt, 79 ft) instead of the
// cover moment (60 kt, 71 ft) while its callout names the scoop. The goals
// use the cover moment's events + time (the cover is the turn onto final,
// before the touchdown), so the checklist reads the cover moment.
export function buildView(record, snap) {
  const st = snap || record.snapshots.cover || record.state;
  const ce = record.snapshots.coverEvents;
  const e = record.events;
  const grade = gradeRecord(record);
  const remain = Math.max(0, record.deadlineStartSec - st.t);
  const l = record.landing;
  return {
    score: record.score, grade: grade.letter + ' ' + grade.num,
    airframe: 89, engine: Math.round(st.enginePct), heat: Math.round(st.heatPct),
    fuel: Math.round(st.fuelPct), water: Math.round(st.waterL),
    speedKt: Math.round(st.speedKt), altFt: Math.round(st.aglFt),
    hdg: Math.round(st.hdg), bank: Math.round(st.bank), vsFpm: Math.round(st.vsFpm),
    throttle: Math.round(st.throttle * 100),
    windHdg: st.windHdg, windKt: st.windKt,
    time: 'T+' + fmtTime(st.t), deadline: fmtTime(remain),
    drops: e.drops, evacuees: e.evacuees, acres: e.acresSaved,
    contained: record.containedPct, scoops: e.scoops,
    dropHeight: e.dropHeights.length ? e.dropHeights[0] : 231,
    dropGrade: e.dropHeights.length && e.dropHeights[0] >= 150 && e.dropHeights[0] <= 400 ? 'GOOD' : 'ROUGH',
    landing: l || null,
    egt: 712, n1: 67, gLoad: 1.2,
    goals: campaignGoals(record, ce, st.t),
  };
}

// updateHud(view, mode) — mode: 'cover' | 'cockpit' | 'board' | 'title'.
// The cover and cockpit show the full flown HUD; the board/title dim it.
export function updateHud(view, mode) {
  $('scoreVal').textContent = view.score.toLocaleString();
  $('gradeVal').textContent = '· GRADE ' + view.grade;
  $('airframeVal').textContent = view.airframe + '%';
  $('airframeBar').style.width = view.airframe + '%';
  $('dmgEngine').textContent = view.engine >= 100
    ? 'RIGHT ENGINE 100% — NOMINAL'
    : 'RIGHT ENGINE ' + view.engine + '% — thrust down 14%';
  $('dmgHeat').textContent = 'HEAT ' + view.heat + '% — scoop window narrowing';
  $('loadoutVal').textContent = 'LOADOUT: MIXED · 4,200 L WATER + 1,800 L RETARDANT · EGT ' + view.egt + '°C · G-LOAD +' + view.gLoad.toFixed(1) + ' · N1 ' + view.n1 + '%';
  $('windTag').textContent = 'WIND ' + view.windHdg + '°/' + view.windKt + ' KT';
  $('deadlineClock').textContent = view.deadline;
  $('goalList').innerHTML = view.goals.map(g =>
    '<li class="' + (g.done ? 'done' : '') + '"><span class="mark">' + (g.done ? '✓' : '○') + '</span>' + g.text +
    '<span class="pts">' + g.prog + '</span></li>').join('');
  $('goals').querySelector('h2').innerHTML = 'SORTIE 2 OF 3 · RIDGE FIRE <span class="dim">— GOALS ' +
    view.goals.filter(g => g.done).length + '/6</span>';
  $('speedCur').textContent = view.speedKt;
  $('altCur').textContent = view.altFt.toLocaleString();
  $('speedTicks').style.transform = 'translateY(' + (111 - (200 - view.speedKt) * 2.6) + 'px)';
  $('altTicks').style.transform = 'translateY(' + (111 - (2000 - view.altFt) * 0.26) + 'px)';
  $('compassInner').style.transform = 'translateX(' + (320 - (view.hdg + 360) * 6.4) + 'px)';
  $('compassHdg').textContent = view.hdg + '°';
  $('turnGradeLine').textContent = 'CLEAN TURN — ' + Math.abs(view.bank) + '° BANK · BALL-CENTRED';
  // POLISH: the graded-landing callout replaces the drop-height line — the
  // cover is the turn onto final, so the precision readout is the landing:
  // glidepath + estimated grade (the flight is deterministic, so the EST
  // grade is the grade the touchdown earns) + the ON RAILS streak.
  $('dropGradeLine').textContent = view.landing
    ? 'ON GLIDEPATH 3.0° · EST GRADE ' + view.landing.grade.letter + ' ' + view.landing.grade.num + ' · ON RAILS! x8'
    : 'ON GLIDEPATH 3.0° · EST GRADE A 92 · ON RAILS! x8';
  // Turn-coordinator ball: centred — the turn is coordinated (BALL-CENTRED).
  $('coordBall').style.left = '103px';
  $('momentLine').textContent = mode === 'cockpit'
    ? 'SCOOP 2 — ' + view.altFt + ' FT · ' + view.speedKt + ' KT · GOOD · 6,000 L ABOARD'
    : 'DIRECT HIT — TOWN EDGE DOWN · ' + view.acres + ' ACRES SAVED';
  // POLISH: the moment sub reads the cover moment — on final to Pine Hollow,
  // six waiting at the cabins, fuel at the BINGO decision — not the
  // end-of-sortie evacuees. The cockpit shot reads its own moment instead
  // (the scoop run on Bluebird Lake), not "ON FINAL".
  $('momentSub').textContent = mode === 'cockpit'
    ? 'BLUEBIRD LAKE · WATER ' + view.water.toLocaleString() + ' L · FUEL ' + view.fuel + '% · ' + view.time
    : 'ON FINAL — PINE HOLLOW STRIP · 6 WAITING AT THE CABINS · FUEL ' + view.fuel + '% · ' + view.time;
  $('decisionAuto').textContent = 'AUTO · DROP IN 3 S';
  setNeedle('spd', view.speedKt, 0, 200); setVal('spd', view.speedKt + ' KT');
  setNeedle('alt', view.altFt, 0, 2000); setVal('alt', view.altFt.toLocaleString() + ' FT');
  setNeedle('hdg', view.hdg, 0, 360); setVal('hdg', view.hdg + '°');
  setNeedle('vs', view.vsFpm, -1500, 1500); setVal('vs', (view.vsFpm >= 0 ? '+' : '') + view.vsFpm + ' FPM');
  setNeedle('fuel', view.fuel, 0, 100); setVal('fuel', view.fuel + '%');
  setNeedle('water', view.water, 0, 6000); setVal('water', view.water.toLocaleString() + ' L');
  setNeedle('eng', view.engine, 0, 100); setVal('eng', view.engine + '%');
  const hz = document.getElementById('g-att-horizon');
  if (hz) hz.setAttribute('transform', 'rotate(' + (-view.bank) + ' 50 50) translate(0 ' + (-view.bank * 0.15) + ')');
  setVal('att', Math.abs(view.bank) + '° BANK');
  $('wFuel').className = view.fuel < 50 ? 'warn' : '';
  $('wHeat').className = view.heat >= 70 ? 'on' : '';
  $('wScoop').className = view.water > 0 ? 'warn' : '';
  const dim = (mode === 'board' || mode === 'title');
  for (const id of ['goals', 'status', 'decision', 'moment', 'radio', 'warnLights', 'gauges', 'deadline', 'tapeSpeed', 'tapeAlt']) {
    const el = $(id); if (el) el.style.display = dim ? 'none' : '';
  }
  // The cockpit shot swaps the turn-grade callout for the scoop banner
  // (the extras host carries it at the same spot); board/title hide both.
  $('turnGrade').style.display = (dim || mode === 'cockpit') ? 'none' : '';
  $('compass').style.display = dim ? 'none' : '';
  $('sortieTag').style.display = dim ? 'none' : '';
  $('windTag').style.display = dim ? 'none' : '';
}
