// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat colours and canvas text for the HUD and the panels.

import { BALL, FIELD, FONT, GOAL, MATCH_LENGTH, PALETTE, PITCH, PLAYER, ROLE_LABEL, STADIUMS, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLORS = ['#f2c94c', '#e5484d', '#3b82f6', '#f4f7f5', '#22a06b', '#f2b705', '#8b5cf6', '#ff9a3d'];

function clockText(elapsed) {
  const minutes = Math.floor(elapsed);
  const seconds = Math.floor((elapsed - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Deterministic pseudo-random in [0,1) from an integer seed. */
function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function stadiumOf(state) {
  return STADIUMS[state.stadium] || STADIUMS.senja;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }
  function plain(value, x, y, size, color, align, baseline) {
    if (!fonts.has('p' + size)) fonts.set('p' + size, `${size}px ${FONT}`);
    context.font = fonts.get('p' + size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawStadium(state) {
    const st = stadiumOf(state);
    // Night sky: stars above the stands.
    if (st.stars) {
      for (let i = 0; i < 70; i += 1) {
        const x = hash01(i * 3 + 1) * FIELD.width;
        const y = hash01(i * 7 + 2) * 80;
        context.fillStyle = `rgba(255,255,255,${0.35 + hash01(i) * 0.6})`;
        context.fillRect(x, y, 2.5, 2.5);
      }
    }
    // Floodlight towers at the four corners, with a glowing lamp.
    for (const [lx, ly] of [[60, 100], [1220, 100], [60, 660], [1220, 660]]) {
      context.strokeStyle = 'rgba(255,255,255,0.5)';
      context.lineWidth = 3;
      context.beginPath(); context.moveTo(lx, ly); context.lineTo(lx, ly - 14); context.stroke();
      context.fillStyle = st.sky;
      context.beginPath(); context.arc(lx, ly - 18, 7, 0, Math.PI * 2); context.fill();
      context.fillStyle = 'rgba(255,255,255,0.18)';
      context.beginPath(); context.arc(lx, ly - 18, 16, 0, Math.PI * 2); context.fill();
    }
    // Crowd in the stands: the margins around the pitch, bouncing when a goal goes in.
    const now = Date.now() / 1000;
    const cheering = state.phase === 'goal';
    context.fillStyle = st.stand;
    context.fillRect(0, 87, 40, PITCH.height);
    context.fillRect(FIELD.width - 40, 87, 40, PITCH.height);
    context.fillRect(0, PITCH.y + PITCH.height, FIELD.width, 40);
    for (let i = 0; i < 220; i += 1) {
      const side = i % 3;
      let x; let y;
      if (side === 0) { x = 6 + hash01(i * 5 + 1) * 28; y = 100 + hash01(i * 11 + 2) * 560; }
      else if (side === 1) { x = FIELD.width - 34 + hash01(i * 5 + 3) * 28; y = 100 + hash01(i * 11 + 4) * 560; }
      else { x = 50 + hash01(i * 5 + 5) * 1180; y = PITCH.y + PITCH.height + 8 + hash01(i * 11 + 6) * 24; }
      const bounce = cheering ? -Math.abs(Math.sin(now * 6 + i * 0.7)) * 5 : Math.sin(now * 2 + i) * 0.8;
      context.fillStyle = CROWD_COLORS[i % CROWD_COLORS.length];
      context.beginPath(); context.arc(x, y + bounce, 3.2, 0, Math.PI * 2); context.fill();
    }
    // Rain: diagonal streaks drifting down.
    if (st.rain) {
      context.strokeStyle = 'rgba(200,220,255,0.35)';
      context.lineWidth = 1.5;
      for (let i = 0; i < 90; i += 1) {
        const x = (hash01(i * 13 + 1) * FIELD.width + now * 60) % FIELD.width;
        const y = (hash01(i * 17 + 2) * FIELD.height + now * 260) % FIELD.height;
        context.beginPath(); context.moveTo(x, y); context.lineTo(x - 8, y + 18); context.stroke();
      }
    }
  }

  function drawPitch(state) {
    const st = stadiumOf(state);
    // Mown stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? st.stripeA : st.stripeB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    // Boundary, halfway line, centre circle and spot.
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 80, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 5, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and arcs.
    for (const side of [0, 1]) {
      const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 180;
      context.strokeRect(bx, PITCH.y + 150, 180, PITCH.height - 300);
      const sx = side === 0 ? PITCH.x + 70 : PITCH.x + PITCH.width - 70;
      context.strokeRect(sx, PITCH.y + 240, 70 * (side === 0 ? 1 : -1), PITCH.height - 480);
      context.beginPath();
      context.arc(side === 0 ? PITCH.x + 180 : PITCH.x + PITCH.width - 180, PITCH.y + PITCH.height / 2, 60, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      context.stroke();
    }
    // Goals: white frames with a net hatch, sticking out of the pitch.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      context.fillStyle = 'rgba(255,255,255,0.16)';
      context.fillRect(gx, GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);
      context.strokeStyle = '#ffffff';
      context.lineWidth = 4;
      context.strokeRect(gx, GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);
      context.lineWidth = 1;
      context.strokeStyle = 'rgba(255,255,255,0.5)';
      for (let y = GOAL.top + 15; y < GOAL.bottom; y += 15) {
        context.beginPath(); context.moveTo(gx, y); context.lineTo(gx + GOAL.depth, y); context.stroke();
      }
    }
  }

  function drawPlayers(state, screen) {
    const controlled = state.players[state.controlled];
    for (const p of state.players) {
      const team = p.team === 'red' ? TEAMS.red : state.opponent;
      // Ring under the player the human controls.
      if (p === controlled && screen === SCREEN_PLAY) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 7, 0, Math.PI * 2);
        context.stroke();
        // Stamina bar under the controlled player.
        const w = 36;
        context.fillStyle = 'rgba(0,0,0,0.55)';
        context.fillRect(p.x - w / 2, p.y + PLAYER.radius + 6, w, 5);
        context.fillStyle = p.stamina > 40 ? '#4ade80' : '#f87171';
        context.fillRect(p.x - w / 2, p.y + PLAYER.radius + 6, (w * p.stamina) / 100, 5);
      }
      // Shadow, shirt, number.
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.ellipse(p.x + 3, p.y + 5, PLAYER.radius, PLAYER.radius * 0.55, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = team.color;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 2;
      context.stroke();
      text(String(p.number), p.x, p.y + 6, 17, '#ffffff', 'center', 'middle');
      // Role tag under the shirt.
      plain(ROLE_LABEL[p.role], p.x, p.y + PLAYER.radius + 16, 11, 'rgba(255,255,255,0.85)', 'center', 'middle');
      if (p.role === 'gk') {
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.arc(p.x, p.y - PLAYER.radius - 6, 4, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawBall(state) {
    const b = state.ball;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(b.x + 2, b.y + 4, BALL.radius, BALL.radius * 0.5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#222';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#222';
    context.beginPath();
    context.arc(b.x, b.y, 3, 0, Math.PI * 2);
    context.fill();
    for (const a of [0.5, 2.2, 3.9, 5.5]) {
      context.beginPath();
      context.arc(b.x + Math.cos(a) * 6, b.y + Math.sin(a) * 6, 1.6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawScoreboard(state) {
    const opp = state.opponent;
    // Dark strip across the top.
    context.fillStyle = 'rgba(8, 20, 13, 0.95)';
    context.fillRect(0, 0, FIELD.width, 84);
    // Team chips.
    context.fillStyle = TEAMS.red.color;
    context.fillRect(360, 18, 150, 48);
    text('SENJA', 435, 51, 24, '#ffffff', 'center', 'middle');
    context.fillStyle = opp.color;
    context.fillRect(770, 18, 150, 48);
    text(opp.name, 845, 51, 24, '#ffffff', 'center', 'middle');
    // Score in the middle.
    text(`${state.score.red}  -  ${state.score.blue}`, 640, 56, 44, '#ffffff', 'center', 'middle');
    // Clock and half.
    const half = state.elapsed < MATCH_LENGTH / 2 ? '1st HALF' : '2nd HALF';
    text(clockText(state.elapsed), 1180, 34, 30, '#ffffff', 'right', 'middle');
    plain(half, 1180, 62, 17, PALETTE.muted, 'right', 'middle');
    plain('SEPAK BOLA SENJA', 100, 34, 22, PALETTE.gold, 'left', 'middle');
    const mode = state.tournament.enabled
      ? (state.tournament.round === 'final' ? 'Turnamen — FINAL' : state.tournament.round === 'done' ? 'Turnamen' : 'Turnamen — SEMIFINAL')
      : `${stadiumOf(state).name} • vs ${opp.full}`;
    plain(mode, 100, 62, 17, PALETTE.muted, 'left', 'middle');
    // Thin gold rule under the strip.
    context.fillStyle = PALETTE.gold;
    context.fillRect(0, 84, FIELD.width, 3);
  }

  function drawPanel(title, lines, prompt) {
    const width = 680;
    const height = 150 + lines.length * 36 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 74, 46, '#ffffff', 'center', 'middle');
    for (let i = 0; i < lines.length; i += 1) {
      plain(lines[i], FIELD.width / 2, y + 128 + i * 36, 21, PALETTE.muted, 'center', 'middle');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 23, PALETTE.gold, 'center', 'middle');
  }

  function drawGoalBanner(state) {
    // Confetti burst behind the banner.
    const t = 2.5 - state.goalTimer;
    for (let i = 0; i < 70; i += 1) {
      const a = hash01(i * 3 + 1) * Math.PI * 2;
      const r = 130 + t * 220 * (0.4 + hash01(i * 7 + 2));
      const x = FIELD.width / 2 + Math.cos(a) * r;
      const y = 275 + Math.sin(a) * r * 0.7 + t * 40;
      context.fillStyle = CROWD_COLORS[i % CROWD_COLORS.length];
      context.fillRect(x, y, 7, 7);
    }
    const w = 560;
    const h = 150;
    const x = (FIELD.width - w) / 2;
    const y = 200;
    context.fillStyle = state.lastScorer === 'red' ? TEAMS.red.color : state.opponent.color;
    context.fillRect(x, y, w, h);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 4;
    context.strokeRect(x, y, w, h);
    text('GOOOL!', FIELD.width / 2, y + 62, 58, '#ffffff', 'center', 'middle');
    plain(state.goalMessage, FIELD.width / 2, y + 112, 22, '#ffffff', 'center', 'middle');
  }

  function draw(state, screen) {
    const st = stadiumOf(state);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = st.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStadium(state);
    drawPitch(state);
    drawPlayers(state, screen);
    drawBall(state);
    // Rain falls over the pitch too, not just the stands.
    if (st.rain) {
      const now = Date.now() / 1000;
      context.strokeStyle = 'rgba(200,220,255,0.4)';
      context.lineWidth = 1.5;
      for (let i = 0; i < 90; i += 1) {
        const x = (hash01(i * 13 + 1) * FIELD.width + now * 60) % FIELD.width;
        const y = (hash01(i * 17 + 2) * FIELD.height + now * 260) % FIELD.height;
        context.beginPath(); context.moveTo(x, y); context.lineTo(x - 8, y + 18); context.stroke();
      }
    }
    drawScoreboard(state);
    if (state.phase === 'goal' && screen === SCREEN_PLAY) drawGoalBanner(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('SEPAK BOLA SENJA', [
        'Senja FC (merah) lawan 4 tim — 90 menit, gol terbanyak menang.',
        `Stadion: ${st.name}  •  Lawan: ${state.opponent.full}`,
        'Gerak: WASD / panah  •  Tembak: Space  •  Umpan: X  •  Sprint: Shift',
        'T: turnamen 4 tim  •  1/2/3: ganti stadion (Senja / Malam / Hujan)',
      ], 'Tekan Space untuk mulai  •  T untuk turnamen');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['Pertandingan menunggu. Istirahat sebentar.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      const r = state.score.red;
      const b = state.score.blue;
      if (state.champion) {
        drawPanel('JUARA TURNAMEN!', [
          `Senja FC ${r}  -  ${b} ${state.opponent.full}`,
          'Senja FC menjuarai turnamen 4 tim di Stadion Senja!',
          `Tembakan ${state.stats.shots}  •  Umpan ${state.stats.passes}`,
        ], 'Tekan R atau Space untuk main lagi');
      } else {
        const winner = r > b ? 'Senja FC menang!' : b > r ? `${state.opponent.full} menang!` : 'Hasil imbang!';
        const lines = [
          `Senja FC ${r}  -  ${b} ${state.opponent.full}`,
          winner,
          `Tembakan ${state.stats.shots}  •  Umpan ${state.stats.passes}`,
        ];
        if (state.tournament.enabled && state.tournament.round === 'done') {
          lines.push('Turnamen selesai — Senja FC gugur.');
        }
        drawPanel('FULL TIME', lines, 'Tekan R atau Space untuk main lagi');
      }
    }
    // Bottom help line while playing.
    if (screen === SCREEN_PLAY) {
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(330, FIELD.height - 26, 620, 22);
      plain('WASD: gerak   •   Space: tembak   •   X: umpan   •   Shift: sprint   •   P: jeda', FIELD.width / 2, FIELD.height - 12, 16, 'rgba(255,255,255,0.9)', 'center', 'middle');
    }
  }

  return { draw, resize };
}
