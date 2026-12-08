// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
// ?stadium=senja|malam|hujan, ?opponent=0..3 and ?tournament=1 pick the opening setup.
import { MATCH_LENGTH, STADIUM_KEYS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_END, EVENT_GOAL_BLUE, EVENT_GOAL_RED, EVENT_KICK } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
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

// Small WebAudio beeps: a low thump for a kick, a rising chirp for a goal, a whistle
// for full time. No sound files, no network.
let audio = null;
function beep(freq, dur, type, when) {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + (when || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch {
    // Sound is garnish: a browser without audio still plays the game.
  }
}
function goalSound() { beep(523, 0.18, 'triangle', 0); beep(659, 0.18, 'triangle', 0.16); beep(784, 0.35, 'triangle', 0.32); }
function kickSound() { beep(160, 0.08, 'square', 0); }
function whistleSound() { beep(2200, 0.25, 'square', 0); beep(2200, 0.4, 'square', 0.3); }

function runShot(name) {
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

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    if (tournamentMode) world.startTournament();
    else world.resetMatch(world.state.opponentIndex);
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

  // Title-screen picks: T toggles the tournament, 1/2/3 pick the stadium.
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_TITLE || event.repeat) return;
    if (event.code === 'KeyT') {
      tournamentMode = !tournamentMode;
      world.state.tournament.enabled = tournamentMode;
      announce(tournamentMode ? 'Mode turnamen 4 tim.' : 'Mode pertandingan tunggal.');
    } else if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
      const idx = Number(event.code.slice(-1)) - 1;
      world.setOptions({ stadium: STADIUM_KEYS[idx] });
      announce(`Stadion ${STADIUM_KEYS[idx]}.`);
    }
  });

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE && (actions & (ACTION_CONFIRM | ACTION_SHOOT))) startGame();
    else if (screen === SCREEN_OVER && (actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_RESTART))) startGame();
    else if (screen === SCREEN_PLAY && (actions & ACTION_PAUSE)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (screen === SCREEN_PLAY && (actions & ACTION_RESTART)) {
      startGame();
    }
    return actions;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_PLAY) {
      const dir = input.direction();
      const shoot = Boolean(actions & ACTION_SHOOT);
      const pass = Boolean(actions & ACTION_PASS);
      const sprint = input.sprint();
      while (accumulator >= STEP) {
        const events = world.step(STEP, { dx: dir.dx, dy: dir.dy, shoot, pass, sprint });
        if (events & EVENT_KICK) kickSound();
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
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen);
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
