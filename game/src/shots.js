// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world with both teams on autopilot, so the frame is what a real
// match looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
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
  world.reset();
  if (name === 'play') {
    autopilot(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    autopilot(world, 18);
    // Force a Senja goal: put the ball on a run into the right-hand goal.
    const s = world.state;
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
      s.phase = 'goal';
      s.goalTimer = 2.5;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    autopilot(world, END_LIMIT_SECONDS);
    return { screen: world.state.phase === 'end' ? SCREEN_OVER : SCREEN_PLAY };
  }
  // start: kick-off formation, 0-0, 00:00.
  return { screen: SCREEN_TITLE };
}
