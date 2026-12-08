// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
// ?stadium=senja|malam|hujan, ?opponent=0..3 and ?tournament=1 pick the opening setup.
import { MATCH_LENGTH, STADIUM_KEYS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_END, EVENT_GOAL_BLUE, EVENT_GOAL_RED, EVENT_KICK, EVENT_PASS } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_FREEKICK, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PENALTY, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createPenalty, PEN_END, PEN_GOAL_BLUE, PEN_GOAL_RED, PEN_KICK, PEN_SAVE } from './penalty.js';
import { createFreeKick, FK_BLOCK, FK_END, FK_GOAL, FK_KICK, FK_SAVE } from './freekick.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const stadiumParam = STADIUM_KEYS.includes(params.get('stadium')) ? params.get('stadium') : 'senja';
const opponentParam = Number.parseInt(params.get('opponent') ?? '0', 10);
const opponent = Number.isInteger(opponentParam) && opponentParam >= 0 && opponentParam < 4 ? opponentParam : 0;
const tournamentParam = params.get('tournament') === '1';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), { stadium: stadiumParam, opponent, tournament: tournamentParam });
const renderer = createRenderer(canvas);
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

// Small WebAudio sounds, each one different: a low thump for a kick (pitch varies
// with the shot), a short blip for a pass, a rising chirp plus a crowd roar for a
// goal, and a two-tone whistle for full time. No sound files, no network.
let audio = null;
function beep(freq, dur, type, when, vol) {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + (when || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch {
    // Sound is garnish: a browser without audio still plays the game.
  }
}
function crowdCheer() {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const dur = 1.4;
    const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * dur), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const env = Math.min(1, i / (audio.sampleRate * 0.15)) * (1 - i / data.length);
      data[i] = (Math.random() * 2 - 1) * 0.25 * env;
    }
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.5, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    src.connect(gain);
    gain.connect(audio.destination);
    src.start();
  } catch {
    // No audio, no problem.
  }
}
function goalSound() {
  beep(523, 0.18, 'triangle', 0);
  beep(659, 0.18, 'triangle', 0.16);
  beep(784, 0.35, 'triangle', 0.32);
  beep(1047, 0.3, 'triangle', 0.45, 0.08);
  crowdCheer();
}
function kickSound() { beep(140 + Math.random() * 70, 0.09, 'square', 0, 0.14); }
function passSound() { beep(880, 0.06, 'sine', 0, 0.08); }
function whistleSound() {
  beep(2200, 0.25, 'square', 0, 0.1);
  beep(2200, 0.4, 'square', 0.3, 0.1);
  beep(1760, 0.5, 'square', 0.75, 0.08);
}
function saveSound() {
  // A save: a low thud, then the crowd gasps (a short noise burst).
  beep(300, 0.15, 'square', 0, 0.14);
  beep(220, 0.2, 'square', 0.12, 0.1);
}
function crowdGasp() {
  // A chance, not a goal: the crowd rises for a moment, then settles — a
  // short, quieter noise swell than the goal roar.
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const dur = 0.5;
    const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * dur), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const env = Math.min(1, i / (audio.sampleRate * 0.08)) * (1 - i / data.length);
      data[i] = (Math.random() * 2 - 1) * 0.16 * env;
    }
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.35, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    src.connect(gain);
    gain.connect(audio.destination);
    src.start();
  } catch {
    // No audio, no problem.
  }
}
// Title-screen jingle: a short original fanfare, WebAudio only, no files.
// It only plays after the player has interacted once (browsers block audio
// before that), and repeats every few seconds while the title is showing.
const JINGLE = [
  [523, 0, 0.14], [659, 0.14, 0.14], [784, 0.28, 0.14], [1047, 0.42, 0.3],
  [784, 0.78, 0.14], [659, 0.92, 0.14], [784, 1.06, 0.3],
];
function playJingle() {
  for (const [freq, when, dur] of JINGLE) beep(freq, dur, 'triangle', when, 0.09);
}

