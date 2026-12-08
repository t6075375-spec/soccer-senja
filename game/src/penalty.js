// Adu penalti — a self-contained shootout mode, deliberately separate from the
// main match engine in world.js: it shares nothing with a match except the
// scoreboard colours, so a bug here can never break a match. Five kicks each,
// then sudden death if tied. The human shoots first in every round: aim with
// left/right (five zones across the mouth), up/down for high/low, Space to
// shoot. When the opponent shoots, the human is the keeper: move with
// left/right and guess the corner before the shot comes.

export const PEN_KICK = 1;
export const PEN_GOAL_RED = 2;
export const PEN_GOAL_BLUE = 4;
export const PEN_SAVE = 8;
export const PEN_END = 16;

/** Aim zones across the goal mouth (x in the 1280x720 penalty scene). */
export const PEN_ZONES = [510, 580, 640, 700, 770];
export const PEN_HIGH_Y = 165;
export const PEN_LOW_Y = 220;
export const PEN_SPOT = { x: 640, y: 560 };
export const PEN_KEEPER_HOME = 640;

const FLIGHT_TIME = 0.4;
const RESULT_TIME = 1.0;
const KEEPER_TIME = 1.4;

export function createPenalty(random, opponent) {
  const state = {
    opponent,
    phase: 'aim', // aim | flight | result | keeper | done
    shooter: 'red', // whose kick is being taken
    round: 1,
    suddenDeath: false,
    redScore: 0,
    blueScore: 0,
    kicksRed: 0,
    kicksBlue: 0,
    aimZone: 2,
    aimHigh: false,
    keeperX: PEN_KEEPER_HOME,
    keeperDiveX: PEN_KEEPER_HOME,
    keeperZone: 2,
    targetZone: 2,
    targetHigh: false,
    missed: false,
    ball: { x: PEN_SPOT.x, y: PEN_SPOT.y, visible: true },
    ballFrom: { x: PEN_SPOT.x, y: PEN_SPOT.y },
    ballTo: { x: PEN_SPOT.x, y: PEN_SPOT.y },
    phaseTimer: 0,
    repeatTimer: 0,
    message: 'Tendangan 1 dari 5 — arahkan dengan A/D, Space untuk menembak.',
    lastResult: '',
    winner: null,
  };

  function targetPos(zone, high) {
    return { x: PEN_ZONES[zone], y: high ? PEN_HIGH_Y : PEN_LOW_Y };
  }

  function kicksLeft(team) {
    const taken = team === 'red' ? state.kicksRed : state.kicksBlue;
    return state.suddenDeath ? 1 : Math.max(0, 5 - taken);
  }

  /** Decide whether the shootout is over — including early, when one side
   * can no longer be caught with the kicks it has left, so a decided
   * shootout does not drag on through dead rounds. */
  function checkEnd() {
    if (state.suddenDeath) {
      if (state.kicksRed === state.kicksBlue && state.kicksRed >= 6) {
        if (state.redScore !== state.blueScore) return true;
      }
      return false;
    }
    const remRed = 5 - state.kicksRed;
    const remBlue = 5 - state.kicksBlue;
    if (state.redScore > state.blueScore + remBlue) return true;
    if (state.blueScore > state.redScore + remRed) return true;
    if (state.kicksRed < 5 || state.kicksBlue < 5) return false;
    return state.redScore !== state.blueScore;
  }

  function finish() {
    state.phase = 'done';
    state.winner = state.redScore > state.blueScore ? 'red' : 'blue';
    state.message = state.winner === 'red'
      ? `Senja FC menang adu penalti ${state.redScore}-${state.blueScore}!`
      : `${state.opponent.full} menang adu penalti ${state.blueScore}-${state.redScore}.`;
    return PEN_END;
  }

  function nextTurn() {
    if (state.shooter === 'red') {
      // A red kick can already decide it (e.g. 3-0 after three rounds).
      if (checkEnd()) return finish();
      state.shooter = 'blue';
      state.phase = 'keeper';
      state.phaseTimer = KEEPER_TIME;
      state.keeperX = PEN_KEEPER_HOME;
      state.message = `Giliran ${state.opponent.full} menembak — gerakkan kiper dengan A/D! Berdiri di antara dua zona untuk menutup dua sudut!`;
      return 0;
    }
    // Blue's kick is done: the round ends.
    state.shooter = 'red';
    if (checkEnd()) return finish();
    if (!state.suddenDeath && state.round === 5 && state.redScore === state.blueScore) {
      state.suddenDeath = true;
      state.message = 'Imbang 5-5! Sudden death — satu tendangan menentukan.';
    } else {
      state.round += 1;
    }
    state.phase = 'aim';
    state.aimZone = 2;
    state.aimHigh = false;
    state.ball = { x: PEN_SPOT.x, y: PEN_SPOT.y, visible: true };
    state.message = state.suddenDeath
      ? `Sudden death, ronde ${state.round} — arahkan dengan A/D, Space untuk menembak.`
      : `Tendangan ${Math.min(state.round, 5)} dari 5 — arahkan dengan A/D, Space untuk menembak.`;
    return 0;
  }

  function resolveFlight() {
    // The keeper guessed his dive when the shot was taken; here we just score it.
    const saved = state.keeperZone === state.targetZone;
    if (state.shooter === 'red') {
      state.kicksRed += 1;
      if (saved) {
        state.lastResult = 'Terselamatkan! Kiper membaca arah tembakanmu.';
        state.phase = 'result';
        state.phaseTimer = RESULT_TIME;
        return PEN_SAVE;
      }
      state.redScore += 1;
      state.lastResult = 'GOL! Senja FC mencetak gol dari titik penalti!';
      state.phase = 'result';
      state.phaseTimer = RESULT_TIME;
      return PEN_GOAL_RED;
    }
    state.kicksBlue += 1;
    if (saved) {
      state.lastResult = `Terselamatkan! ${state.opponent.full} gagal dari titik penalti.`;
      state.phase = 'result';
      state.phaseTimer = RESULT_TIME;
      return PEN_SAVE;
    }
    state.blueScore += 1;
    state.lastResult = `GOL! ${state.opponent.full} mencetak gol dari titik penalti.`;
    state.phase = 'result';
    state.phaseTimer = RESULT_TIME;
    return PEN_GOAL_BLUE;
  }

  function opponentShoot() {
    state.targetZone = Math.floor(random() * PEN_ZONES.length);
    state.targetHigh = random() < 0.5;
    // One kick in eight goes wide: even a good shooter misses sometimes,
    // and it keeps the shootout from feeling rigged against the human
    // keeper (who only ever covers one or two zones at a time).
    state.missed = random() < 0.12;
    state.ballFrom = { x: PEN_SPOT.x, y: PEN_SPOT.y };
    state.ballTo = state.missed
      ? { x: state.targetZone < 2 ? PEN_ZONES[0] - 70 : PEN_ZONES[4] + 70, y: state.targetHigh ? PEN_HIGH_Y - 40 : PEN_LOW_Y }
      : targetPos(state.targetZone, state.targetHigh);
    state.phase = 'flight';
    state.phaseTimer = FLIGHT_TIME;
    return PEN_KICK;
  }

  function step(dt, input) {
    let events = 0;
    if (state.phase === 'aim') {
      // Hold a direction to walk the aim across the zones, repeating.
      if (input.dx !== 0) {
        state.repeatTimer -= dt;
        if (state.repeatTimer <= 0) {
          state.aimZone = Math.max(0, Math.min(PEN_ZONES.length - 1, state.aimZone + input.dx));
          state.repeatTimer = 0.22;
        }
      } else {
        state.repeatTimer = 0;
      }
      if (input.up) state.aimHigh = true;
      if (input.down) state.aimHigh = false;
      if (input.shoot) {
        state.targetZone = state.aimZone;
        state.targetHigh = state.aimHigh;
        state.ballFrom = { x: PEN_SPOT.x, y: PEN_SPOT.y };
        state.ballTo = targetPos(state.targetZone, state.targetHigh);
        // The AI keeper picks his dive now: he reads the shot about one
        // time in seven, otherwise he guesses a zone at random. (At a third,
        // the human scored barely half his kicks while the AI scored four
        // in five — the shootout felt rigged against Senja.)
        const read = random() < 0.15;
        state.keeperZone = read ? state.targetZone : Math.floor(random() * PEN_ZONES.length);
        state.keeperDiveX = PEN_ZONES[state.keeperZone];
        state.phase = 'flight';
        state.phaseTimer = FLIGHT_TIME;
        events |= PEN_KICK;
      }
    } else if (state.phase === 'keeper') {
      state.keeperX = Math.max(500, Math.min(780, state.keeperX + input.dx * 420 * dt));
      state.phaseTimer -= dt;
      if (input.shoot || state.phaseTimer <= 0) events |= opponentShoot();
    } else if (state.phase === 'flight') {
      state.phaseTimer -= dt;
      const done = 1 - Math.max(0, state.phaseTimer) / FLIGHT_TIME;
      state.ball.x = state.ballFrom.x + (state.ballTo.x - state.ballFrom.x) * done;
      state.ball.y = state.ballFrom.y + (state.ballTo.y - state.ballFrom.y) * done;
      // The AI keeper dives toward his guess as the ball flies. When the
      // human is the keeper, he stays exactly where the player left him.
      if (state.shooter === 'red') {
        const dive = 1 - Math.max(0, state.phaseTimer) / FLIGHT_TIME;
        state.keeperX = PEN_KEEPER_HOME + (state.keeperDiveX - PEN_KEEPER_HOME) * dive;
      }
      if (state.phaseTimer <= 0) {
        if (state.shooter === 'red') {
          events |= resolveFlight();
        } else {
          // A missed shot counts as a kick but never as a goal.
          if (state.missed) {
            state.kicksBlue += 1;
            state.lastResult = `Meleset! ${state.opponent.full} menembak jauh dari gawang.`;
            state.phase = 'result';
            state.phaseTimer = RESULT_TIME;
            return PEN_SAVE;
          }
          // The human keeper saves it if he is standing where the ball goes.
          const saved = Math.abs(state.keeperX - state.ballTo.x) < 60;
          state.kicksBlue += 1;
          if (saved) {
            state.lastResult = `Terselamatkan! Kiper Senja menebak arah dengan benar!`;
            events |= PEN_SAVE;
          } else {
            state.blueScore += 1;
            state.lastResult = `GOL! ${state.opponent.full} mencetak gol dari titik penalti.`;
            events |= PEN_GOAL_BLUE;
          }
          state.phase = 'result';
          state.phaseTimer = RESULT_TIME;
        }
      }
    } else if (state.phase === 'result') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) events |= nextTurn();
    }
    return events;
  }

  return { state, step };
}
