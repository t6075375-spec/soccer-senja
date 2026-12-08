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
export const EVENT_PASS = 16;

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
    stats: { shots: 0, passes: 0, goals: 0, shotsOnTarget: 0, possessionRed: 0, possessionBlue: 0 },
    lastKick: { player: -1, at: -1 },
    kickGrace: 0, // steps left in which the ball ignores player collisions
    lastShot: null, // { speedKmh, distM } of the goal just scored, for the replay
    lastShotInfo: null, // { x, y, power } recorded when a shot is taken
    celebrate: null, // {x, y} where the scoring team huddles after a goal
    kickoff: { team: 'red', timer: 0 },
    lastControl: 'red', // team that last had the ball under control — possession accrues to them
    stuckMark: null, // {x, y, t} — anti-stall watch on the ball's position
    finalBoost: false,
    controlCooldown: 0,
    shotCharge: 0, // 0..1 while the human holds Space to charge a shot
    replay: [], // snapshots of ball + players every 0.1 s, last ~4 s, for the replay
    replayTimer: 0,
    champion: false,
    tournament: {
      enabled: Boolean(options.tournament),
      round: 'semi', // 'semi' | 'final' | 'done'
      opponents: [0, 2], // semifinal vs Biru Malam, final vs Kuning Petir
      match: 0,
      results: [],
    },
  };

  /** Apply an opponent/stadium choice and re-tune the blue team's speed.
   * In a tournament final the opponent gets one more boost, so the final
   * genuinely feels harder than the semifinal. */
  function applyOpponent() {
    state.opponent = OPPONENTS[state.opponentIndex];
    const boost = state.finalBoost ? 1.05 : 1;
    for (const p of players) {
      if (p.team !== 'blue') continue;
      p.speed = ROLE_SPEED[p.role] * state.opponent.skill * boost;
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
    // The kicking-off team has the ball until someone else plays it.
    state.lastControl = kickoffTeam;
    state.stuckMark = null;
    state.controlled = players.indexOf(players.find((p) => p.team === 'red' && p.role === 'fw'));
    // A tidy kick-off: the next kick-off is announced for a moment.
    state.kickoff = { team: kickoffTeam, timer: 1.4 };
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
    state.stats = { shots: 0, passes: 0, goals: 0, shotsOnTarget: 0, possessionRed: 0, possessionBlue: 0 };
    state.lastKick = { player: -1, at: -1 };
    state.lastShot = null;
    state.lastShotInfo = null;
    state.celebrate = null;
    state.replay = [];
    state.replayTimer = 0;
    // NOTE: finalBoost is NOT cleared here — resetMatch() runs right after a
    // semifinal win, and clearing it would erase the final's extra difficulty.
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
    state.finalBoost = false;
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
      state.finalBoost = true;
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
    if (d < 2) {
      // Ease to a stop instead of freezing mid-stride.
      const ease = Math.min(1, 10 * dt);
      p.vx += (0 - p.vx) * ease;
      p.vy += (0 - p.vy) * ease;
      p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
      p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
      return;
    }
    // Smooth acceleration: ease toward the target velocity instead of
    // snapping to it, so AI players run like players, not tokens sliding
    // on rails (the human player already eased this way).
    const tvx = (dx / d) * speed;
    const tvy = (dy / d) * speed;
    const ease = Math.min(1, 10 * dt);
    p.vx += (tvx - p.vx) * ease;
    p.vy += (tvy - p.vy) * ease;
    p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  }

  function shoot(p, power, targetY = null) {
    const dir = TEAMS[p.team].attack;
    // A mouse shot aims at the click point: the shot goes where the player
    // pointed, with only a small spread, so aiming at a corner beats the
    // keeper and aiming at the keeper's chest gets saved. A keyboard shot
    // aims for a corner of the mouth, where the keeper is not standing —
    // with a small random spread, so a shot can actually go wide or over
    // the bar instead of every shot in the game being on target.
    let goalY;
    if (targetY !== null && targetY !== undefined) {
      goalY = clamp(targetY + (random() * 2 - 1) * 12, GOAL.top - 20, GOAL.bottom + 20);
    } else {
      goalY = random() < 0.5 ? GOAL.top + 18 : GOAL.bottom - 18;
      goalY += (random() * 2 - 1) * 30;
      goalY = clamp(goalY, GOAL.top - 34, GOAL.bottom + 34);
    }
    const dx = (dir > 0 ? PITCH.x + PITCH.width : PITCH.x) - ball.x;
    const dy = goalY - ball.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    ball.vx = (dx / d) * power;
    ball.vy = (dy / d) * power;
    // A longer recovery after a shot (was 0.9 s): the old value let the AI
    // A longer recovery after a shot (was 0.9 s): the old value let the AI
    // shoot at every opportunity, so autopilot matches ended with absurd
    // stat lines like "Tembakan 44" — a shot every two seconds is not
    // football, and the end screen read as a stat-padding bug.
    p.shootCooldown = 1.5;
    // Two steps of collision grace: the ball is still overlapping the
    // shooter's body in the step the kick is taken, and without this the
    // collision pass would overwrite the shot's speed with a small nudge —
    // every shot in the game used to leave the foot weak.
    state.kickGrace = 2;
    // Remember who kicked, for the kick pulse the renderer draws.
    state.lastKick = { player: players.indexOf(p), at: state.elapsed };
    state.lastShotInfo = { x: ball.x, y: ball.y, power };
    // Count every Senja shot here — the human branch and the AI both shoot
    // through this function, so counting anywhere else misses the AI's shots
    // and the end screen could show more on-target shots than total shots.
    if (p.team === 'red') state.stats.shots += 1;
    // A shot on target is one whose line would cross the goal line inside
    // the mouth (Senja's shots only — the end screen shows Senja's stats).
    if (p.team === 'red' && dx !== 0) {
      const yAtLine = ball.y + (dy / dx) * ((dir > 0 ? PITCH.x + PITCH.width : PITCH.x) - ball.x);
      if (yAtLine > GOAL.top && yAtLine < GOAL.bottom) state.stats.shotsOnTarget += 1;
    }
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
      const gy = near ? clamp(360 + (ball.y - 360) * 0.42, GOAL.top - 40, GOAL.bottom + 40) : 360;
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
      const inFront = Math.abs(ball.y - 360) < 240;
      // The AI only shoots from a real shooting position now (was <1050 px,
      // nearly the whole pitch): long-range pot-shots filled the stat line
      // and rarely troubled the keeper.
      if (ballDist < 38 && p.shootCooldown <= 0 && goalDist < 850 && inFront) return shoot(p, BALL.aiShootSpeed);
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
    // the goal mouth) gets kicked straight back toward the middle, so play can
    // never stall with everyone crowded into one corner. The old gentle
    // nudge (+9/step) could never beat the collideBall push (~300) that pins
    // the ball there: one match sat at (49,105) for 70 s with two players
    // frozen around it. Setting the velocity outright breaks the equilibrium
    // — the ball outruns the defender (380 vs ~285) and play resumes.
    const nearSide = ball.x < PITCH.x + 40 || ball.x > PITCH.x + PITCH.width - 40;
    const nearEnd = ball.y < PITCH.y + 40 || ball.y > PITCH.y + PITCH.height - 40;
    if (nearSide && nearEnd && (ball.y < GOAL.top || ball.y > GOAL.bottom)) {
      ball.vx = (ball.x < 640 ? 1 : -1) * 380;
      ball.vy = (ball.y < 360 ? 1 : -1) * 180;
    }
    // The same wall-hug happens along the top and bottom edges: the ball
    // rolls along the wall for 15+ s with the whole pack glued to it, the
    // players below pushing it back up as fast as the wall bounce pushes it
    // down. Steer it back toward the middle whenever it hugs an edge.
    else if (nearEnd) {
      ball.vy = (ball.y < 360 ? 1 : -1) * 180;
    }
    // Top and bottom walls always bounce.
    if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.7; }
    if (ball.y > PITCH.y + PITCH.height - BALL.radius) { ball.y = PITCH.y + PITCH.height - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.7; }
  }

  /** Players are bodies, not tokens: push apart any two that drifted
   * closer than a shoulder's width, so two shirts never render as one
   * (the goal screenshot once showed two red players exactly stacked).
   * Runs in open play AND during the celebration, where the huddle ring
   * and the conceding team walking home cross each other's paths. */
  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.sqrt(dx * dx + dy * dy);
        const min = 30;
        if (d < min) {
          // Exactly on top of each other: split along a fixed direction
          // instead of dividing by zero and doing nothing.
          if (d < 0.01) { dx = 1; dy = (i - j) * 0.5; d = Math.sqrt(dx * dx + dy * dy); }
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x = clamp(a.x - nx * push, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
          a.y = clamp(a.y - ny * push, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
          b.x = clamp(b.x + nx * push, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
          b.y = clamp(b.y + ny * push, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
        }
      }
    }
  }

  /** One fixed step. `input` is {dx, dy, shoot} for the controlled red player. */
  function step(dt, input) {
    let events = 0;
    if (state.phase === 'goal') {
      // Celebration: the ball stays where it crossed the line instead of
      // flying on past the goal, so the goal frame always shows it in the net.
      // The scoring team runs to the scorer for a huddle (the renderer makes
      // them bounce while they do), the conceding team walks back toward its
      // own half — a goal used to freeze every player like statues.
      const cx = state.celebrate ? state.celebrate.x : 640;
      const cy = state.celebrate ? state.celebrate.y : 360;
      // Each celebrating player gets its own spot on a ring around the
      // scorer — the old code sent all four to the exact same point, so
      // they stacked into one token (two red shirts perfectly overlapping
      // in the goal screenshot) instead of a huddle.
      for (const p of players) {
        if (p.team === state.lastScorer && p.role !== 'gk') {
          const ang = players.indexOf(p) * 1.7;
          moveToward(p, cx + Math.cos(ang) * 38, cy + Math.sin(ang) * 38, 210, dt);
        } else if (p.team !== state.lastScorer && p.role !== 'gk') moveToward(p, p.homeX, p.homeY, p.speed * 0.5, dt);
      }
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        state.phase = 'play';
        resetPositions(state.lastScorer === 'red' ? 'blue' : 'red');
      }
      separatePlayers();
      return events;
    }
    if (state.phase === 'end') return events;

    state.elapsed += dt;
    if (state.elapsed >= MATCH_LENGTH) {
      state.elapsed = MATCH_LENGTH;
      state.phase = 'end';
      return EVENT_END;
    }
    if (state.kickoff.timer > 0) state.kickoff.timer -= dt;
    // Possession: the team in control of the ball owns it — the nearest
    // player within dribbling range. A loose, flying ball does not change
    // possession by itself. (The old nearest-player rule credited the
    // chasing team nearly every step, and a raw last-touch rule flipped to
    // whoever touched a flying ball last, so end screens showed absurd
    // lines like "Senja 90% — 10% PETIR" in a 2-1 final, either way
    // round.) When nobody is in range, the time keeps accruing to the
    // last team that had it.
    let controlling = null;
    let bestD = 45;
    for (const p of players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; controlling = p.team; }
    }
    if (controlling) state.lastControl = controlling;
    if (state.lastControl === 'red') state.stats.possessionRed += dt;
    else state.stats.possessionBlue += dt;
    // Replay recorder: a snapshot every 0.1 s, keeping the last ~4 s, so the
    // goal celebration can replay the goal in slow motion.
    state.replayTimer += dt;
    if (state.replayTimer >= 0.1) {
      state.replayTimer = 0;
      state.replay.push({
        ball: { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy },
        players: players.map((p) => ({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, team: p.team, role: p.role, number: p.number, stamina: p.stamina })),
      });
      if (state.replay.length > 40) state.replay.shift();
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
      // Smooth acceleration: ease toward the target velocity instead of
      // snapping to it, so the run feels fluid like a broadcast football game.
      const targetVx = moving ? (input.dx / len) * speed : 0;
      const targetVy = moving ? (input.dy / len) * speed : 0;
      const ease = Math.min(1, 14 * dt);
      controlled.vx += (targetVx - controlled.vx) * ease;
      controlled.vy += (targetVy - controlled.vy) * ease;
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
          events |= EVENT_PASS;
        }
      } else if (input.shoot && controlled.shootCooldown <= 0 && nearBall) {
        // A charged shot (hold Space) hits harder than a quick tap.
        // (The shot itself is counted inside shoot().)
        // A mouse shot carries the click point as its aim (input.shootTargetY).
        events |= shoot(controlled, input.shootPower || BALL.shootSpeed, input.shootTargetY ?? null);
      }
    }

    // Everyone else plays itself.
    for (const p of players) {
      if (p === controlled) continue;
      events |= aiAct(p, dt);
    }

    separatePlayers();

    // Ball meets players, then moves. A shot gets two steps of collision
    // grace (set in shoot()), so the kick leaves the foot at full power.
    if (state.kickGrace > 0) state.kickGrace -= 1;
    else for (const p of players) collideBall(p);
    stepBall(dt);

    // Anti-stall: if the ball has barely moved in 2 s, it is pinned —
    // a player standing on it against a wall holds it there forever,
    // because collideBall repositions the ball back onto the player every
    // step and no velocity nudge can beat that. Teleport it 60 px toward
    // the middle and kick it there. Fires only on a genuine stall (normal
    // play moves the ball constantly), and never during a goal celebration.
    if (!state.stuckMark) state.stuckMark = { x: ball.x, y: ball.y, t: 0 };
    state.stuckMark.t += dt;
    if (state.stuckMark.t >= 2) {
      const moved = dist(ball.x, ball.y, state.stuckMark.x, state.stuckMark.y);
      if (moved < 30) {
        ball.x = clamp(ball.x + (ball.x < 640 ? 60 : -60), PITCH.x + BALL.radius, PITCH.x + PITCH.width - BALL.radius);
        ball.y = clamp(ball.y + (ball.y < 360 ? 60 : -60), PITCH.y + BALL.radius, PITCH.y + PITCH.height - BALL.radius);
        ball.vx = (ball.x < 640 ? 1 : -1) * 380;
        ball.vy = (ball.y < 360 ? 1 : -1) * 180;
      }
      state.stuckMark = { x: ball.x, y: ball.y, t: 0 };
    }

    // Goals: the ball counts when its edge touches the goal line inside the
    // mouth while moving toward the goal. (The old test wanted the ball's
    // centre past the line, but the bounce clamp below catches the centre at
    // line-minus-radius first, and a step moves the ball ~14 px — so most
    // shots were "saved" by the line itself and never counted. Requiring
    // movement toward the goal stops a ball merely resting on the line from
    // counting.)
    function goalAnalysis(goalX) {
      // Broadcast-style shot analysis for the replay: speed in km/h and
      // distance in metres from where the shot was taken.
      const info = state.lastShotInfo;
      if (!info) return null;
      return {
        speedKmh: Math.round(info.power * 0.045 * 3.6),
        distM: Math.round(Math.abs(goalX - info.x) * 0.0875),
      };
    }
    if (ball.x <= PITCH.x + BALL.radius && ball.vx < 0 && ball.y > GOAL.top && ball.y < GOAL.bottom) {
      state.score.blue += 1;
      state.lastScorer = 'blue';
      state.goalMessage = `${state.opponent.full} mencetak gol!`;
      state.lastShot = goalAnalysis(PITCH.x);
      // Huddle point: the scorer's spot, clamped inside the pitch.
      const scorer = players[state.lastKick.player];
      state.celebrate = scorer
        ? { x: clamp(scorer.x, PITCH.x + 60, PITCH.x + PITCH.width - 60), y: clamp(scorer.y, PITCH.y + 60, PITCH.y + PITCH.height - 60) }
        : { x: 640, y: 360 };
      state.phase = 'goal';
      state.goalTimer = GOAL_PAUSE;
      return events | EVENT_GOAL_BLUE;
    }
    if (ball.x >= PITCH.x + PITCH.width - BALL.radius && ball.vx > 0 && ball.y > GOAL.top && ball.y < GOAL.bottom) {
      state.score.red += 1;
      state.stats.goals += 1;
      state.lastScorer = 'red';
      state.goalMessage = 'Senja FC mencetak gol!';
      state.lastShot = goalAnalysis(PITCH.x + PITCH.width);
      const scorer = players[state.lastKick.player];
      state.celebrate = scorer
        ? { x: clamp(scorer.x, PITCH.x + 60, PITCH.x + PITCH.width - 60), y: clamp(scorer.y, PITCH.y + 60, PITCH.y + PITCH.height - 60) }
        : { x: 640, y: 360 };
      state.phase = 'goal';
      state.goalTimer = GOAL_PAUSE;
      return events | EVENT_GOAL_RED;
    }
    // Outside the mouth, the goal lines bounce the ball back.
    if (ball.x < PITCH.x + BALL.radius) { ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x > PITCH.x + PITCH.width - BALL.radius) { ball.x = PITCH.x + PITCH.width - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.7; }

    // Control switches to the red outfield player nearest the ball, but not
    // more than four times a second — without the cooldown the ring flickers
    // between two equally near players and the controls feel jumpy.
    if (state.controlCooldown > 0) state.controlCooldown -= dt;
    else {
      const next = nearestRed();
      if (next !== state.controlled) {
        state.controlled = next;
        state.controlCooldown = 0.25;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, setOptions, resetMatch, startTournament, tournamentResult };
}
