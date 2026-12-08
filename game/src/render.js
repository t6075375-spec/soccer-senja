// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat colours and canvas text for the HUD and the panels.

import { BALL, FIELD, FONT, GOAL, GOAL_PAUSE, MATCH_LENGTH, PALETTE, PITCH, PLAYER, ROLE_LABEL, STADIUMS, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_PENALTY = 'penalty';
export const SCREEN_FREEKICK = 'freekick';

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
  // Static light gradients, built once: the floodlight cones and the dusk
  // glow never move, so rebuilding them every frame was pure allocation.
  const FLOODLIGHTS = [[20, 92, 320, 300], [1260, 92, 960, 300], [20, 672, 320, 470], [1260, 672, 960, 470]];
  const floodGrads = FLOODLIGHTS.map(([lx, ly, cx, cy]) => {
    const g = context.createLinearGradient(lx, ly, cx, cy);
    g.addColorStop(0, 'rgba(255,255,220,0.16)');
    g.addColorStop(1, 'rgba(255,255,220,0)');
    return g;
  });
  const duskGlow = (() => {
    const g = context.createRadialGradient(20, 92, 4, 20, 92, 90);
    g.addColorStop(0, 'rgba(255,154,61,0.55)');
    g.addColorStop(1, 'rgba(255,154,61,0)');
    return g;
  })();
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
    const now = Date.now() / 1000;
    const cheering = state.phase === 'goal';
    // Stands: the margins around the pitch, a darker band with a thin gold rail.
    context.fillStyle = st.stand;
    context.fillRect(0, 87, 40, PITCH.height);
    context.fillRect(FIELD.width - 40, 87, 40, PITCH.height);
    context.fillRect(0, PITCH.y + PITCH.height, FIELD.width, 40);
    context.fillStyle = 'rgba(242,201,76,0.55)';
    context.fillRect(40, 87, FIELD.width - 80, 2);
    context.fillRect(40, PITCH.y + PITCH.height - 2, FIELD.width - 80, 2);
    // Night sky: stars in the side stands, where the scoreboard does not cover them.
    if (st.stars) {
      for (let i = 0; i < 40; i += 1) {
        const x = i % 2 === 0 ? 4 + hash01(i * 3 + 1) * 32 : FIELD.width - 36 + hash01(i * 3 + 1) * 32;
        const y = 92 + hash01(i * 7 + 2) * 560;
        context.fillStyle = `rgba(255,255,255,${0.35 + hash01(i) * 0.6})`;
        context.fillRect(x, y, 2, 2);
      }
    }
    // Floodlights, only at night: towers in the four stand corners, outside the
    // pitch, with a soft cone of light falling across the grass. The cones
    // never move, so their gradients are built once (see floodGrads below)
    // instead of four new gradients every frame.
    if (st.stars) {
      for (let f = 0; f < FLOODLIGHTS.length; f += 1) {
        const [lx, ly, cx, cy] = FLOODLIGHTS[f];
        context.fillStyle = floodGrads[f];
        context.beginPath();
        context.moveTo(lx, ly); context.lineTo(cx - 90, cy); context.lineTo(cx + 90, cy); context.closePath(); context.fill();
        context.strokeStyle = 'rgba(255,255,255,0.6)';
        context.lineWidth = 3;
        context.beginPath(); context.moveTo(lx, ly + 6); context.lineTo(lx, ly - 8); context.stroke();
        context.fillStyle = '#fef9c3';
        context.beginPath(); context.arc(lx, ly - 10, 6, 0, Math.PI * 2); context.fill();
        context.fillStyle = 'rgba(255,255,255,0.22)';
        context.beginPath(); context.arc(lx, ly - 10, 13, 0, Math.PI * 2); context.fill();
      }
    }
    // Dusk: a low sun glow in the top corners of the stands (gradient built once).
    if (state.stadium === 'senja') {
      context.fillStyle = duskGlow;
      context.fillRect(0, 87, 120, 120);
    }
    // Crowd in team blocks, not confetti: the left stand is Senja's end
    // (reds and whites), the right stand is the visitors' (their colour and
    // whites), the bottom stand is mixed — so the stands read as two sets
    // of supporters instead of random coloured noise. A Mexican wave rolls
    // through every ~25 s even without a goal, and on a goal the stands
    // jump in a travelling wave.
    const oppColor = state.opponent ? state.opponent.color : '#3b82f6';
    const leftBlock = ['#e5484d', '#f4f7f5', '#e5484d', '#a92c30', '#f2c94c'];
    const rightBlock = [oppColor, '#f4f7f5', oppColor, '#f2c94c', '#ffffff'];
    const wavePhase = (now % 25) < 2.5 ? (now % 25) / 2.5 : -1; // periodic wave
    for (let row = 0; row < 34; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const y = 102 + row * 16;
        const wavePos = wavePhase >= 0 ? wavePhase * 34 : -1;
        const inWave = wavePos >= 0 && Math.abs(row - wavePos) < 3;
        // On a goal the stands do a wave: a big jump that travels down the rows.
        const wave = cheering ? -Math.abs(Math.sin(now * 6 - row * 0.55)) * 14
          : inWave ? -6 : Math.sin(now * 1.6 + row * 0.5 + col) * 0.7;
        context.fillStyle = leftBlock[(row * 2 + col) % leftBlock.length];
        context.beginPath(); context.arc(11 + col * 18, y + wave, cheering ? 4.5 : 3.5, 0, Math.PI * 2); context.fill();
        context.fillStyle = rightBlock[(row * 2 + col + 3) % rightBlock.length];
        context.beginPath(); context.arc(FIELD.width - 29 + col * 18, y + wave, cheering ? 4.5 : 3.5, 0, Math.PI * 2); context.fill();
      }
    }
    for (let col = 0; col < 52; col += 1) {
      for (let row = 0; row < 2; row += 1) {
        const x = 60 + col * 22;
        const wavePos = wavePhase >= 0 ? wavePhase * 52 : -1;
        const inWave = wavePos >= 0 && Math.abs(col - wavePos) < 4;
        const wave = cheering ? -Math.abs(Math.sin(now * 6 - col * 0.35)) * 14
          : inWave ? -6 : Math.sin(now * 1.6 + col * 0.4) * 0.7;
        // Bottom stand: home colours on the left half, visitors on the right.
        context.fillStyle = col < 26 ? leftBlock[(col + row * 5) % leftBlock.length] : rightBlock[(col + row * 5) % rightBlock.length];
        context.beginPath(); context.arc(x, 692 + row * 15 + wave, cheering ? 4.5 : 3.5, 0, Math.PI * 2); context.fill();
      }
    }
    // Advertising boards along both side stands, original sponsors only
    // (no real brands): vertical boards with rotated text, like a broadcast
    // stadium. They sit in the 40 px stand bands, clear of the pitch.
    const adsLeft = [['SENJA COLA', '#7c2d12'], ['KOPI SENJA', '#14532d'], ['WARUNG SENJA', '#1e3a5f']];
    const adsRight = [['BOLA SENJA', '#581c87'], ['TETRAVOICA', '#0f766e'], ['STADION SENJA', '#7c2d12']];
    for (let b = 0; b < 3; b += 1) {
      const by = 150 + b * 190;
      for (const [boards, bx] of [[adsLeft, 20], [adsRight, 1260]]) {
        const [label, bg] = boards[b];
        context.fillStyle = bg;
        context.fillRect(bx - 18, by, 36, 170);
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 2;
        context.strokeRect(bx - 18, by, 36, 170);
        context.save();
        context.translate(bx, by + 85);
        context.rotate(bx < 640 ? Math.PI / 2 : -Math.PI / 2);
        plain(label, 0, 0, 15, '#ffffff', 'center', 'middle');
        context.restore();
      }
    }
    // A couple of flags in the bottom stand.
    for (const [fx, fc] of [[180, '#e5484d'], [1100, '#3b82f6']]) {
      context.strokeStyle = 'rgba(255,255,255,0.7)';
      context.lineWidth = 2;
      context.beginPath(); context.moveTo(fx, 706); context.lineTo(fx, 688); context.stroke();
      context.fillStyle = fc;
      context.beginPath(); context.moveTo(fx, 688); context.lineTo(fx + 16, 692); context.lineTo(fx, 697); context.closePath(); context.fill();
    }
    // (Rain is drawn once per frame in draw(), over the whole field — the
    // second rain pass that used to live here doubled the streaks and the
    // stroke count for no visual gain.)
  }

  function drawPitch(state, target) {
    // The pitch never changes during a match (stripes, speckle, lines,
    // boxes, goals), so it is painted once per stadium into an offscreen
    // canvas and blitted every frame instead of ~300 fill/stroke ops.
    const c = target || context;
    const st = stadiumOf(state);
    // Mown stripes, with a soft vertical shade so the grass has depth.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      c.fillStyle = i % 2 === 0 ? st.stripeA : st.stripeB;
      c.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    const shade = c.createLinearGradient(0, PITCH.y, 0, PITCH.y + PITCH.height);
    shade.addColorStop(0, 'rgba(255,255,255,0.07)');
    shade.addColorStop(0.5, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.10)');
    c.fillStyle = shade;
    c.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Grass speckle: deterministic, faint, so the stripes do not look flat.
    for (let i = 0; i < 260; i += 1) {
      const x = PITCH.x + hash01(i * 3 + 1) * PITCH.width;
      const y = PITCH.y + hash01(i * 7 + 2) * PITCH.height;
      c.fillStyle = hash01(i) < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      c.fillRect(x, y, 2, 2);
    }
    // Boundary, halfway line, centre circle and spot.
    c.strokeStyle = PALETTE.line;
    c.lineWidth = 3;
    c.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    c.beginPath();
    c.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    c.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    c.stroke();
    c.beginPath();
    c.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 80, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 70, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = PALETTE.line;
    c.beginPath();
    c.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 5, 0, Math.PI * 2);
    c.fill();
    // Corner arcs.
    c.strokeStyle = PALETTE.line;
    c.lineWidth = 3;
    for (const [cx, cy, a0, a1] of [
      [PITCH.x, PITCH.y, 0, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI, Math.PI * 1.5],
      [PITCH.x, PITCH.y + PITCH.height, Math.PI * 1.5, Math.PI * 2],
    ]) {
      c.beginPath();
      c.arc(cx, cy, 20, a0, a1);
      c.stroke();
    }
    // Penalty boxes, six-yard boxes, arcs and spots.
    for (const side of [0, 1]) {
      const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 180;
      c.strokeRect(bx, PITCH.y + 150, 180, PITCH.height - 300);
      const sx = side === 0 ? PITCH.x + 70 : PITCH.x + PITCH.width - 70;
      c.strokeRect(sx, PITCH.y + 240, 70 * (side === 0 ? 1 : -1), PITCH.height - 480);
      c.beginPath();
      c.arc(side === 0 ? PITCH.x + 180 : PITCH.x + PITCH.width - 180, PITCH.y + PITCH.height / 2, 60, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      c.stroke();
      c.fillStyle = PALETTE.line;
      c.beginPath();
      c.arc(side === 0 ? PITCH.x + 130 : PITCH.x + PITCH.width - 130, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      c.fill();
    }
    // Goals: a dark net first, so the crowd and ad boards behind it cannot
    // show through the cross-hatch, then white posts with a net.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      c.fillStyle = '#123524';
      c.fillRect(gx, GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 4;
      c.strokeRect(gx, GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      for (let y = GOAL.top + 12; y < GOAL.bottom; y += 12) {
        c.beginPath(); c.moveTo(gx, y); c.lineTo(gx + GOAL.depth, y); c.stroke();
      }
      for (let x = gx + 8; x < gx + GOAL.depth; x += 8) {
        c.beginPath(); c.moveTo(x, GOAL.top); c.lineTo(x, GOAL.bottom); c.stroke();
      }
      // Posts: bright caps at the mouth corners.
      c.fillStyle = '#ffffff';
      c.fillRect(gx - 2, GOAL.top - 3, GOAL.depth + 4, 6);
      c.fillRect(gx - 2, GOAL.bottom - 3, GOAL.depth + 4, 6);
    }
  }

  // Cached pitch per stadium: the offscreen canvas holds the fully painted
  // pitch; drawPitchCached blits it. The cache key is the stadium name, so
  // switching stadiums (1/2/3) rebuilds it once and reuses it after.
  const pitchCache = new Map();
  function drawPitchCached(state) {
    const key = state.stadium;
    let cached = pitchCache.get(key);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = FIELD.width;
      cached.height = FIELD.height;
      const off = cached.getContext('2d');
      drawPitch(state, off);
      pitchCache.set(key, cached);
    }
    context.drawImage(cached, 0, 0);
  }

  // Ball trail + spin, kept in the renderer (purely visual, never in the rules).
  const ballTrail = [];
  let ballAngle = 0;

  function drawPlayers(state, screen) {
    const controlled = state.players[state.controlled];
    // Draw the controlled player last, on top of everyone else: when he is
    // shoulder to shoulder with an opponent, the ring and stamina bar must
    // not look like they belong to the opponent hiding him.
    const order = [];
    for (let i = 0; i < state.players.length; i += 1) {
      if (state.players[i] !== controlled) order.push(i);
    }
    if (controlled) order.push(state.controlled);
    for (const i of order) {
      const p = state.players[i];
      const team = p.team === 'red' ? TEAMS.red : state.opponent;
      // Ring under the player the human controls.
      if (p === controlled && screen === SCREEN_PLAY) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 7, 0, Math.PI * 2);
        context.stroke();
        // Stamina bar under the controlled player, clamped inside the pitch
        // so it never slides into the crowd at the bottom edge.
        const w = 36;
        const barY = Math.min(p.y + PLAYER.radius + 6, PITCH.y + PITCH.height - 7);
        context.fillStyle = 'rgba(0,0,0,0.55)';
        context.fillRect(p.x - w / 2, barY, w, 5);
        context.fillStyle = p.stamina > 40 ? '#4ade80' : '#f87171';
        context.fillRect(p.x - w / 2, barY, (w * p.stamina) / 100, 5);
        // Shot power gauge above the controlled player while Space is held:
        // it fills gold as the shot charges, like a broadcast power meter.
        if (state.shotCharge > 0.05) {
          const pw = 44;
          context.fillStyle = 'rgba(0,0,0,0.6)';
          context.fillRect(p.x - pw / 2, p.y - PLAYER.radius - 16, pw, 7);
          context.fillStyle = state.shotCharge > 0.66 ? '#f87171' : PALETTE.gold;
          context.fillRect(p.x - pw / 2, p.y - PLAYER.radius - 16, pw * state.shotCharge, 7);
          context.strokeStyle = '#ffffff';
          context.lineWidth = 1;
          context.strokeRect(p.x - pw / 2, p.y - PLAYER.radius - 16, pw, 7);
        }
      }
      // Kick pulse: a gold ring bursting out of the player who just kicked.
      if (state.lastKick && state.lastKick.player === i && state.elapsed - state.lastKick.at < 0.45) {
        const age = state.elapsed - state.lastKick.at;
        context.strokeStyle = `rgba(242,201,76,${1 - age / 0.45})`;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 4 + age * 46, 0, Math.PI * 2);
        context.stroke();
      }
      // Run cycle: when a player is moving, his feet alternate and his
      // shirt bobs a couple of pixels, so he reads as running instead of
      // sliding like a token. Standing players stay still — except the
      // scoring team during a goal celebration, who jump and bounce around
      // the scorer while the huddle forms.
      const runSpeed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      const runF = Math.min(1, runSpeed / 300);
      const runPhase = (Date.now() / 1000) * 11 + i * 1.7;
      const celebrating = state.phase === 'goal' && p.team === state.lastScorer && p.role !== 'gk';
      const celebPhase = (Date.now() / 1000) * 9 + i * 1.3;
      const bob = celebrating ? Math.abs(Math.sin(celebPhase)) * 5 : Math.abs(Math.sin(runPhase)) * 2 * runF;
      const footA = celebrating ? Math.sin(celebPhase) * 5 : Math.sin(runPhase) * 4 * runF;
      const footB = celebrating ? Math.sin(celebPhase + Math.PI) * 5 : Math.sin(runPhase + Math.PI) * 4 * runF;
      context.fillStyle = 'rgba(0,0,0,0.45)';
      context.beginPath(); context.ellipse(p.x - 5, p.y + 13 + footA, 3.5, 2, 0, 0, Math.PI * 2); context.fill();
      context.beginPath(); context.ellipse(p.x + 5, p.y + 13 + footB, 3.5, 2, 0, 0, Math.PI * 2); context.fill();
      // Shadow, shirt with a darker shorts half, white trim, number.
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.ellipse(p.x + 3, p.y + 5, PLAYER.radius, PLAYER.radius * 0.55, 0, 0, Math.PI * 2);
      context.fill();
      const cy = p.y - bob; // the shirt rides the bob; feet stay on the grass
      // Keepers wear a bright yellow shirt, like a broadcast match — the old
      // gold dot above a team-coloured shirt was easy to miss in a crowd.
      const shirt = p.role === 'gk' ? '#facc15' : team.color;
      const shirtDark = p.role === 'gk' ? '#713f12' : team.dark;
      const numberColor = p.role === 'gk' ? '#713f12' : '#ffffff';
      context.fillStyle = shirt;
      context.beginPath();
      context.arc(p.x, cy, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = shirtDark;
      context.beginPath();
      context.arc(p.x, cy, PLAYER.radius, 0.15 * Math.PI, 0.85 * Math.PI);
      context.closePath();
      context.fill();
      // A soft highlight on the top of the shirt, so the kit reads as a
      // rounded body instead of a flat coloured disc.
      context.fillStyle = 'rgba(255,255,255,0.16)';
      context.beginPath();
      context.arc(p.x, cy, PLAYER.radius - 3, Math.PI * 1.15, Math.PI * 1.85);
      context.closePath();
      context.fill();
      context.strokeStyle = 'rgba(255,255,255,0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, cy, PLAYER.radius, 0, Math.PI * 2);
      context.stroke();
      // Direction tick: a small arrowhead just outside the shirt, pointing
      // where the player is running. (A wide base angle here used to paint a
      // big white triangle right over the shirt — the base must stay narrow.)
      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (speed > 40) {
        const a = Math.atan2(p.vy, p.vx);
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.moveTo(p.x + Math.cos(a) * (PLAYER.radius + 8), cy + Math.sin(a) * (PLAYER.radius + 8));
        context.lineTo(p.x + Math.cos(a + 0.5) * (PLAYER.radius + 2), cy + Math.sin(a + 0.5) * (PLAYER.radius + 2));
        context.lineTo(p.x + Math.cos(a - 0.5) * (PLAYER.radius + 2), cy + Math.sin(a - 0.5) * (PLAYER.radius + 2));
        context.closePath();
        context.fill();
      }
      text(String(p.number), p.x, cy + 6, 17, numberColor, 'center', 'middle');
      // Role tag under the shirt — above it instead when the player is right
      // at the bottom edge, or the tag lands on the crowd in the stands.
      // Skipped when another player is right on top of this one, or the
      // two tags stack into one unreadable blob (FW over MF).
      let crowded = false;
      for (let j = 0; j < state.players.length; j += 1) {
        if (j === i) continue;
        const q = state.players[j];
        if (Math.abs(q.x - p.x) < 26 && Math.abs(q.y - p.y) < 26) { crowded = true; break; }
      }
      if (!crowded) {
        const labelBelow = p.y + PLAYER.radius + 16 <= PITCH.y + PITCH.height - 4;
        plain(ROLE_LABEL[p.role], p.x, labelBelow ? p.y + PLAYER.radius + 16 : p.y - PLAYER.radius - 32, 11, 'rgba(255,255,255,0.9)', 'center', 'middle');
      }
    }
  }

  function drawBall(state, recordTrail = true) {
    const b = state.ball;
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    ballAngle += speed * 0.00045;
    // Trail: the last few positions, fading, only when the ball is flying.
    // A replay frame must not feed the live trail, or the trail would jump.
    if (recordTrail) {
      ballTrail.push({ x: b.x, y: b.y, s: speed });
      if (ballTrail.length > 14) ballTrail.shift();
    }
    if (speed > 260) {
      for (let i = 0; i < ballTrail.length; i += 1) {
        const t = ballTrail[i];
        const alpha = (i / ballTrail.length) * 0.35;
        context.fillStyle = `rgba(255,255,255,${alpha})`;
        context.beginPath();
        context.arc(t.x, t.y, BALL.radius * (0.4 + 0.5 * (i / ballTrail.length)), 0, Math.PI * 2);
        context.fill();
      }
    }
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(b.x + 2, b.y + 4, BALL.radius, BALL.radius * 0.5, 0, 0, Math.PI * 2);
    context.fill();
    // Halo: a soft pulsing gold ring around the ball, so it is easy to
    // spot at a glance in a screenshot — the old 9 px white dot vanished
    // behind players and at the pitch edges.
    const halo = 0.22 + 0.1 * Math.sin(Date.now() / 260);
    context.strokeStyle = `rgba(242,201,76,${halo})`;
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(b.x, b.y, BALL.radius + 6, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#222';
    context.lineWidth = 1.5;
    context.stroke();
    // Spinning pentagon + patches, so the ball reads as rolling, not a dot.
    context.fillStyle = '#222';
    context.beginPath();
    context.arc(b.x, b.y, 3, 0, Math.PI * 2);
    context.fill();
    for (const a of [0.5, 2.2, 3.9, 5.5]) {
      const ang = a + ballAngle;
      context.beginPath();
      context.arc(b.x + Math.cos(ang) * 6, b.y + Math.sin(ang) * 6, 1.6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawScoreboard(state, screen) {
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
    // Clock and half, with a broadcast-style pulsing LIVE dot beside the half —
    // only while a match is actually being played. Before kick-off the strip
    // says KICK-OFF, at full time it says FULL TIME, and the dot is gone.
    let half;
    if (screen === SCREEN_TITLE) half = 'KICK-OFF';
    else if (screen === SCREEN_OVER || state.phase === 'end') half = 'FULL TIME';
    else half = state.elapsed < MATCH_LENGTH / 2 ? '1st HALF' : '2nd HALF';
    text(clockText(state.elapsed), 1180, 34, 30, '#ffffff', 'right', 'middle');
    plain(half, 1100, 62, 17, PALETTE.muted, 'right', 'middle');
    if (screen === SCREEN_PLAY && state.phase !== 'end') {
      const livePulse = 0.55 + 0.45 * Math.sin(Date.now() / 300);
      context.fillStyle = `rgba(229,72,77,${livePulse})`;
      context.beginPath();
      context.arc(1118, 62, 5, 0, Math.PI * 2);
      context.fill();
      plain('LIVE', 1128, 62, 16, '#ffffff', 'left', 'middle');
    }
    plain('SEPAK BOLA SENJA', 100, 34, 22, PALETTE.gold, 'left', 'middle');
    const mode = state.tournament.enabled
      ? (state.tournament.round === 'final' ? 'Turnamen — FINAL' : state.tournament.round === 'done' ? 'Turnamen' : 'Turnamen — SEMIFINAL')
      : `${stadiumOf(state).name} • ${opp.full}`;
    plain(mode, 100, 62, 17, PALETTE.muted, 'left', 'middle');
    // Possession bar under the strip: red on the left, the visitors on the right.
    const pr = state.stats.possessionRed;
    const pb = state.stats.possessionBlue;
    const share = pr + pb > 0 ? pr / (pr + pb) : 0.5;
    context.fillStyle = TEAMS.red.color;
    context.fillRect(0, 84, FIELD.width * share, 4);
    context.fillStyle = opp.color;
    context.fillRect(FIELD.width * share, 84, FIELD.width * (1 - share), 4);
    context.fillStyle = PALETTE.gold;
    context.fillRect(0, 88, FIELD.width, 2);
  }

  /** A gold trophy, drawn with canvas shapes (original art, no emoji): a cup
   * with two handles on a stem and a plinth, centred at (cx, top). */
  function drawTrophy(cx, top) {
    context.fillStyle = PALETTE.gold;
    context.strokeStyle = '#8a6d1a';
    context.lineWidth = 2;
    // Handles.
    context.beginPath(); context.arc(cx - 26, top + 16, 12, Math.PI * 0.5, Math.PI * 1.5); context.stroke();
    context.beginPath(); context.arc(cx + 26, top + 16, 12, Math.PI * 1.5, Math.PI * 0.5); context.stroke();
    // Cup.
    context.beginPath();
    context.moveTo(cx - 26, top);
    context.lineTo(cx + 26, top);
    context.quadraticCurveTo(cx + 22, top + 34, cx, top + 40);
    context.quadraticCurveTo(cx - 22, top + 34, cx - 26, top);
    context.closePath();
    context.fill();
    context.stroke();
    // Highlight on the cup.
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.fillRect(cx - 18, top + 6, 6, 22);
    // Stem and plinth.
    context.fillStyle = PALETTE.gold;
    context.fillRect(cx - 4, top + 40, 8, 12);
    context.fillRect(cx - 18, top + 52, 36, 6);
    context.fillRect(cx - 24, top + 58, 48, 8);
    context.strokeRect(cx - 24, top + 58, 48, 8);
  }

  function drawPanel(title, lines, prompt, chips, emblem) {
    const width = 680;
    const chipRow = chips ? 56 : 0;
    // A trophy emblem adds a row above the title, so the cup has room.
    const emblemRow = emblem === 'trophy' ? 78 : 0;
    const height = 150 + emblemRow + chipRow + lines.length * 36 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 26, 18, 0.88)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    if (emblem === 'trophy') drawTrophy(FIELD.width / 2, y + 16);
    text(title, FIELD.width / 2, y + 74 + emblemRow, 46, '#ffffff', 'center', 'middle');
    if (chips) {
      // Two team chips with a VS between them, under the title.
      const cw = 210;
      const ch = 40;
      const cy = y + 104 + emblemRow;
      context.fillStyle = chips[0].color;
      context.fillRect(FIELD.width / 2 - cw - 30, cy, cw, ch);
      text(chips[0].label, FIELD.width / 2 - cw / 2 - 30, cy + ch / 2 + 1, 22, '#ffffff', 'center', 'middle');
      context.fillStyle = chips[1].color;
      context.fillRect(FIELD.width / 2 + 30, cy, cw, ch);
      text(chips[1].label, FIELD.width / 2 + cw / 2 + 30, cy + ch / 2 + 1, 22, '#ffffff', 'center', 'middle');
      text('VS', FIELD.width / 2, cy + ch / 2 + 1, 20, PALETTE.gold, 'center', 'middle');
    }
    for (let i = 0; i < lines.length; i += 1) {
      plain(lines[i], FIELD.width / 2, y + 128 + emblemRow + chipRow + i * 36, 21, PALETTE.muted, 'center', 'middle');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 23, PALETTE.gold, 'center', 'middle');
  }

  /** Confetti raining over the whole field, for the champions screen. */
  function drawChampionConfetti() {
    const now = Date.now() / 1000;
    for (let i = 0; i < 90; i += 1) {
      const x = hash01(i * 11 + 5) * FIELD.width;
      const y = ((hash01(i * 7 + 3) * FIELD.height + now * 90) % FIELD.height) - 10;
      context.fillStyle = CROWD_COLORS[i % CROWD_COLORS.length];
      context.fillRect(x, y, 7, 10);
    }
  }

  /** The tournament path so far: "Semifinal: Senja 2 - 1 Biru Malam" etc.,
   * from the results the world recorded after each knockout match. */
  function tournamentPathLines(state) {
    const names = { semi: 'Semifinal', final: 'Final' };
    return state.tournament.results.map((r) => `${names[r.round] || r.round}: Senja ${r.red} - ${r.blue} ${r.opponent}`);
  }

  /** Full match stats, shared by the champion and full-time panels. */
  function statLines(state) {
    const s = state.stats;
    const pr = s.possessionRed;
    const pb = s.possessionBlue;
    const poss = pr + pb > 0 ? Math.round((pr / (pr + pb)) * 100) : 50;
    return [
      `Tembakan ${s.shots} (tepat sasaran ${s.shotsOnTarget})  •  Umpan ${s.passes}`,
      `Penguasaan bola: Senja ${poss}% — ${100 - poss}% ${state.opponent.name}`,
    ];
  }

  function drawGoalBanner(state) {
    // Confetti burst behind the banner, plus confetti raining from the top.
    const t = GOAL_PAUSE - state.goalTimer;
    for (let i = 0; i < 70; i += 1) {
      const a = hash01(i * 3 + 1) * Math.PI * 2;
      const r = 130 + t * 220 * (0.4 + hash01(i * 7 + 2));
      const x = FIELD.width / 2 + Math.cos(a) * r;
      const y = 275 + Math.sin(a) * r * 0.7 + t * 40;
      context.fillStyle = CROWD_COLORS[i % CROWD_COLORS.length];
      context.fillRect(x, y, 7, 7);
    }
    for (let i = 0; i < 50; i += 1) {
      const x = hash01(i * 11 + 5) * FIELD.width;
      const y = ((hash01(i * 7 + 3) * 300 + t * 320) % 700) - 20;
      context.fillStyle = CROWD_COLORS[(i + 2) % CROWD_COLORS.length];
      context.fillRect(x, y, 6, 9);
    }
    // The banner pops in: it grows from 70% to full size in the first 0.3 s.
    const pop = t < 0.3 ? 0.7 + (t / 0.3) * 0.3 : 1;
    const w = 560;
    const h = 188;
    const x = (FIELD.width - w) / 2;
    const y = 200;
    context.save();
    context.translate(FIELD.width / 2, y + h / 2);
    context.scale(pop, pop);
    context.translate(-FIELD.width / 2, -(y + h / 2));
    context.fillStyle = state.lastScorer === 'red' ? TEAMS.red.color : state.opponent.color;
    context.fillRect(x, y, w, h);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 4;
    context.strokeRect(x, y, w, h);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x + 8, y + 8, w - 16, h - 16);
    text('GOOOL!', FIELD.width / 2, y + 58, 58, '#ffffff', 'center', 'middle');
    plain(state.goalMessage, FIELD.width / 2, y + 104, 22, '#ffffff', 'center', 'middle');
    // Broadcast-style shot analysis, like a TV replay graphic.
    if (state.lastShot) {
      plain(`Tembakan ${state.lastShot.speedKmh} km/jam  •  Jarak ${state.lastShot.distM} m`, FIELD.width / 2, y + 132, 18, PALETTE.gold, 'center', 'middle');
    }
    const next = state.lastScorer === 'red' ? state.opponent.full : 'Senja FC';
    plain(`Kick-off berikutnya: ${next}`, FIELD.width / 2, y + 162, 16, 'rgba(255,255,255,0.85)', 'center', 'middle');
    context.restore();
  }

  /** Slow-motion replay of the goal just scored, from the recorded snapshots. */
  function drawReplay(state) {
    const t = GOAL_PAUSE - state.goalTimer; // 1.6 .. 4.0 during the replay
    const snaps = state.replay;
    if (!snaps || snaps.length === 0) return;
    // Play the last 1.2 s (12 snapshots) over the 2.4 s replay window.
    const start = Math.max(0, snaps.length - 12);
    const span = snaps.length - 1 - start;
    const idx = Math.min(snaps.length - 1, start + Math.floor(((t - 1.6) / 2.4) * span));
    const snap = snaps[idx];
    const replayState = {
      ...state,
      players: snap.players,
      ball: snap.ball,
      controlled: -1,
      lastKick: { player: -1, at: -1 },
      phase: 'play',
    };
    drawPitchCached(state);
    drawPlayers(replayState, SCREEN_PLAY);
    drawBall(replayState, false);
    // REPLAY tag, broadcast style, with the shot analysis under it.
    context.fillStyle = 'rgba(0,0,0,0.75)';
    context.fillRect(40, 100, 190, 34);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(40, 100, 190, 34);
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.arc(62, 117, 6, 0, Math.PI * 2);
    context.fill();
    text('REPLAY', 140, 117, 18, '#ffffff', 'center', 'middle');
    if (state.lastShot) {
      context.fillStyle = 'rgba(0,0,0,0.6)';
      context.fillRect(40, 140, 300, 28);
      plain(`Tembakan ${state.lastShot.speedKmh} km/jam  •  Jarak ${state.lastShot.distM} m`, 52, 154, 16, '#ffffff', 'left', 'middle');
    }
  }

  function draw(state, screen) {
    const st = stadiumOf(state);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = st.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // During the second half of the goal celebration the live picture is
    // replaced by a slow-motion replay of the goal (broadcast style).
    const inReplay = screen === SCREEN_PLAY && state.phase === 'goal'
      && (GOAL_PAUSE - state.goalTimer) >= 1.6;
    drawStadium(state);
    if (inReplay) {
      drawReplay(state);
    } else {
      drawPitchCached(state);
      drawPlayers(state, screen);
      drawBall(state);
    }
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
    drawScoreboard(state, screen);
    // Goal flash: a pulsing gold glow over the whole pitch while the
    // celebration runs, like the floodlights flaring after a goal.
    if (state.phase === 'goal' && screen === SCREEN_PLAY) {
      const pulse = 0.14 + 0.08 * Math.sin(Date.now() / 160);
      const flash = context.createRadialGradient(FIELD.width / 2, 360, 60, FIELD.width / 2, 360, 760);
      flash.addColorStop(0, `rgba(242,201,76,${pulse})`);
      flash.addColorStop(1, 'rgba(242,201,76,0)');
      context.fillStyle = flash;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (state.phase === 'goal' && screen === SCREEN_PLAY && !inReplay) drawGoalBanner(state);
    // Kick-off banner: a short pill under the scoreboard after every kick-off.
    if (screen === SCREEN_PLAY && state.phase === 'play' && state.kickoff && state.kickoff.timer > 0) {
      const team = state.kickoff.team === 'red' ? 'Senja FC' : state.opponent.full;
      const label = `KICK-OFF — ${team}  •  ${st.name}`;
      context.fillStyle = 'rgba(0,0,0,0.65)';
      context.fillRect(FIELD.width / 2 - 190, 100, 380, 30);
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      context.strokeRect(FIELD.width / 2 - 190, 100, 380, 30);
      text(label, FIELD.width / 2, 121, 17, '#ffffff', 'center', 'middle');
    }
    if (screen === SCREEN_TITLE) {
      const titleLines = [
        'Senja FC lawan 4 tim — 90 menit, gol terbanyak menang.',
        `Stadion: ${st.name}  •  Lawan: ${state.opponent.full}`,
        'Gerak: WASD / panah  •  Tembak: tahan Space = keras',
        'Mouse: tahan klik = charge, arahkan ke gawang, lepas = tembak',
        'Umpan: X  •  Sprint: Shift  •  T: turnamen  •  L: penalti',
        '1/2/3: ganti stadion  •  F: tendangan bebas (5 percobaan)',
      ];
      if (state.tournament.enabled) {
        titleLines.push('BRACKET: Semifinal Senja vs Biru Malam  →  Final vs Kuning Petir');
        const semi = state.tournament.results.find((r) => r.round === 'semi');
        if (semi) titleLines.push(`Semifinal selesai: Senja ${semi.red} - ${semi.blue} Biru Malam`);
      }
      drawPanel('SEPAK BOLA SENJA', titleLines, 'Space: mulai  •  T: turnamen  •  L: penalti  •  F: bebas', [
        { label: 'SENJA FC', color: TEAMS.red.color },
        { label: state.opponent.full.toUpperCase(), color: state.opponent.color },
      ]);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['Pertandingan menunggu. Istirahat sebentar.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      const r = state.score.red;
      const b = state.score.blue;
      if (state.champion) {
        // Champions get the full treatment: confetti raining over the field,
        // a gold trophy above the title, and the road to the title — the
        // semifinal and final scores the world recorded on the way.
        drawChampionConfetti();
        drawPanel('JUARA TURNAMEN!', [
          `Senja FC ${r}  -  ${b} ${state.opponent.full}`,
          'Senja FC menjuarai turnamen 4 tim di Stadion Senja!',
          ...tournamentPathLines(state),
          ...statLines(state),
        ], 'Tekan R atau Space untuk main lagi', null, 'trophy');
      } else {
        const winner = r > b ? 'Senja FC menang!' : b > r ? `${state.opponent.full} menang!` : 'Hasil imbang!';
        const lines = [
          `Senja FC ${r}  -  ${b} ${state.opponent.full}`,
          winner,
          ...statLines(state),
        ];
        if (state.tournament.enabled && state.tournament.round === 'done') {
          lines.push('Turnamen selesai — Senja FC gugur.');
        }
        drawPanel('FULL TIME', lines, 'Tekan R atau Space untuk main lagi');
      }
    }
    // Bottom help pill while playing — narrow, so the crowd still shows at the sides,
    // and near-opaque, so the crowd dots behind it cannot bleed through the text.
    if (screen === SCREEN_PLAY) {
      // The pill is wider than its text now: the old 480 px pill was
      // narrower than the ~650 px line, so the words spilled onto the crowd.
      context.fillStyle = 'rgba(0,0,0,0.88)';
      context.fillRect(230, FIELD.height - 30, 820, 24);
      plain('WASD gerak  •  Space / klik tahan: tembak  •  X umpan  •  Shift sprint  •  P jeda', FIELD.width / 2, FIELD.height - 13, 15, 'rgba(255,255,255,0.9)', 'center', 'middle');
    }
  }

  /** Penalty shootout scene: goal at the top, spot below, keeper on the line. */
  function drawPenalty(pen) {
    const opp = pen.opponent;
    const cheering = pen.phase === 'result' && pen.lastResult.startsWith('GOL');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0b1524';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // Stands with a crowd in team blocks — Senja's end on the left half,
    // the visitors' on the right — that jumps when a goal goes in.
    context.fillStyle = '#13273a';
    context.fillRect(0, 90, FIELD.width, 170);
    const jump = cheering ? 8 : 0;
    const penLeft = ['#e5484d', '#f4f7f5', '#e5484d', '#a92c30', '#f2c94c'];
    const penRight = [opp.color, '#f4f7f5', opp.color, '#f2c94c', '#ffffff'];
    for (let i = 0; i < 700; i += 1) {
      const row = Math.floor(i / 70);
      const col = i % 70;
      const x = 20 + col * 18;
      const y = 110 + row * 16 + (cheering ? Math.sin((Date.now() / 90) + col * 0.9) * jump : 0);
      context.fillStyle = col < 35 ? penLeft[(row + col) % penLeft.length] : penRight[(row + col) % penRight.length];
      context.fillRect(x, y, 9, 9);
    }
    // Advertising strip under the stands, original sponsors only.
    context.fillStyle = '#7c2d12';
    context.fillRect(0, 238, FIELD.width, 22);
    context.fillStyle = '#14532d';
    context.fillRect(0, 238, FIELD.width / 2, 22);
    plain('SENJA COLA  •  KOPI SENJA  •  WARUNG SENJA  •  BOLA SENJA', FIELD.width / 2, 253, 15, '#ffffff', 'center', 'middle');
    // Pitch.
    const grad = context.createLinearGradient(0, 260, 0, FIELD.height);
    grad.addColorStop(0, '#3d9950');
    grad.addColorStop(1, '#2c7a3c');
    context.fillStyle = grad;
    context.fillRect(0, 260, FIELD.width, FIELD.height - 260);
    for (let i = 0; i < 6; i += 1) {
      context.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
      context.fillRect(0, 260 + i * 77, FIELD.width, 77);
    }
    // Penalty box lines.
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 3;
    context.strokeRect(400, 260, 480, 130);
    context.strokeRect(520, 260, 240, 60);
    context.beginPath();
    context.arc(640, 560, 60, Math.PI * 0.15, Math.PI * 0.85);
    context.stroke();
    // Goal: a dark net first, so the crowd behind it cannot show through,
    // then the cross-hatch and the posts.
    context.fillStyle = '#123524';
    context.fillRect(480, 150, 320, 90);
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 1;
    for (let gx = 480; gx <= 800; gx += 16) {
      context.beginPath(); context.moveTo(gx, 150); context.lineTo(gx, 240); context.stroke();
    }
    for (let gy = 150; gy <= 240; gy += 15) {
      context.beginPath(); context.moveTo(480, gy); context.lineTo(800, gy); context.stroke();
    }
    context.fillStyle = '#ffffff';
    context.fillRect(474, 144, 12, 102);
    context.fillRect(794, 144, 12, 102);
    context.fillRect(474, 144, 332, 12);
    // Aim zones, shown while the human is shooting.
    if (pen.phase === 'aim') {
      for (let z = 0; z < 5; z += 1) {
        const zx = 510 + z * 60;
        const zy = pen.aimHigh ? 165 : 220;
        const active = z === pen.aimZone;
        context.fillStyle = active ? PALETTE.gold : 'rgba(255,255,255,0.45)';
        context.beginPath();
        context.arc(zx, zy, active ? 11 : 7, 0, Math.PI * 2);
        context.fill();
        if (active) {
          context.strokeStyle = '#ffffff';
          context.lineWidth = 2;
          context.beginPath();
          context.arc(zx, zy, 16, 0, Math.PI * 2);
          context.stroke();
        }
      }
      // Dashed aim line from the ball to the chosen corner.
      context.strokeStyle = 'rgba(242,201,76,0.8)';
      context.lineWidth = 2;
      context.setLineDash([8, 8]);
      context.beginPath();
      context.moveTo(pen.ball.x, pen.ball.y);
      context.lineTo(510 + pen.aimZone * 60, pen.aimHigh ? 165 : 220);
      context.stroke();
      context.setLineDash([]);
    }
    // Shooter (red, number 9) behind the ball when Senja shoots.
    if (pen.shooter === 'red') {
      context.fillStyle = 'rgba(0,0,0,0.3)';
      context.beginPath(); context.ellipse(642, 628, 16, 6, 0, 0, Math.PI * 2); context.fill();
      context.fillStyle = TEAMS.red.color;
      context.beginPath(); context.arc(640, 610, 16, 0, Math.PI * 2); context.fill();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.stroke();
      text('9', 640, 611, 16, '#ffffff', 'center', 'middle');
    }
    // Keeper on the line: opponent colour when Senja shoots, red when Senja saves.
    const keeperColor = pen.shooter === 'red' ? opp.color : TEAMS.red.color;
    const keeperY = 198;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath(); context.ellipse(pen.keeperX + 2, keeperY + 16, 15, 5, 0, 0, Math.PI * 2); context.fill();
    context.fillStyle = keeperColor;
    context.beginPath(); context.arc(pen.keeperX, keeperY, 17, 0, Math.PI * 2); context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2;
    context.stroke();
    text('GK', pen.keeperX, keeperY + 1, 13, '#ffffff', 'center', 'middle');
    // Ball.
    if (pen.ball.visible) {
      context.fillStyle = 'rgba(0,0,0,0.3)';
      context.beginPath(); context.ellipse(pen.ball.x + 2, pen.ball.y + 4, 9, 4, 0, 0, Math.PI * 2); context.fill();
      context.fillStyle = PALETTE.ball;
      context.beginPath(); context.arc(pen.ball.x, pen.ball.y, 9, 0, Math.PI * 2); context.fill();
      context.strokeStyle = '#222';
      context.lineWidth = 1.5;
      context.stroke();
    }
    // Scoreboard strip.
    context.fillStyle = 'rgba(8, 20, 13, 0.95)';
    context.fillRect(0, 0, FIELD.width, 84);
    context.fillStyle = TEAMS.red.color;
    context.fillRect(360, 18, 150, 48);
    text('SENJA', 435, 51, 24, '#ffffff', 'center', 'middle');
    context.fillStyle = opp.color;
    context.fillRect(770, 18, 150, 48);
    text(opp.name, 845, 51, 24, '#ffffff', 'center', 'middle');
    text(`${pen.redScore}  -  ${pen.blueScore}`, 640, 56, 44, '#ffffff', 'center', 'middle');
    plain('ADU PENALTI', 100, 34, 22, PALETTE.gold, 'left', 'middle');
    plain(pen.suddenDeath ? `SUDDEN DEATH — Ronde ${pen.round}` : `Ronde ${pen.round} dari 5`, 100, 62, 17, PALETTE.muted, 'left', 'middle');
    plain(`Tendangan ${pen.kicksRed} - ${pen.kicksBlue}`, 1180, 62, 17, PALETTE.muted, 'right', 'middle');
    // Result banner.
    if (pen.phase === 'result') {
      const win = pen.lastResult.startsWith('GOL') && pen.shooter === 'red';
      context.fillStyle = win ? 'rgba(229,72,77,0.92)' : 'rgba(10,26,18,0.92)';
      context.fillRect(340, 300, 600, 90);
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.strokeRect(340, 300, 600, 90);
      text(pen.lastResult.startsWith('GOL') ? 'GOOOL!' : 'TERSELAMATKAN!', 640, 335, 40, '#ffffff', 'center', 'middle');
      plain(pen.lastResult, 640, 368, 19, '#ffffff', 'center', 'middle');
    }
    if (pen.phase === 'done') {
      drawPanel(pen.winner === 'red' ? 'SENJA FC MENANG!' : `${opp.full.toUpperCase()} MENANG!`, [
        `Adu penalti berakhir ${pen.redScore} - ${pen.blueScore}`,
        pen.winner === 'red' ? 'Senja FC memenangi adu penalti di Stadion Senja!' : 'Coba lagi — kiper lawan kali ini lebih sigap.',
      ], 'Tekan R untuk adu penalti lagi  •  Esc untuk kembali ke menu');
      return;
    }
    // Countdown bar while the opponent is about to shoot.
    if (pen.phase === 'keeper') {
      const frac = Math.max(0, pen.phaseTimer / 1.4);
      context.fillStyle = 'rgba(0,0,0,0.65)';
      context.fillRect(490, 420, 300, 22);
      context.fillStyle = PALETTE.gold;
      context.fillRect(490, 420, 300 * frac, 22);
      plain('Tebak arah tembakan — gerakkan kiper!', 640, 452, 17, '#ffffff', 'center', 'middle');
    }
    // Bottom message pill.
    context.fillStyle = 'rgba(0,0,0,0.88)';
    context.fillRect(240, FIELD.height - 34, 800, 28);
    plain(pen.message, FIELD.width / 2, FIELD.height - 15, 17, 'rgba(255,255,255,0.9)', 'center', 'middle');
    plain('A/D / mouse: arah  •  W/S: atas/bawah  •  Space / klik tahan: power, lepas = tembak  •  Esc: keluar', FIELD.width / 2, FIELD.height - 52, 15, 'rgba(255,255,255,0.65)', 'center', 'middle');
  }

  /** Free-kick scene: ball on the spot, a three-man wall, keeper on the line. */
  function drawFreeKick(fk) {
    const opp = fk.opponent;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0b1524';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // Stands with a crowd in team blocks — Senja's end on the left half,
    // the visitors' on the right.
    context.fillStyle = '#13273a';
    context.fillRect(0, 90, FIELD.width, 170);
    const fkLeft = ['#e5484d', '#f4f7f5', '#e5484d', '#a92c30', '#f2c94c'];
    const fkRight = [opp.color, '#f4f7f5', opp.color, '#f2c94c', '#ffffff'];
    for (let i = 0; i < 700; i += 1) {
      const row = Math.floor(i / 70);
      const col = i % 70;
      context.fillStyle = col < 35 ? fkLeft[(row + col) % fkLeft.length] : fkRight[(row + col) % fkRight.length];
      context.fillRect(20 + col * 18, 110 + row * 16, 9, 9);
    }
    // Advertising strip under the stands, original sponsors only.
    context.fillStyle = '#7c2d12';
    context.fillRect(0, 238, FIELD.width, 22);
    context.fillStyle = '#14532d';
    context.fillRect(0, 238, FIELD.width / 2, 22);
    plain('SENJA COLA  •  KOPI SENJA  •  WARUNG SENJA  •  BOLA SENJA', FIELD.width / 2, 253, 15, '#ffffff', 'center', 'middle');
    // Pitch.
    const grad = context.createLinearGradient(0, 260, 0, FIELD.height);
    grad.addColorStop(0, '#3d9950');
    grad.addColorStop(1, '#2c7a3c');
    context.fillStyle = grad;
    context.fillRect(0, 260, FIELD.width, FIELD.height - 260);
    for (let i = 0; i < 6; i += 1) {
      context.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
      context.fillRect(0, 260 + i * 77, FIELD.width, 77);
    }
    // Penalty box lines and the spot.
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 3;
    context.strokeRect(400, 260, 480, 130);
    context.strokeRect(520, 260, 240, 60);
    context.beginPath();
    context.arc(640, 560, 60, Math.PI * 0.15, Math.PI * 0.85);
    context.stroke();
    // Goal: dark net, cross-hatch, posts.
    context.fillStyle = '#123524';
    context.fillRect(480, 150, 320, 90);
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 1;
    for (let gx = 480; gx <= 800; gx += 16) {
      context.beginPath(); context.moveTo(gx, 150); context.lineTo(gx, 240); context.stroke();
    }
    for (let gy = 150; gy <= 240; gy += 15) {
      context.beginPath(); context.moveTo(480, gy); context.lineTo(800, gy); context.stroke();
    }
    context.fillStyle = '#ffffff';
    context.fillRect(474, 144, 12, 102);
    context.fillRect(794, 144, 12, 102);
    context.fillRect(474, 144, 332, 12);
    // The wall: three visitors shoulder to shoulder, jumping as the ball is struck.
    const jump = fk.wallJump > 0 ? fk.wallJump * 14 : 0;
    for (let w = 0; w < 3; w += 1) {
      const wx = 580 + w * 60;
      const wy = 400 - jump;
      context.fillStyle = 'rgba(0,0,0,0.3)';
      context.beginPath(); context.ellipse(wx + 2, wy + 16, 15, 5, 0, 0, Math.PI * 2); context.fill();
      context.fillStyle = opp.color;
      context.beginPath(); context.arc(wx, wy, 17, 0, Math.PI * 2); context.fill();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.stroke();
      text(String(w + 2), wx, wy + 1, 13, '#ffffff', 'center', 'middle');
    }
    // Aim zones, shown while aiming.
    if (fk.phase === 'aim') {
      for (let z = 0; z < 5; z += 1) {
        const zx = 510 + z * 60;
        const zy = fk.aimHigh ? 165 : 220;
        const active = z === fk.aimZone;
        context.fillStyle = active ? PALETTE.gold : 'rgba(255,255,255,0.45)';
        context.beginPath();
        context.arc(zx, zy, active ? 11 : 7, 0, Math.PI * 2);
        context.fill();
        if (active) {
          context.strokeStyle = '#ffffff';
          context.lineWidth = 2;
          context.beginPath();
          context.arc(zx, zy, 16, 0, Math.PI * 2);
          context.stroke();
        }
      }
      context.strokeStyle = 'rgba(242,201,76,0.8)';
      context.lineWidth = 2;
      context.setLineDash([8, 8]);
      context.beginPath();
      context.moveTo(fk.ball.x, fk.ball.y);
      context.lineTo(510 + fk.aimZone * 60, fk.aimHigh ? 165 : 220);
      context.stroke();
      context.setLineDash([]);
      // Power gauge while Space is held.
      if (fk.power > 0.05) {
        context.fillStyle = 'rgba(0,0,0,0.65)';
        context.fillRect(490, 470, 300, 16);
        context.fillStyle = fk.power > 0.8 ? '#f87171' : fk.power < 0.45 ? '#f87171' : PALETTE.gold;
        context.fillRect(490, 470, 300 * fk.power, 16);
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1;
        context.strokeRect(490, 470, 300, 16);
        plain('POWER', 640, 462, 14, '#ffffff', 'center', 'middle');
        // The sweet spot: gold band where the shot clears the wall and stays under the bar.
        context.fillStyle = 'rgba(74,222,128,0.9)';
        context.fillRect(490 + 300 * 0.45, 470, 300 * 0.5, 4);
      }
    }
    // Shooter (red, number 9) behind the ball.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath(); context.ellipse(642, 628, 16, 6, 0, 0, Math.PI * 2); context.fill();
    context.fillStyle = TEAMS.red.color;
    context.beginPath(); context.arc(640, 610, 16, 0, Math.PI * 2); context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2;
    context.stroke();
    text('9', 640, 611, 16, '#ffffff', 'center', 'middle');
    // Keeper on the line.
    const keeperY = 198;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath(); context.ellipse(fk.keeperX + 2, keeperY + 16, 15, 5, 0, 0, Math.PI * 2); context.fill();
    context.fillStyle = opp.color;
    context.beginPath(); context.arc(fk.keeperX, keeperY, 17, 0, Math.PI * 2); context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2;
    context.stroke();
    text('GK', fk.keeperX, keeperY + 1, 13, '#ffffff', 'center', 'middle');
    // Ball.
    if (fk.ball.visible) {
      context.fillStyle = 'rgba(0,0,0,0.3)';
      context.beginPath(); context.ellipse(fk.ball.x + 2, fk.ball.y + 4, 9, 4, 0, 0, Math.PI * 2); context.fill();
      context.fillStyle = PALETTE.ball;
      context.beginPath(); context.arc(fk.ball.x, fk.ball.y, 9, 0, Math.PI * 2); context.fill();
      context.strokeStyle = '#222';
      context.lineWidth = 1.5;
      context.stroke();
    }
    // Scoreboard strip.
    context.fillStyle = 'rgba(8, 20, 13, 0.95)';
    context.fillRect(0, 0, FIELD.width, 84);
    context.fillStyle = TEAMS.red.color;
    context.fillRect(360, 18, 150, 48);
    text('SENJA', 435, 51, 24, '#ffffff', 'center', 'middle');
    context.fillStyle = opp.color;
    context.fillRect(770, 18, 150, 48);
    text(opp.name, 845, 51, 24, '#ffffff', 'center', 'middle');
    text(`${fk.goals}  /  5`, 640, 56, 44, '#ffffff', 'center', 'middle');
    plain('TENDANGAN BEBAS', 100, 34, 22, PALETTE.gold, 'left', 'middle');
    plain(`Percobaan ${fk.attempt} dari 5  •  ${fk.goals} gol`, 100, 62, 17, PALETTE.muted, 'left', 'middle');
    // Result banner.
    if (fk.phase === 'result') {
      const scored = fk.lastResult.startsWith('GOOOL');
      context.fillStyle = scored ? 'rgba(229,72,77,0.92)' : 'rgba(10,26,18,0.92)';
      context.fillRect(340, 300, 600, 90);
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.strokeRect(340, 300, 600, 90);
      text(scored ? 'GOOOL!' : 'GAGAL!', 640, 335, 40, '#ffffff', 'center', 'middle');
      plain(fk.lastResult, 640, 368, 19, '#ffffff', 'center', 'middle');
    }
    if (fk.phase === 'done') {
      drawPanel('TENDANGAN BEBAS SELESAI', [
        `Senja FC mencetak ${fk.goals} gol dari 5 tendangan bebas.`,
        fk.rating,
      ], 'Tekan R untuk coba lagi  •  Esc untuk kembali ke menu');
      return;
    }
    // Bottom message pill.
    context.fillStyle = 'rgba(0,0,0,0.88)';
    context.fillRect(240, FIELD.height - 34, 800, 28);
    plain(fk.message, FIELD.width / 2, FIELD.height - 15, 17, 'rgba(255,255,255,0.9)', 'center', 'middle');
    plain('A/D / mouse: arah  •  W/S: atas/bawah  •  Tahan Space / klik: power, lepas = tembak  •  Esc: keluar', FIELD.width / 2, FIELD.height - 52, 15, 'rgba(255,255,255,0.65)', 'center', 'middle');
  }

  return { draw, drawPenalty, drawFreeKick, resize };
}
