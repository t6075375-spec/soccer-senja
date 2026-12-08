// Ronde 9: fresh-eyes review of the four screenshots.
// 1. Players never stack exactly on top of each other — in open play or in
//    the goal huddle (the goal screenshot once showed two red shirts as one
//    token). 2. The tournament final is clearly harder than the semifinal:
//    with both teams on autopilot, red must win the semifinal far more often
//    than the final, or the two rounds feel identical.
import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { STEP } from '../game/src/config.js';

let pass = 0;
let fail = 0;
function check(name, ok) {
  if (ok) { pass += 1; console.log('PASS', name); }
  else { fail += 1; console.log('FAIL', name); }
}

function minPairDist(state) {
  const ps = state.players;
  let m = Infinity;
  for (let i = 0; i < ps.length; i += 1) {
    for (let j = i + 1; j < ps.length; j += 1) {
      const dx = ps[i].x - ps[j].x;
      const dy = ps[i].y - ps[j].y;
      m = Math.min(m, Math.sqrt(dx * dx + dy * dy));
    }
  }
  return m;
}

// 1a. Open play: sample the closest pair every second over a full match.
{
  const w = createWorld(createRandom(11));
  w.state.autoRed = true;
  let worst = Infinity;
  for (let i = 0; i < 60 * 95; i += 1) {
    const ev = w.step(STEP, { dx: 0, dy: 0, shoot: false });
    if (i % 60 === 0) worst = Math.min(worst, minPairDist(w.state));
    if (ev & 4) break;
  }
  console.log('worst pairwise distance in open play:', worst.toFixed(1));
  check('no two players closer than 28 px in open play', worst >= 28);
}

// 1b. Goal huddle: force a goal and watch the celebration — the four
// celebrating outfield players gather on a ring, never on one point.
{
  const w = createWorld(createRandom(12));
  w.state.autoRed = true;
  // Play until a goal happens (autopilot scores within ~40 s usually).
  let goalSeen = false;
  let worst = Infinity;
  for (let i = 0; i < 60 * 60 && !goalSeen; i += 1) {
    const ev = w.step(STEP, { dx: 0, dy: 0, shoot: false });
    if (w.state.phase === 'goal') {
      goalSeen = true;
      for (let k = 0; k < 60 * 4; k += 1) {
        w.step(STEP, { dx: 0, dy: 0, shoot: false });
        if (k % 15 === 0) worst = Math.min(worst, minPairDist(w.state));
      }
    }
    if (ev & 4) break;
  }
  console.log('goal seen:', goalSeen, '| worst pairwise distance in huddle:', worst === Infinity ? 'n/a' : worst.toFixed(1));
  check('a goal happened to test the huddle', goalSeen);
  check('no two players closer than 28 px in the huddle', worst >= 28);
}

// 2. Tournament difficulty: semifinal (vs Biru Malam, skill 1.0) vs final
// (vs Kuning Petir, skill 1.06 + final boost). Both teams on autopilot, so
// the only difference is the opponent skill — the final must be clearly
// harder, or the two rounds feel the same. (Absolute autopilot rates are
// low — the autopilot is a weak player; a decent player with aimed mouse
// shots won tournaments 5/20 in round 5 — so the bar here is the gap
// between the rounds, not the autopilot winning half its games.)
{
  const N = 40;
  function playMatch(w) {
    w.state.autoRed = true;
    for (let i = 0; i < 60 * 95; i += 1) {
      const ev = w.step(STEP, { dx: 0, dy: 0, shoot: false });
      if (ev & 4) break;
    }
    return w.state.score.red > w.state.score.blue;
  }
  let semiWins = 0;
  for (let t = 0; t < N; t += 1) {
    const w = createWorld(createRandom(100 + t), { tournament: true });
    w.startTournament();
    if (playMatch(w)) semiWins += 1;
  }
  // Finals directly: force a semifinal win, then play the final.
  let finalWins = 0;
  for (let t = 0; t < N; t += 1) {
    const w = createWorld(createRandom(200 + t), { tournament: true });
    w.startTournament();
    w.state.score.red = 2; w.state.score.blue = 1;
    if (w.tournamentResult() !== 'advance') continue;
    w.resetMatch(w.state.tournament.opponents[1]);
    if (playMatch(w)) finalWins += 1;
  }
  const semiRate = semiWins / N;
  const finalRate = finalWins / N;
  console.log(`semifinal win rate: ${semiWins}/${N} (${Math.round(semiRate * 100)}%) | final win rate: ${finalWins}/${N} (${Math.round(finalRate * 100)}%)`);
  check('semifinal is winnable (autopilot wins at least a quarter)', semiRate >= 0.25);
  check('final is clearly harder than semifinal (at least 15 points lower)', semiRate - finalRate >= 0.15);

  // Deterministic check of the mechanism: the final opponent is faster.
  const ws = createWorld(createRandom(1), { tournament: true });
  ws.startTournament();
  const semiSpeed = ws.state.players.find((p) => p.team === 'blue' && p.role === 'fw').speed;
  ws.state.score.red = 2; ws.state.score.blue = 1;
  ws.tournamentResult();
  ws.resetMatch(ws.state.tournament.opponents[1]);
  const finalSpeed = ws.state.players.find((p) => p.team === 'blue' && p.role === 'fw').speed;
  console.log(`blue FW speed: semifinal ${semiSpeed.toFixed(1)} vs final ${finalSpeed.toFixed(1)}`);
  check('final opponent is faster than semifinal opponent', finalSpeed > semiSpeed);
}


console.log(fail === 0 ? 'ALL R9 TESTS PASSED' : `${fail} R9 TESTS FAILED`);
process.exit(fail === 0 ? 0 : 1);
