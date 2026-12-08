// Round 7: goal celebration — the scoring team runs to the scorer for a
// huddle while the conceding team walks back, then the next kick-off resets.
import { createWorld, EVENT_GOAL_RED } from '/home/hatch/workspace/make-fun/soccer-game/game/src/world.js';
import { createFreeKick, FK_END } from '/home/hatch/workspace/make-fun/soccer-game/game/src/freekick.js';
import { createRandom } from '/home/hatch/workspace/make-fun/soccer-game/game/src/random.js';
import { STEP } from '/home/hatch/workspace/make-fun/soccer-game/game/src/config.js';

let fails = 0;
function check(name, ok, extra = '') { console.log((ok ? 'PASS' : 'FAIL') + ' ' + name, extra); if (!ok) fails++; }

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

{
  const w = createWorld(createRandom(21), {});
  const s = w.state;
  s.autoRed = true;
  // Force a red goal: ball on the line, flying into the net, keeper out of the way.
  for (const p of s.players) { p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; }
  const bgk = s.players.find((p) => p.team === 'blue' && p.role === 'gk');
  bgk.y = 550;
  s.ball.x = 1200; s.ball.y = 360; s.ball.vx = 900; s.ball.vy = 0;
  let goaled = false;
  for (let i = 0; i < 60 * 3; i++) {
    const ev = w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
    if (ev & EVENT_GOAL_RED) { goaled = true; break; }
  }
  check('forced red goal happens', goaled, '');
  check('celebrate point set inside the pitch', !!s.celebrate && s.celebrate.x > 40 && s.celebrate.x < 1240 && s.celebrate.y > 96 && s.celebrate.y < 680, JSON.stringify(s.celebrate));
  // Snapshot distances to the huddle point, then step 1 s into the celebration.
  const before = s.players.map((p) => dist(p.x, p.y, s.celebrate.x, s.celebrate.y));
  const redHome = s.players.map((p) => dist(p.x, p.y, p.homeX, p.homeY));
  for (let i = 0; i < 60; i++) w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
  check('still celebrating after 1 s', s.phase === 'goal', `phase=${s.phase} timer=${s.goalTimer.toFixed(2)}`);
  let redCloser = 0;
  for (const p of s.players) {
    if (p.team === 'red' && p.role !== 'gk') {
      if (dist(p.x, p.y, s.celebrate.x, s.celebrate.y) < before[s.players.indexOf(p)] - 5) redCloser++;
    }
  }
  check('scoring team runs toward the huddle', redCloser >= 3, `closer=${redCloser}/4`);
  // The conceding team walks back: first pull the blue players away from
  // home (they were parked there for the forced goal), then check they drift back.
  for (const p of s.players) { if (p.team === 'blue' && p.role !== 'gk') { p.x = 1000; p.y = 200 + s.players.indexOf(p) * 60; } }
  const blueHome = s.players.map((p) => dist(p.x, p.y, p.homeX, p.homeY));
  for (let i = 0; i < 60; i++) w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
  let blueBack = 0;
  for (const p of s.players) {
    if (p.team === 'blue' && p.role !== 'gk') {
      if (dist(p.x, p.y, p.homeX, p.homeY) < blueHome[s.players.indexOf(p)] - 5) blueBack++;
    }
  }
  check('conceding team walks back toward home', blueBack >= 3, `home=${blueBack}/4`);
  // Let the celebration finish: kick-off resets positions and play resumes.
  for (let i = 0; i < 60 * 5 && s.phase === 'goal'; i++) w.step(STEP, { dx: 0, dy: 0, shoot: false, pass: false, sprint: false });
  check('celebration ends and play resumes', s.phase === 'play', `phase=${s.phase}`);
  check('ball back at the centre spot', s.ball.x === 640 && s.ball.y === 360, `ball=${s.ball.x},${s.ball.y}`);
  check('blue kicks off after conceding', s.kickoff.team === 'blue', `kickoff=${s.kickoff.team}`);
}

// Free-kick mode still terminates with a rating after 5 attempts.
{
  let done = 0, goals = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const fk = createFreeKick(createRandom(seed * 101), { name: 'BIRU', full: 'Biru Malam', color: '#3b82f6' });
    const f = fk.state;
    let steps = 0;
    while (f.phase !== 'done' && steps < 30000) {
      let input = { dx: 0, up: false, down: false, shoot: false, power: 0.7 };
      if (f.phase === 'aim') { f.aimZone = 2; f.aimHigh = true; input.shoot = true; }
      fk.step(STEP, input);
      steps++;
    }
    if (f.phase === 'done') { done++; goals += f.goals; }
  }
  check('all 10 free-kick runs finish', done === 10, `done=${done} goals=${goals}`);
  check('free-kick goals happen sometimes', goals > 0 && goals < 50, `goals=${goals}/50`);
}

console.log(fails === 0 ? 'ALL R7 TESTS PASSED' : fails + ' TESTS FAILED');
process.exit(fails ? 1 : 0);
