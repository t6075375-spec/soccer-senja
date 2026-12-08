// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { MATCH_LENGTH, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_END, EVENT_GOAL_BLUE, EVENT_GOAL_RED, EVENT_KICK } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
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

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick-off. Senja FC versus Biru Malam.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    whistleSound();
    const s = world.state.score;
    announce(`Full time. Senja FC ${s.red}, Biru Malam ${s.blue}.`);
  }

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
      while (accumulator >= STEP) {
        const events = world.step(STEP, { dx: dir.dx, dy: dir.dy, shoot });
        if (events & EVENT_KICK) kickSound();
        if (events & (EVENT_GOAL_RED | EVENT_GOAL_BLUE)) {
          goalSound();
          const s = world.state.score;
          announce(`${world.state.goalMessage} Senja ${s.red}, Biru ${s.blue}.`);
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
