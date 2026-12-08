// Tendangan bebas — a self-contained free-kick training mode, deliberately
// separate from the main match engine in world.js and from the shootout in
// penalty.js: it shares nothing with a match except the scoreboard colours,
// so a bug here can never break a match. Five attempts from about 25 metres:
// a wall of three defenders and a keeper stand between Senja and the goal.
// Aim with left/right (five zones across the mouth), up/down for high/low,
// hold Space to charge power and release to shoot. Too soft and the ball
// dies in the wall; too hard and it flies over the bar; in between, the
// keeper has to guess the corner — and one kick in ten goes wide on its own.

export const FK_KICK = 1;
export const FK_GOAL = 2;
export const FK_SAVE = 4;
export const FK_BLOCK = 8;
export const FK_END = 16;

export const FK_ZONES = [510, 580, 640, 700, 770];
export const FK_HIGH_Y = 165;
export const FK_LOW_Y = 220;
export const FK_SPOT = { x: 640, y: 560 };
export const FK_WALL_Y = 400;
export const FK_KEEPER_HOME = 640;

const FLIGHT_TIME = 0.55;
const RESULT_TIME = 1.2;

export function createFreeKick(random, opponent) {
  const state = {
    opponent,
    phase: 'aim', // aim | flight | result | done
    attempt: 1,
    goals: 0,
    aimZone: 2,
    aimHigh: false,
    power: 0,
    keeperX: FK_KEEPER_HOME,
    keeperDiveX: FK_KEEPER_HOME,
    keeperZone: 2,
    targetZone: 2,
    targetHigh: false,
    missed: false,
    blocked: false,
    overhit: false,
    wallJump: 0, // 0..1, the wall jumps as the ball is struck
    ball: { x: FK_SPOT.x, y: FK_SPOT.y, visible: true },
    ballFrom: { x: FK_SPOT.x, y: FK_SPOT.y },
    ballTo: { x: FK_SPOT.x, y: FK_SPOT.y },
    phaseTimer: 0,
    repeatTimer: 0,
    message: 'Tendangan bebas 1 dari 5 — arahkan dengan A/D, tahan Space untuk power.',
    lastResult: '',
    rating: '',
  };

  function targetPos(zone, high) {
    return { x: FK_ZONES[zone], y: high ? FK_HIGH_Y : FK_LOW_Y };
  }

  function finish() {
    state.phase = 'done';
    const g = state.goals;
    state.rating = g === 5 ? 'SEMPURNA! 5 dari 5 — penendang bebas kelas dunia!'
      : g === 4 ? 'Hebat! 4 dari 5 — hampir sempurna.'
      : g === 3 ? 'Bagus! 3 dari 5 — penendang andalan Senja.'
      : g === 2 ? 'Lumayan! 2 dari 5 — latihan lagi, ya.'
      : g === 1 ? 'Satu gol dari 5 — pagar betis masih terlalu kuat.'
      : 'Tidak ada gol — pagar betis dan kiper menang hari ini.';
    state.message = `Tendangan bebas selesai: ${g} gol dari 5.`;
    return FK_END;
  }

  function nextAttempt() {
    if (state.attempt >= 5) return finish();
    state.attempt += 1;
    state.phase = 'aim';
    state.aimZone = 2;
    state.aimHigh = false;
    state.power = 0;
    state.wallJump = 0;
    state.keeperX = FK_KEEPER_HOME;
    state.ball = { x: FK_SPOT.x, y: FK_SPOT.y, visible: true };
    state.message = `Tendangan bebas ${state.attempt} dari 5 — arahkan dengan A/D, tahan Space untuk power.`;
    return 0;
  }

  function resolveFlight() {
    if (state.blocked) {
      state.lastResult = 'Membentur pagar betis! Terlalu pelan — tambah power.';
      state.phase = 'result';
      state.phaseTimer = RESULT_TIME;
      return FK_BLOCK;
    }
    if (state.overhit) {
      state.lastResult = 'Melambung di atas mistar! Terlalu keras — kurangi power.';
      state.phase = 'result';
      state.phaseTimer = RESULT_TIME;
      return FK_BLOCK;
    }
    if (state.missed) {
      state.lastResult = 'Meleset tipis dari gawang!';
      state.phase = 'result';
      state.phaseTimer = RESULT_TIME;
      return FK_BLOCK;
    }
    const saved = state.keeperZone === state.targetZone
      || (state.slowBall && Math.abs(state.keeperZone - state.targetZone) === 1);
    if (saved) {
      state.lastResult = state.slowBall
        ? 'Terselamatkan! Bola terlalu pelan — kiper sempat menjangkau sudut sebelah.'
        : 'Terselamatkan! Kiper membaca arah tembakanmu.';
      state.phase = 'result';
      state.phaseTimer = RESULT_TIME;
      return FK_SAVE;
    }
    state.goals += 1;
    state.lastResult = 'GOOOL! Tendangan bebas melengkung masuk ke gawang!';
    state.phase = 'result';
    state.phaseTimer = RESULT_TIME;
    return FK_GOAL;
  }

  function shoot(power) {
    state.power = power;
    state.targetZone = state.aimZone;
    state.targetHigh = state.aimHigh;
    // The wall jumps as the ball is struck.
    state.wallJump = 1;
    // Too soft: the ball dies in the wall. Too hard: it flies over the bar.
    state.blocked = power < 0.45;
    state.overhit = power > 0.95;
    state.missed = !state.blocked && !state.overhit && random() < 0.1;
    state.ballFrom = { x: FK_SPOT.x, y: FK_SPOT.y };
    if (state.blocked) {
      state.ballTo = { x: FK_SPOT.x + (state.targetZone - 2) * 18, y: FK_WALL_Y + 12 };
    } else if (state.overhit) {
      state.ballTo = { x: FK_ZONES[state.targetZone], y: FK_HIGH_Y - 55 };
    } else if (state.missed) {
      state.ballTo = {
        x: state.targetZone < 2 ? FK_ZONES[0] - 70 : FK_ZONES[4] + 70,
        y: state.targetHigh ? FK_HIGH_Y - 30 : FK_LOW_Y,
      };
    } else {
      state.ballTo = targetPos(state.targetZone, state.targetHigh);
    }
    // The keeper reads the shot about one time in four, otherwise guesses.
    // A slow ball is easier to read, so it also lets him cover the zones
    // next to his dive — which is what makes the power gauge a real choice:
    // too soft and the keeper gets there, too hard and it flies over.
    const read = random() < 0.25;
    state.keeperZone = read ? state.targetZone : Math.floor(random() * FK_ZONES.length);
    state.slowBall = power < 0.6;
    state.keeperDiveX = FK_ZONES[state.keeperZone];
    state.phase = 'flight';
    state.phaseTimer = FLIGHT_TIME;
    return FK_KICK;
  }

  function step(dt, input) {
    let events = 0;
    if (state.phase === 'aim') {
      if (input.dx !== 0) {
        state.repeatTimer -= dt;
        if (state.repeatTimer <= 0) {
          state.aimZone = Math.max(0, Math.min(FK_ZONES.length - 1, state.aimZone + input.dx));
          state.repeatTimer = 0.22;
        }
      } else {
        state.repeatTimer = 0;
      }
      if (input.up) state.aimHigh = true;
      if (input.down) state.aimHigh = false;
      // Power gauge while Space is held (input.power is 0..1 from the loop).
      state.power = input.power || 0;
      if (input.shoot) {
        events |= shoot(Math.max(0.2, Math.min(1, input.power || 0.7)));
      }
    } else if (state.phase === 'flight') {
      state.phaseTimer -= dt;
      const done = 1 - Math.max(0, state.phaseTimer) / FLIGHT_TIME;
      // A slight arc: the ball rises as it leaves the foot, then dips.
      const arc = Math.sin(done * Math.PI) * 26;
      state.ball.x = state.ballFrom.x + (state.ballTo.x - state.ballFrom.x) * done;
      state.ball.y = state.ballFrom.y + (state.ballTo.y - state.ballFrom.y) * done - arc;
      state.wallJump = Math.max(0, state.wallJump - dt * 2.2);
      const dive = done;
      state.keeperX = FK_KEEPER_HOME + (state.keeperDiveX - FK_KEEPER_HOME) * dive;
      if (state.phaseTimer <= 0) events |= resolveFlight();
    } else if (state.phase === 'result') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) events |= nextAttempt();
    }
    return events;
  }

  return { state, step };
}