function runShot(name) {
  if (name === 'penalty') {
    // Stage the shootout mid-aim, so the screenshot shows the aim zones,
    // the dashed aim line, the keeper on the line and the scoreboard.
    const pen = createPenalty(createRandom(seed), world.state.opponent);
    pen.state.aimZone = 4;
    pen.state.aimHigh = true;
    pen.state.redScore = 2;
    pen.state.blueScore = 1;
    pen.state.kicksRed = 3;
    pen.state.kicksBlue = 3;
    pen.state.round = 3;
    pen.state.message = 'Tendangan 3 dari 5 — arahkan dengan A/D, Space untuk menembak.';
    let painted = 0;
    function paintPen() {
      renderer.drawPenalty(pen.state);
      painted += 1;
      if (painted < 2) requestAnimationFrame(paintPen);
      else window.__shotReady = true;
    }
    requestAnimationFrame(paintPen);
    return;
  }
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let tournamentMode = tournamentParam;
  let penalty = null;
  let freekick = null;
  // A pointer tap on the title starts the game on pointerdown, and the
  // pointerup a moment later would otherwise fire a shot at kick-off (the
  // forward starts beside the ball). Suppress that one release.
  let suppressShoot = false;
  // Audio unlocks on the first interaction; the title jingle repeats from then.
  let audioUnlocked = false;
  let lastJingleAt = 0;
  const unlockAudio = () => { audioUnlocked = true; };
  window.addEventListener('keydown', unlockAudio, { once: true });
  window.addEventListener('pointerdown', unlockAudio, { once: true });

  function announce(message) {
    status.textContent = message;
  }

  function startPenalty() {
    penalty = createPenalty(createRandom(Math.floor(Math.random() * 4294967296)), world.state.opponent);
    screen = SCREEN_PENALTY;
    announce('Adu penalti. Senja FC menembak duluan.');
  }

  function startFreeKick() {
    freekick = createFreeKick(createRandom(Math.floor(Math.random() * 4294967296)), world.state.opponent);
    screen = SCREEN_FREEKICK;
    announce('Tendangan bebas. Arahkan, tahan Space untuk power, lepas untuk menembak.');
  }

  function startGame() {
    if (tournamentMode) world.startTournament();
    else {
      world.state.finalBoost = false; // a single match is never a boosted final
      world.resetMatch(world.state.opponentIndex);
    }
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Kick-off. Senja FC versus ${world.state.opponent.full}.`);
  }

  function endGame() {
    whistleSound();
    const s = world.state.score;
    if (world.state.tournament.enabled) {
      const result = world.tournamentResult();
      if (result === 'advance') {
        // Semifinal won: straight into the final against the next opponent.
        world.resetMatch(world.state.tournament.opponents[1]);
        screen = SCREEN_PLAY;
        accumulator = 0;
        announce(`Lolos ke final! Senja FC versus ${world.state.opponent.full}.`);
        return;
      }
      if (result === 'champion') {
        screen = SCREEN_OVER;
        announce('Juara turnamen! Senja FC menang.');
        return;
      }
    }
    screen = SCREEN_OVER;
    announce(`Full time. Senja FC ${s.red}, ${world.state.opponent.full} ${s.blue}.`);
  }

  // Title-screen picks: T toggles the tournament, L opens the shootout,
  // F opens the free-kick mode, 1/2/3 pick the stadium.
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_TITLE || event.repeat) return;
    if (event.code === 'KeyT') {
      tournamentMode = !tournamentMode;
      world.state.tournament.enabled = tournamentMode;
      // The tournament always opens against Biru Malam in the semifinal,
      // so the title chip must match the bracket — not whatever opponent
      // was picked for a single match before pressing T.
      if (tournamentMode) world.setOptions({ opponent: 0 });
      announce(tournamentMode ? 'Mode turnamen 4 tim.' : 'Mode pertandingan tunggal.');
    } else if (event.code === 'KeyL') {
      startPenalty();
    } else if (event.code === 'KeyF') {
      startFreeKick();
    } else if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
      const idx = Number(event.code.slice(-1)) - 1;
      world.setOptions({ stadium: STADIUM_KEYS[idx] });
      announce(`Stadion ${STADIUM_KEYS[idx]}.`);
    }
  });

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE && (actions & (ACTION_CONFIRM | ACTION_SHOOT))) {
      startGame();
      suppressShoot = true; // the pointer release that follows must not shoot
    } else if (screen === SCREEN_OVER && (actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_RESTART))) {
      startGame();
      suppressShoot = true;
    }
    else if (screen === SCREEN_PLAY && (actions & ACTION_PAUSE)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM | ACTION_SHOOT))) {
      // Space resumes too: it starts the game on the title and restarts it at
      // full time, so it must not be dead on the pause screen.
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (screen === SCREEN_PLAY && (actions & ACTION_RESTART)) {
      startGame();
    } else if (screen === SCREEN_PENALTY && (actions & ACTION_PAUSE)) {
      screen = SCREEN_TITLE;
      announce('Sepak Bola Senja. Press Space or click to start.');
    } else if (screen === SCREEN_PENALTY && (actions & ACTION_RESTART)) {
      startPenalty();
    } else if (screen === SCREEN_FREEKICK && (actions & ACTION_PAUSE)) {
      screen = SCREEN_TITLE;
      announce('Sepak Bola Senja. Press Space or click to start.');
    } else if (screen === SCREEN_FREEKICK && (actions & ACTION_RESTART)) {
      startFreeKick();
    }
    return actions;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    // Title jingle: only after the first interaction, every 6 seconds.
    if (screen === SCREEN_TITLE && audioUnlocked && now - lastJingleAt > 6000) {
      lastJingleAt = now;
      playJingle();
    }
    if (screen === SCREEN_PLAY) {
      const dir = input.direction();
      const shoot = Boolean(actions & ACTION_SHOOT) && !suppressShoot;
      const pass = Boolean(actions & ACTION_PASS);
      const sprint = input.sprint();
      const shootPower = input.shootPower();
      // A mouse shot aims at the click point; a keyboard shot aims at a corner.
      const mouseShot = input.mouseShot();
      const aim = mouseShot ? input.aimPoint() : null;
      const shootTargetY = aim ? aim.y : null;
      world.state.shotCharge = input.charge();
      while (accumulator >= STEP) {
        const events = world.step(STEP, { dx: dir.dx, dy: dir.dy, shoot, pass, sprint, shootPower, shootTargetY });
        if (events & EVENT_KICK) {
          kickSound();
          // A Senja shot is a chance: the crowd rises for a moment.
          const kicker = world.state.players[world.state.lastKick.player];
          if (kicker && kicker.team === 'red') crowdGasp();
        }
        if (events & EVENT_PASS) passSound();
        if (events & (EVENT_GOAL_RED | EVENT_GOAL_BLUE)) {
          goalSound();
          const s = world.state.score;
          announce(`${world.state.goalMessage} Senja ${s.red}, ${world.state.opponent.name} ${s.blue}.`);
        }
        if (events & EVENT_END) { endGame(); break; }
        accumulator -= STEP;
        if (world.state.phase === 'goal') { accumulator = 0; break; }
      }
      if (world.state.phase === 'end' && screen !== SCREEN_OVER) endGame();
    } else if (screen === SCREEN_PENALTY && penalty) {
      const dir = input.direction();
      input.mouseShot(); // a pointer release here is the shot itself, not an aim
      // Mouse aim: point at a corner and the aim dot follows the pointer.
      // Mouse keeper: move the pointer and the keeper follows it.
      if (input.mouseAimFresh()) {
        const pt = input.aimPoint();
        if (pt) {
          if (penalty.state.phase === 'aim') {
            penalty.state.aimZone = Math.max(0, Math.min(4, Math.round((pt.x - 510) / 60)));
            penalty.state.aimHigh = pt.y < 192;
          } else if (penalty.state.phase === 'keeper') {
            penalty.state.keeperX = Math.max(500, Math.min(780, pt.x));
          }
        }
      }
      while (accumulator >= STEP) {
        const events = penalty.step(STEP, {
          dx: dir.dx,
          up: dir.dy < 0,
          down: dir.dy > 0,
          shoot: Boolean(actions & ACTION_SHOOT),
        });
        if (events & PEN_KICK) kickSound();
        if (events & PEN_SAVE) {
          saveSound();
          announce(penalty.state.lastResult);
        }
        if (events & (PEN_GOAL_RED | PEN_GOAL_BLUE)) {
          goalSound();
          announce(penalty.state.lastResult);
        }
        if (events & PEN_END) {
          whistleSound();
          announce(penalty.state.message);
        }
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_FREEKICK && freekick) {
      const dir = input.direction();
      input.mouseShot(); // a pointer release here is the shot itself
      // Mouse aim: point at a corner and the aim dot follows the pointer;
      // point high for a high shot, low for a low one. The charge comes
      // from holding the pointer down, exactly like holding Space.
      if (input.mouseAimFresh() && freekick.state.phase === 'aim') {
        const pt = input.aimPoint();
        if (pt) {
          freekick.state.aimZone = Math.max(0, Math.min(4, Math.round((pt.x - 510) / 60)));
          freekick.state.aimHigh = pt.y < 192;
        }
      }
      // Power for the shot: the charged power of the Space release, or the
      // live charge while Space is still held (for the gauge).
      const shooting = Boolean(actions & ACTION_SHOOT);
      const fkPower = shooting
        ? Math.max(0, Math.min(1, (input.shootPower() - 620) / 380))
        : input.charge();
      while (accumulator >= STEP) {
        const events = freekick.step(STEP, {
          dx: dir.dx,
          up: dir.dy < 0,
          down: dir.dy > 0,
          shoot: shooting,
          power: fkPower,
        });
        if (events & FK_KICK) kickSound();
        if (events & (FK_SAVE | FK_BLOCK)) {
          saveSound();
          announce(freekick.state.lastResult);
        }
        if (events & FK_GOAL) {
          goalSound();
          announce(freekick.state.lastResult);
        }
        if (events & FK_END) {
          whistleSound();
          announce(freekick.state.message);
        }
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    suppressShoot = false; // only the release right after a tap-to-start is ignored
    if (screen === SCREEN_PENALTY && penalty) renderer.drawPenalty(penalty.state);
    else if (screen === SCREEN_FREEKICK && freekick) renderer.drawFreeKick(freekick.state);
    else renderer.draw(world.state, screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sepak Bola Senja. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
