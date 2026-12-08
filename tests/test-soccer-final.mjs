// Ronde final: the ball must never stall, and the possession stat must be sane.
// 1. Anti-stall: in every autopilot match the ball keeps moving — no 10 s
//    window (outside goal celebrations, where the ball is meant to sit in
//    the net) in which it moves less than 30 px, and its bounding box covers
//    most of the pitch. Before this fix a match sat at (49,105) for 70 s
//    with two players frozen around it.
// 2. Possession: the end-screen share must land in a plausible band
//    (20–80%) in every match — before this fix it showed 90/10 either way
//    in a 2-1 final, because one team kept the ball for the whole match.
import { createWorld } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { STEP } from '../game/src/config.js';

let pass = 0;
let fail = 0;
function check(name, ok, detail = '') {
  if (ok) { pass += 1; console.log('PASS', name, detail); }
  else { fail += 1; console.log('FAIL', name, detail); }
}

for (let t = 0; t < 8; t += 1) {
  const w = createWorld(createRandom(500 + t), { opponent: t % 4 });
  w.state.autoRed = true;
  const samples = []; // {x, y} each second, play phase only
  for (let i = 0; i < 60 * 150; i += 1) {
    const ev = w.step(STEP, { dx: 0, dy: 0, shoot: false });
    if (i % 60 === 0 && w.state.phase === 'play') samples.push({ x: w.state.ball.x, y: w.state.ball.y });
    if (ev & 4) break;
  }
  // Longest stretch the ball barely moved (consecutive 1 s samples < 5 px apart).
  let worstStill = 0;
  let run = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const d = Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y);
    run = d < 5 ? run + 1 : 0;
    worstStill = Math.max(worstStill, run);
  }
  const xs = samples.map((s) => s.x);
  const ys = samples.map((s) => s.y);
  const cover = (Math.max(...xs) - Math.min(...xs)) + (Math.max(...ys) - Math.min(...ys));
  const s = w.state.stats;
  const possRed = Math.round((s.possessionRed / (s.possessionRed + s.possessionBlue)) * 100);
  check(`match ${t}: ball never still 10 s (worst ${worstStill} s)`, worstStill < 10, `score ${w.state.score.red}-${w.state.score.blue}`);
  check(`match ${t}: ball covers the pitch (${cover.toFixed(0)} px)`, cover > 900);
  check(`match ${t}: possession plausible (${possRed}%)`, possRed >= 20 && possRed <= 80);
}

console.log(fail === 0 ? 'ALL FINAL TESTS PASSED' : `${fail} FINAL TESTS FAILED`);
process.exit(fail === 0 ? 0 : 1);
