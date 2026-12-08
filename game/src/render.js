// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat colours and canvas text for the HUD and the panels.

import { BALL, FIELD, FONT, GOAL, MATCH_LENGTH, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function clockText(elapsed) {
  const minutes = Math.floor(elapsed);
  const seconds = Math.floor((elapsed - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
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

  function drawPitch() {
    // Mown stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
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
      const team = TEAMS[p.team];
      // Ring under the player the human controls.
      if (p === controlled && screen === SCREEN_PLAY) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 7, 0, Math.PI * 2);
        context.stroke();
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
    // Dark strip across the top.
    context.fillStyle = 'rgba(8, 20, 13, 0.95)';
    context.fillRect(0, 0, FIELD.width, 84);
    // Team chips.
    context.fillStyle = TEAMS.red.color;
    context.fillRect(300, 18, 150, 48);
    text('SENJA', 375, 51, 24, '#ffffff', 'center', 'middle');
    context.fillStyle = TEAMS.blue.color;
    context.fillRect(830, 18, 150, 48);
    text('BIRU', 905, 51, 24, '#ffffff', 'center', 'middle');
    // Score in the middle.
    text(`${state.score.red}  -  ${state.score.blue}`, 640, 56, 44, '#ffffff', 'center', 'middle');
    // Clock and half.
    const half = state.elapsed < MATCH_LENGTH / 2 ? '1st HALF' : '2nd HALF';
    text(clockText(state.elapsed), 1180, 34, 30, '#ffffff', 'right', 'middle');
    plain(half, 1180, 62, 17, PALETTE.muted, 'right', 'middle');
    plain('SEPAK BOLA SENJA', 100, 34, 22, PALETTE.gold, 'left', 'middle');
    plain('Senja FC vs Biru Malam', 100, 62, 17, PALETTE.muted, 'left', 'middle');
    // Thin gold rule under the strip.
    context.fillStyle = PALETTE.gold;
    context.fillRect(0, 84, FIELD.width, 3);
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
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
    const w = 560;
    const h = 150;
    const x = (FIELD.width - w) / 2;
    const y = 200;
    context.fillStyle = state.lastScorer === 'red' ? TEAMS.red.color : TEAMS.blue.color;
    context.fillRect(x, y, w, h);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 4;
    context.strokeRect(x, y, w, h);
    text('GOOOL!', FIELD.width / 2, y + 62, 58, '#ffffff', 'center', 'middle');
    plain(state.goalMessage, FIELD.width / 2, y + 112, 22, '#ffffff', 'center', 'middle');
  }

  function draw(state, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawPitch();
    drawPlayers(state, screen);
    drawBall(state);
    drawScoreboard(state);
    if (state.phase === 'goal' && screen === SCREEN_PLAY) drawGoalBanner(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('SEPAK BOLA SENJA', [
        'Senja FC (merah) lawan Biru Malam (biru) — 90 menit,',
        'gol terbanyak yang menang. Kamu mengendalikan pemain',
        'bercincin putih. Gerak: WASD / panah. Tembak: Space.',
      ], 'Tekan Space atau klik untuk mulai');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['Pertandingan menunggu. Istirahat sebentar.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      const r = state.score.red;
      const b = state.score.blue;
      const winner = r > b ? 'Senja FC menang!' : b > r ? 'Biru Malam menang!' : 'Hasil imbang!';
      drawPanel('FULL TIME', [
        `Senja FC ${r}  -  ${b} Biru Malam`,
        winner,
        'Terima kasih sudah main di Stadion Senja.',
      ], 'Tekan R atau Space untuk main lagi');
    }
    // Bottom help line while playing.
    if (screen === SCREEN_PLAY) {
      plain('WASD / panah: gerak   •   Space: tembak   •   P: jeda   •   R: ulang', FIELD.width / 2, FIELD.height - 12, 16, 'rgba(255,255,255,0.75)', 'center', 'middle');
    }
  }

  return { draw, resize };
}
