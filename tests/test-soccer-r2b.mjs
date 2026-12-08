import { createWorld, EVENT_GOAL_RED, EVENT_END } from '/home/hatch/workspace/make-fun/soccer-game/game/src/world.js';
import { createPenalty, PEN_END, PEN_GOAL_BLUE, PEN_GOAL_RED } from '/home/hatch/workspace/make-fun/soccer-game/game/src/penalty.js';
import { createRandom } from '/home/hatch/workspace/make-fun/soccer-game/game/src/random.js';
import { STEP } from '/home/hatch/workspace/make-fun/soccer-game/game/src/config.js';

let fails = 0;
function check(name, ok, extra='') { console.log((ok?'PASS':'FAIL')+' '+name, extra); if(!ok) fails++; }

// --- Penalty: full shootouts terminate with a winner, scores consistent. ---
{
  let sudden = 0, done = 0, winners = { red: 0, blue: 0 };
  for (let seed = 1; seed <= 20; seed++) {
    const w = createWorld(createRandom(seed), {});
    const pen = createPenalty(createRandom(seed * 7919), w.state.opponent);
    const p = pen.state;
    let steps = 0;
    while (p.phase !== 'done' && steps < 20000) {
      let input = { dx: 0, up: false, down: false, shoot: false };
      if (p.phase === 'aim') {
        // Vary the aim: cycle zones, sometimes high.
        p.aimZone = (steps / 60) % 5 | 0;
        p.aimHigh = (steps % 120) < 60;
        input = { dx: 0, up: p.aimHigh, down: !p.aimHigh, shoot: true };
      } else if (p.phase === 'keeper') {
        // Keeper guesses a corner and waits.
        input = { dx: ((steps % 3) - 1), up: false, down: false, shoot: false };
      }
      pen.step(STEP, input);
      steps++;
    }
    if (p.phase === 'done') {
      done++;
      winners[p.winner]++;
      if (p.suddenDeath) sudden++;
      check(`shootout seed ${seed} ends valid`, p.redScore <= p.kicksRed && p.blueScore <= p.kicksBlue && p.redScore !== p.blueScore && (p.winner === 'red') === (p.redScore > p.blueScore), `score=${p.redScore}-${p.blueScore} kicks=${p.kicksRed}-${p.kicksBlue} sd=${p.suddenDeath} rounds=${p.round}`);
    } else {
      check(`shootout seed ${seed} terminates`, false, `phase=${p.phase} steps=${steps}`);
    }
  }
  check('all 20 shootouts done', done === 20, `done=${done} winners=${JSON.stringify(winners)} suddenDeath=${sudden}`);
  check('sudden death happens sometimes', sudden > 0, `sudden=${sudden}`);
}

// --- Penalty: keeper that guesses right saves; wrong guess concedes. ---
{
  const w = createWorld(createRandom(3), {});
  const pen = createPenalty(() => 0.9, w.state.opponent); // random() always 0.9: read=false, keeperZone=floor(0.9*5)=4
  const p = pen.state;
  p.aimZone = 4; // shoot where the keeper guesses -> saved
  pen.step(STEP, { dx: 0, up: false, down: false, shoot: true });
  for (let i = 0; i < 60; i++) pen.step(STEP, { dx: 0, up: false, down: false, shoot: false });
  check('keeper guessing the zone saves it', p.lastResult.includes('Terselamatkan') && p.redScore === 0 && p.kicksRed === 1, p.lastResult);
  const pen2 = createPenalty(() => 0.9, w.state.opponent);
  const q = pen2.state;
  q.aimZone = 0; // shoot far from the keeper's guess -> goal
  pen2.step(STEP, { dx: 0, up: false, down: false, shoot: true });
  for (let i = 0; i < 60; i++) pen2.step(STEP, { dx: 0, up: false, down: false, shoot: false });
  check('keeper guessing wrong concedes', q.redScore === 1 && q.kicksRed === 1, q.lastResult);
}

