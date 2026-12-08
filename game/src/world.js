// The game's rules and state, with no drawing and no browser in it: two 5-a-side teams
// (a goalkeeper and four outfield players each), the ball, goals, the 90-minute clock and
// the full-time whistle. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.

import { BALL, FORMATION, GOAL, GOAL_PAUSE, MATCH_LENGTH, OPPONENTS, PITCH, PLAYER, ROLE_SPEED, STEP, TEAMS } from './config.js';

export const EVENT_GOAL_RED = 1;
export const EVENT_GOAL_BLUE = 2;
export const EVENT_END = 4;
export const EVENT_KICK = 8;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random, options = {}) {
  const players = [];
  for (const team of ['red', 'blue']) {
    for (let i = 0; i < FORMATION[team].length; i += 1) {
      const home = FORMATION[team][i];
      players.push({
        team, role: home.role, number: i + 1,
        homeX: home.x, homeY: home.y,
        x: home.x, y: home.y, vx: 0, vy: 0,
        speed: ROLE_SPEED[home.role],
        stamina: 100, shootCooldown: 0, dribbleCooldown: 0, passCooldown: 0,
      });
    }
  }
  const ball = { x: 640, y: 360, vx: 0, vy: 0 };
  const state = {
    players, ball,
    score: { red: 0, blue: 0 },
    elapsed: 0, phase: 'play', goalTimer: 0,
    lastScorer: null, goalMessage: '',
    controlled: 4, // index into players: the red forward at kick-off
    autoRed: false,
    kickTimer: 0,
    stadium: options.stadium || 'senja',
    opponentIndex: options.opponent ?? 0,
    opponent: OPPONENTS[options.opponent ?? 0],
    stats: { shots: 0, passes: 0, goals: 0 },
    champion: false,
    tournament: {
      enabled: Boolean(options.tournament),
      round: 'semi', // 'semi' | 'final' | 'done'
      opponents: [0, 2], // semifinal vs Biru Malam, final vs Kuning Petir
      match: 0,
      results: [],
    },
  };

  /** Apply an opponent/stadium choice and re-tune the blue team's speed. */
  function applyOpponent() {
    state.opponent = OPPONENTS[state.opponentIndex];
    for (const p of players) {
      if (p.team !== 'blue') continue;
      p.speed = ROLE_SPEED[p.role] * state.opponent.skill;
    }
  }
  applyOpponent();

  function setOptions(opts = {}) {
    if (opts.stadium) state.stadium = opts.stadium;
    if (opts.opponent !== undefined && opts.opponent !== null) {
      state.opponentIndex = opts.opponent;
      applyOpponent();
    }
    if (opts.tournament !== undefined) state.tournament.enabled = Boolean(opts.tournament);
  }

  function resetPositions(kickoffTeam) {
    for (const p of players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.shootCooldown = 0;
      p.dribbleCooldown = 0;
    }
    ball.x = 640;
    ball.y = 360;
    ball.vx = 0;
    ball.vy = 0;
    // The team that conceded kicks off: its forward starts beside the ball.
    const fw = players.find((p) => p.team === kickoffTeam && p.role === 'fw');
    if (fw) { fw.x = 600; fw.y = 360; }
    state.controlled = players.indexOf(players.find((p) => p.team === 'red' && p.role === 'fw'));
  }

  function reset() {
    state.score.red = 0;
    state.score.blue = 0;
    state.elapsed = 0;
    state.phase = 'play';
    state.goalTimer = 0;
    state.lastScorer = null;
    state.goalMessage = '';
    state.kickTimer = 0;
    state.stats = { shots: 0, passes: 0, goals: 0 };
    state.champion = false;
    for (const p of players) p.stamina = 100;
    resetPositions('red');
  }

  /** Start a fresh match against opponent `idx`, keeping the tournament state. */
  function resetMatch(idx) {
    if (idx !== undefined && idx !== null) {
      state.opponentIndex = idx;
      applyOpponent();
    }
    reset();
  }

  /** Start the mini-tournament: semifinal, then the final if Senja wins. */
  function startTournament() {
    state.tournament.enabled = true;
    state.tournament.round = 'semi';
    state.tournament.match = 0;
    state.tournament.results = [];
    resetMatch(state.tournament.opponents[0]);
  }

  /**
   * After a tournament match ends: 'advance' (semifinal won, final next),
   * 'champion' (final won), or 'out' (lost or drew in a knockout match).
   */
  function tournamentResult() {
    if (!state.tournament.enabled) return 'out';
    const won = state.score.red > state.score.blue;
    state.tournament.results.push({
      round: state.tournament.round, opponent: state.opponent.full,
      red: state.score.red, blue: state.score.blue, won,
    });
    if (!won) { state.tournament.round = 'done'; return 'out'; }
    if (state.tournament.round === 'semi') {
      state.tournament.round = 'final';
      state.tournament.match = 1;
      return 'advance';
    }
    state.tournament.round = 'done';
    state.champion = true;
    return 'champion';
  }

  /** The red outfield player nearest the ball — the one the human controls. */
  function nearestRed() {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== 'red' || p.role === 'gk') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return players.indexOf(best);
  }

  function nearestOutfield(team) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team || p.role === 'gk') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 2) { p.vx = 0; p.vy = 0; return; }
    p.vx = (dx / d) * speed;
    p.vy = (dy / d) * speed;
    p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  }

  function shoot(p, power) {
    const dir = TEAMS[p.team].attack;
    // Aim for a corner of the mouth, where the keeper is not standing.
    const goalY = random() < 0.5 ? GOAL.top + 18 : GOAL.bottom - 18;
    const dx = (dir > 0 ? PITCH.x + PITCH.width : PITCH.x) - ball.x;
    const dy = goalY - ball.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    ball.vx = (dx / d) * power;
    ball.vy = (dy / d) * power;
    p.shootCooldown = 0.9;
    return EVENT_KICK;
  }

  function aiAct(p, dt) {
    if (p.shootCooldown > 0) p.shootCooldown -= dt;
    if (p.dribbleCooldown > 0) p.dribbleCooldown -= dt;
    if (p.role === 'gk') {
      // A keeper only reacts when the ball is near his goal; otherwise he holds the
      // middle of the mouth. That keeps shots beatable instead of always saved.
      const gx = p.team === 'red' ? PITCH.x + 26 : PITCH.x + PITCH.width - 26;
      const near = Math.abs(ball.x - gx) < 550;
      // The keeper shades toward the ball but never covers the whole mouth:
      // he sits part-way between the ball's height and the middle.
      const gy = near ? clamp(360 + (ball.y - 360) * 0.45, GOAL.top - 40, GOAL.bottom + 40) : 360;
      moveToward(p, gx, gy, p.speed * 0.8, dt);
      return 0;
    }
    const chaser = nearestOutfield(p.team);
    const ballDist = dist(p.x, p.y, ball.x, ball.y);
    if (p === chaser) {
      // Chase the ball; shoot only when close, in range, and in front of the goal —
      // a shot from a corner can only run along the wall, never into the mouth.
      const goalX = TEAMS[p.team].attack > 0 ? PITCH.x + PITCH.width : PITCH.x;
      const goalDist = Math.abs(ball.x - goalX);
      const inFront = Math.abs(ball.y - 360) < 210;
      if (ballDist < 38 && p.shootCooldown <= 0 && goalDist < 980 && inFront) return shoot(p, BALL.aiShootSpeed);
      // Dribble: nudge the ball upfield toward the opponent's goal, and back
      // toward the middle when it is pinned near a corner.
      if (ballDist < 40 && p.dribbleCooldown <= 0) {
        ball.vx += TEAMS[p.team].attack * 260;
        ball.vy += clamp((360 - ball.y) * 1.2, -180, 180);
        p.dribbleCooldown = 0.35;
      }
      moveToward(p, ball.x, ball.y, p.speed, dt);
      return 0;
    }
    // Everyone else drifts back toward their home spot, biased toward the ball's side.
    const tx = p.homeX + (ball.x - 640) * 0.18;
    const ty = p.homeY + (ball.y - 360) * 0.25;
    moveToward(p, tx, ty, p.speed * 0.7, dt);
    return 0;
  }

  function collideBall(p) {
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const min = PLAYER.radius + BALL.radius;
    if (d >= min || d === 0) return;
    const nx = dx / d;
    const ny = dy / d;
    ball.x = p.x + nx * min;
    ball.y = p.y + ny * min;
    // The ball takes the player's momentum plus a nudge outward.
    const push = Math.sqrt(p.vx * p.vx + p.vy * p.vy) * 0.9 + 60;
    ball.vx = nx * push + p.vx * 0.4;
    ball.vy = ny * push + p.vy * 0.4;
  }

  function stepBall(dt) {
    const damp = Math.pow(0.55, dt);
    ball.vx *= damp;
    ball.vy *= damp;
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    // A ball pinned in a corner (against a side wall and a top/bottom wall, outside
    // the goal mouth) gets a gentle nudge back toward the middle, so play can
    // never stall with everyone crowded into one corner.
    const nearSide = ball.x < PITCH.x + 40 || ball.x > PITCH.x + PITCH.width - 40;
    const nearEnd = ball.y < PITCH.y + 40 || ball.y > PITCH.y + PITCH.height - 40;
    if (nearSide && nearEnd && (ball.y < GOAL.top || ball.y > GOAL.bottom)) {
      ball.vx += (ball.x < 640 ? 1 : -1) * 9;
      ball.vy += (ball.y < 360 ? 1 : -1) * 9;
    }
    // Top and bottom walls always bounce.
    if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.7; }
    if (ball.y > PITCH.y + PITCH.height - BALL.radius) { ball.y = PITCH.y + PITCH.height - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.7; }
  }

  /** One fixed step. `input` is {dx, dy, shoot} for the controlled red player. */
  function step(dt, input) {
    let events = 0;
    if (state.phase === 'goal') {
      // Celebration: the ball stays where it crossed the line instead of
      // flying on past the goal, so the goal frame always shows it in the net.
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        state.phase = 'play';
        resetPositions(state.lastScorer === 'red' ? 'blue' : 'red');
      }
      return events;
    }
    if (state.phase === 'end') return events;

    state.elapsed += dt;
    if (state.elapsed >= MATCH_LENGTH) {
      state.elapsed = MATCH_LENGTH;
      state.phase = 'end';
      return EVENT_END;
    }

    // The human's player, or the autopilot when staging a screenshot.
    const controlled = players[state.controlled];
    if (state.autoRed) {
      events |= aiAct(controlled, dt);
    } else {
      if (controlled.shootCooldown > 0) controlled.shootCooldown -= dt;
      if (controlled.passCooldown > 0) controlled.passCooldown -= dt;
      // Sprint (Shift): 35% faster while stamina lasts, then it drains away.
      const sprinting = Boolean(input.sprint) && controlled.stamina > 0;
      if (sprinting) controlled.stamina = Math.max(0, controlled.stamina - 30 * dt);
      else controlled.stamina = Math.min(100, controlled.stamina + 12 * dt);
      const speed = controlled.speed * (sprinting ? 1.35 : 1);
      const len = Math.sqrt(input.dx * input.dx + input.dy * input.dy) || 1;
      const moving = input.dx !== 0 || input.dy !== 0;
      controlled.vx = moving ? (input.dx / len) * speed : 0;
      controlled.vy = moving ? (input.dy / len) * speed : 0;
      controlled.x = clamp(controlled.x + controlled.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
      controlled.y = clamp(controlled.y + controlled.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
      const nearBall = dist(controlled.x, controlled.y, ball.x, ball.y) < 46;
      if (input.pass && controlled.passCooldown <= 0 && nearBall) {
        // Pass (X): roll the ball to the red teammate furthest upfield.
        let best = null;
        let bestScore = -Infinity;
        for (const p of players) {
          if (p.team !== 'red' || p === controlled || p.role === 'gk') continue;
          const s = p.x - controlled.x + (p.role === 'fw' ? 60 : 0);
          if (s > bestScore) { bestScore = s; best = p; }
        }
        if (best) {
          const dx = best.x - ball.x;
          const dy = best.y - ball.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          ball.vx = (dx / d) * 560;
          ball.vy = (dy / d) * 560;
          controlled.passCooldown = 0.6;
          state.stats.passes += 1;
          events |= EVENT_KICK;
        }
      } else if (input.shoot && controlled.shootCooldown <= 0 && nearBall) {
        state.stats.shots += 1;
        events |= shoot(controlled, BALL.shootSpeed);
      }
    }

    // Everyone else plays itself.
    for (const p of players) {
      if (p === controlled) continue;
      events |= aiAct(p, dt);
    }

    // Ball meets players, then moves.
    for (const p of players) collideBall(p);
    stepBall(dt);

    // Goals: the ball must cross the line inside the mouth. (The bounce below
    // clamps the ball at the line, so the crossing test has to sit at the line
    // itself — a threshold past it could never be reached.)
    if (ball.x < PITCH.x && ball.y > GOAL.top && ball.y < GOAL.bottom) {
      state.score.blue += 1;
      state.lastScorer = 'blue';
      state.goalMessage = `${state.opponent.full} mencetak gol!`;
      state.phase = 'goal';
      state.goalTimer = GOAL_PAUSE;
      return events | EVENT_GOAL_BLUE;
    }
    if (ball.x > PITCH.x + PITCH.width && ball.y > GOAL.top && ball.y < GOAL.bottom) {
      state.score.red += 1;
      state.stats.goals += 1;
      state.lastScorer = 'red';
      state.goalMessage = 'Senja FC mencetak gol!';
      state.phase = 'goal';
      state.goalTimer = GOAL_PAUSE;
      return events | EVENT_GOAL_RED;
    }
    // Outside the mouth, the goal lines bounce the ball back.
    if (ball.x < PITCH.x + BALL.radius) { ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x > PITCH.x + PITCH.width - BALL.radius) { ball.x = PITCH.x + PITCH.width - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.7; }

    // Control switches to the red outfield player nearest the ball.
    state.controlled = nearestRed();
    return events;
  }

  reset();
  return { state, reset, step, setOptions, resetMatch, startTournament, tournamentResult };
}
