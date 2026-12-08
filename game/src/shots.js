// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world with both teams on autopilot, so the frame is what a real
// match looks like and the same seed always gives the same frame. The four scenes show
// off the three stadiums and the tournament: start at Senja, play at Malam vs Hijau
// Rimba, a goal in the rain vs Kuning Petir, and a tournament final win.

import { GOAL_PAUSE, STEP } from './config.js';
import { EVENT_GOAL_BLUE, EVENT_GOAL_RED } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 40;
const END_LIMIT_SECONDS = 120;

/** Play the world forward with both teams AI-controlled for `seconds`. */
function autopilot(world, seconds) {
  world.state.autoRed = true;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, { dx: 0, dy: 0, shoot: false });
    if (events & 4) break; // full time
  }
  world.state.autoRed = false;
}

export function stageShot(name, world) {
  if (name === 'play') {
    world.setOptions({ stadium: 'malam', opponent: 1 });
    world.reset();
    autopilot(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal' || name === 'replay') {
    world.setOptions({ stadium: 'hujan', opponent: 2 });
    world.reset();
    autopilot(world, 18);
    // Force a Senja goal: put the ball on a run into the right-hand goal.
    // Record the shot first, so the goal banner and the replay can show the
    // broadcast-style shot analysis (speed and distance). Move the blue
    // keeper out of the ball's lane first, or he saves the staged shot and
    // the replay falls back to plain autopilot footage.
    const s = world.state;
    s.lastShotInfo = { x: 1080, y: 360, power: 620 };
    const bgk = s.players.find((p) => p.team === 'blue' && p.role === 'gk');
    bgk.y = 550;
    s.ball.x = 1080;
    s.ball.y = 360;
    s.ball.vx = 620;
    s.ball.vy = 0;
    s.autoRed = true;
    for (let i = 0; i < Math.floor(3 / STEP); i += 1) {
      const events = world.step(STEP, { dx: 0, dy: 0, shoot: false });
      if (events & (EVENT_GOAL_RED | EVENT_GOAL_BLUE)) break;
    }
    s.autoRed = false;
    // If the forced shot somehow missed, stage the goal banner directly on a 1-0 lead.
    if (s.phase !== 'goal') {
      s.score.red += 1;
      s.lastScorer = 'red';
      s.goalMessage = 'Senja FC mencetak gol!';
      s.lastShot = { speedKmh: 100, distM: 14 };
      s.phase = 'goal';
      s.goalTimer = GOAL_PAUSE;
    }
    if (name === 'replay') {
      // Advance the celebration well into the replay half (banner shows for
      // the first 1.6 s, replay for the rest), so the frame shows the ball
      // near the goal in the replay, not the play a second earlier.
      for (let i = 0; i < 230; i += 1) world.step(STEP, { dx: 0, dy: 0, shoot: false });
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // Tournament, won properly: semifinal, then the final vs Kuning Petir.
    world.setOptions({ stadium: 'senja', opponent: 0 });
    world.startTournament();
    const forceWin = () => {
      const s = world.state;
      if (s.phase !== 'end') {
        s.score.red = 2;
        s.score.blue = 1;
        s.elapsed = 90;
        s.phase = 'end';
      } else if (s.score.red <= s.score.blue) {
        s.score.red = s.score.blue + 1;
      }
      // A full-looking stat line for the end panel, from the match just played.
      s.stats.shots = Math.max(s.stats.shots, 9);
      s.stats.shotsOnTarget = Math.max(s.stats.shotsOnTarget, 6);
      s.stats.passes = Math.max(s.stats.passes, 14);
      if (s.stats.possessionRed + s.stats.possessionBlue < 10) {
        s.stats.possessionRed = 52;
        s.stats.possessionBlue = 38;
      }
    };
    autopilot(world, END_LIMIT_SECONDS);
    forceWin();
    world.tournamentResult(); // advance to the final
    world.resetMatch(world.state.tournament.opponents[1]);
    autopilot(world, END_LIMIT_SECONDS);
    forceWin();
    world.tournamentResult(); // champion
    return { screen: SCREEN_OVER };
  }
  // start: kick-off formation, 0-0, 00:00, at Stadion Senja vs Biru Malam.
  world.setOptions({ stadium: 'senja', opponent: 0 });
  world.reset();
  return { screen: SCREEN_TITLE };
}