// --- World: replay snapshots accumulate, goal records shot analysis. ---
{
  const w = createWorld(createRandom(11), {});
  w.state.autoRed = true;
  for (let i = 0; i < 60 * 3; i++) w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
  check('replay snapshots recorded', w.state.replay.length > 20, `snaps=${w.state.replay.length}`);
  check('replay snapshot shape', w.state.replay[0].ball && w.state.replay[0].players.length === 10, `players=${w.state.replay[0].players.length}`);
  // Force a goal with a recorded shot. (autoRed must be off here, or the AI
  // takes over the controlled player and ignores the shoot input.)
  // A goal may have just been scored in the 3 s of autopilot: the shoot
  // step would be swallowed by the goal celebration, so wait for play to
  // resume first — and clear the shoot cooldown, or the autopilot's last
  // shot blocks this one.
  const s = w.state;
  s.autoRed = false;
  for (let i = 0; i < 60 * 6 && s.phase === 'goal'; i++) w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
  check('play resumed before the charged shot', s.phase === 'play', `phase=${s.phase}`);
  // Clear the pitch first: no opponent may touch the ball in the same step.
  for (const p of s.players) { if (p.team === 'blue') { p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; } }
  const c = s.players[s.controlled];
  c.shootCooldown = 0;
  s.ball.x = c.x + 10; s.ball.y = c.y; s.ball.vx = 0; s.ball.vy = 0;
  w.step(STEP, { dx: 0, dy: 0, shoot: true, pass: false, sprint: false, shootPower: 1000 });
  const speed = Math.hypot(s.ball.vx, s.ball.vy);
  check('charged shot leaves the foot fast', speed > 900, `speed=${speed.toFixed(0)}`);
  // The charged shot may have scored: let the celebration finish first.
  for (let i = 0; i < 60 * 5 && s.phase === 'goal'; i++) w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
  // Move everyone back to their home spots, so no player overlaps the ball
  // and the collision pass cannot shove it away from the goal — and move the
  // blue keeper out of the ball's lane, or this is a fair save, not a goal.
  for (const p of s.players) { p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; }
  const bgk = s.players.find((p) => p.team === 'blue' && p.role === 'gk');
  bgk.y = 550;
  s.ball.x = 1080; s.ball.y = 360; s.ball.vx = 900; s.ball.vy = 0;
  let goaled = false;
  for (let i = 0; i < 60 * 3; i++) {
    const ev = w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
    if (ev & EVENT_GOAL_RED) { goaled = true; break; }
  }
  check('forced goal happens', goaled, '');
  check('goal records shot analysis', !!s.lastShot && s.lastShot.speedKmh > 50 && s.lastShot.speedKmh < 200 && s.lastShot.distM > 0 && s.lastShot.distM < 60, JSON.stringify(s.lastShot));
}

// --- World: human velocity eases in (no snap), control switch is cooled down. ---
{
  const w = createWorld(createRandom(5), {});
  const s = w.state;
  const c = s.players[s.controlled];
  w.step(STEP, { dx: 1, dy: 0, shoot: false, pass: false, sprint: false });
  check('velocity eases toward target', c.vx > 0 && c.vx < c.speed, `vx=${c.vx.toFixed(1)} speed=${c.speed}`);
  check('control cooldown field exists', typeof s.controlCooldown === 'number', `cd=${s.controlCooldown}`);
}

// --- World: full matches still end, with the new fields in place. ---
{
  let goals = 0;
  for (let opp = 0; opp < 4; opp++) {
    const w = createWorld(createRandom(100 + opp), { opponent: opp });
    w.state.autoRed = true;
    let ended = false;
    // Budget 220 s of steps: a match is 90 s of play plus up to ~40 s of
    // 4-second goal celebrations.
    for (let i = 0; i < 60 * 220; i++) {
      const ev = w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
      if (ev & EVENT_END) { ended = true; break; }
    }
    goals += w.state.score.red + w.state.score.blue;
    check(`match vs opponent ${opp} ends`, ended, `score=${w.state.score.red}-${w.state.score.blue}`);
  }
  check('goals still happen', goals > 0, `goals=${goals}`);
}

console.log(fails === 0 ? 'ALL PASS' : `${fails} FAILURES`);
process.exit(fails ? 1 : 0);
