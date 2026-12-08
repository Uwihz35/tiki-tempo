// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 pitch is scaled to fit the window and centred. Flat shapes,
// canvas text for the scoreboard, the momentum meter, the commentator ticker
// and the panels — no images, so the game needs no assets at all.

import { BALL, FIELD, FONT, GOAL, MATCH_SECONDS, MOMENTUM, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(seconds) {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let crowdSeed = [];
  for (let i = 0; i < 420; i += 1) {
    crowdSeed.push({ x: Math.random(), y: Math.random(), c: i % 4, s: 3 + (i % 3) });
  }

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
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function drawCrowd(state, time) {
    const jump = state.crowd;
    context.fillStyle = '#12291b';
    context.fillRect(0, 0, FIELD.width, PITCH.y - 8);
    context.fillRect(0, PITCH.y + PITCH.height + 8, FIELD.width, FIELD.height - PITCH.y - PITCH.height - 8);
    for (let i = 0; i < crowdSeed.length; i += 1) {
      const d = crowdSeed[i];
      const top = i % 2 === 0;
      const x = 16 + d.x * (FIELD.width - 32);
      const baseY = top ? 12 + d.y * 58 : PITCH.y + PITCH.height + 20 + d.y * 58;
      const bounce = jump > 0.5 ? Math.abs(Math.sin(time * 9 + i)) * 10 * jump : 0;
      const colors = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
      circle(x, baseY - bounce, d.s, colors[d.c]);
    }
  }

  function drawPitch() {
    const { x, y, width, height } = PITCH;
    for (let i = 0; i < 10; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(x + (width / 10) * i, y, width / 10, height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(x + width / 2, y);
    context.lineTo(x + width / 2, y + height);
    context.stroke();
    context.beginPath();
    context.arc(x + width / 2, y + height / 2, 72, 0, Math.PI * 2);
    context.stroke();
    circle(x + width / 2, y + height / 2, 4, PALETTE.line);
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(side === 0 ? x : x + width - 150, y + height / 2 - 130, 150, 260);
      context.strokeRect(side === 0 ? x : x + width - 62, y + height / 2 - 78, 62, 156);
      context.beginPath();
      context.arc(gx + dir * 118, y + height / 2, 5, 0, Math.PI * 2);
      context.fillStyle = PALETTE.line;
      context.fill();
      // Corner arcs.
      const cx = side === 0 ? x : x + width;
      context.beginPath();
      context.arc(cx, y, 16, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      context.stroke();
      context.beginPath();
      context.arc(cx, y + height, 16, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
      context.stroke();
    }
    // Goals, drawn as nets jutting out of each end.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x - GOAL.width : x + width;
      const gy = y + height / 2 - GOAL.mouth / 2;
      context.fillStyle = 'rgba(255,255,255,0.16)';
      context.fillRect(gx, gy, GOAL.width, GOAL.mouth);
      context.strokeStyle = '#ffffff';
      context.lineWidth = 4;
      context.strokeRect(gx, gy, GOAL.width, GOAL.mouth);
      context.lineWidth = 1;
      context.strokeStyle = 'rgba(255,255,255,0.5)';
      for (let i = 1; i < 4; i += 1) {
        context.beginPath();
        context.moveTo(gx, gy + (GOAL.mouth / 4) * i);
        context.lineTo(gx + GOAL.width, gy + (GOAL.mouth / 4) * i);
        context.stroke();
      }
    }
  }

  function drawPlayers(state, time) {
    const ball = state.ball;
    for (const p of state.players) {
      const team = TEAMS[p.team];
      // Shadow.
      circle(p.x + 3, p.y + 4, PLAYER.radius, 'rgba(0,0,0,0.25)');
      // Controlled-player ring.
      if (state.players[state.controlled] === p) {
        context.strokeStyle = `rgba(255,255,255,${0.65 + 0.35 * Math.sin(time * 5)})`;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.moveTo(p.x, p.y - PLAYER.radius - 14);
        context.lineTo(p.x - 6, p.y - PLAYER.radius - 22);
        context.lineTo(p.x + 6, p.y - PLAYER.radius - 22);
        context.closePath();
        context.fill();
      }
      circle(p.x, p.y, PLAYER.radius, team.kit);
      context.strokeStyle = team.trim;
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius - 1, 0, Math.PI * 2);
      context.stroke();
      text(String(p.index + 1), p.x, p.y + 5, 15, '#ffffff', 'center', true);
      // Facing tick.
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(p.x + Math.cos(p.facing) * (PLAYER.radius + 5), p.y + Math.sin(p.facing) * (PLAYER.radius + 5));
      context.stroke();
    }
    // Ball with a short trail and a shadow.
    circle(ball.x + 3, ball.y + 5, BALL.radius, 'rgba(0,0,0,0.3)');
    if (Math.hypot(ball.vx, ball.vy) > 200) {
      context.strokeStyle = 'rgba(255,255,255,0.5)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(ball.x - ball.vx * 0.03, ball.y - ball.vy * 0.03);
      context.lineTo(ball.x, ball.y);
      context.stroke();
    }
    circle(ball.x, ball.y, BALL.radius, PALETTE.ball);
    context.strokeStyle = '#222';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    context.stroke();
    circle(ball.x - 2, ball.y - 2, 2.5, '#222');
    circle(ball.x + 3, ball.y + 2, 2, '#222');
  }

  function drawScoreboard(state) {
    const cx = FIELD.width / 2;
    const w = 460;
    const h = 62;
    const x = cx - w / 2;
    const y = 8;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(TEAMS[0].short, x + 18, y + 40, 26, TEAMS[0].kit, 'left', true);
    text(TEAMS[1].short, x + w - 18, y + 40, 26, TEAMS[1].kit, 'right', true);
    text(`${state.score[0]} - ${state.score[1]}`, cx, y + 42, 32, PALETTE.text, 'center', true);
    text(fmtClock(state.clock), cx, y + h + 24, 20, PALETTE.muted, 'center', true);
    // Momentum meter: five segments under the scoreboard.
    const m = state.momentum;
    const mw = 260;
    const mx = cx - mw / 2;
    const my = y + h + 34;
    context.fillStyle = 'rgba(6,20,12,0.82)';
    context.fillRect(mx - 92, my - 6, mw + 184, 46);
    text('MOMENTUM', mx - 10, my + 13, 13, m.full ? PALETTE.gold : PALETTE.muted, 'right', true);
    for (let i = 0; i < MOMENTUM.passesToFull; i += 1) {
      const filled = i < m.chain;
      context.fillStyle = filled ? (m.full ? PALETTE.gold : TEAMS[0].kit) : 'rgba(255,255,255,0.14)';
      context.fillRect(mx + i * 54, my, 48, 16);
    }
    if (m.full) text('TEMPO MAX — next shot is boosted!', cx, my + 38, 17, PALETTE.gold, 'center', true);
    else if (m.chain > 0) text(`${m.chain}/${MOMENTUM.passesToFull} passes — keep the ball!`, cx, my + 38, 15, PALETTE.muted, 'center');
  }

  function drawStamina(state) {
    const p = state.players[state.controlled];
    if (!p) return;
    const x = 24;
    const y = FIELD.height - 76;
    text('SPRINT', x, y - 8, 13, PALETTE.muted, 'left', true);
    context.fillStyle = 'rgba(255,255,255,0.14)';
    context.fillRect(x, y, 150, 12);
    context.fillStyle = p.stamina > 30 ? PALETTE.gold : PALETTE.danger;
    context.fillRect(x, y, 150 * (p.stamina / 100), 12);
    text('WASD move · Space pass · Click / K shoot · Shift sprint', FIELD.width - 24, y + 10, 14, PALETTE.muted, 'right');
  }

  function drawTicker(commentary, time) {
    const y = FIELD.height - 44;
    context.fillStyle = commentary.flash > 0 ? '#3a2b00' : PALETTE.panel;
    context.fillRect(0, y, FIELD.width, 44);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(FIELD.width, y);
    context.stroke();
    text('RADIO', 24, y + 29, 15, PALETTE.gold, 'left', true);
    text(commentary.line, 110, y + 29, 17, commentary.flash > 0 ? PALETTE.gold : PALETTE.text, 'left');
  }

  function drawPanel(title, lines, prompt) {
    const w = 640;
    const h = 150 + lines.length * 32;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = 'rgba(6,20,12,0.92)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.strokeRect(x, y, w, h);
    text(title, FIELD.width / 2, y + 62, 44, PALETTE.text, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 108 + i * 32, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + h - 26, 21, PALETTE.gold, 'center', true);
  }

  function draw(state, screen, best, commentary, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawCrowd(state, time);
    drawPitch();
    drawPlayers(state, time);
    drawScoreboard(state);
    if (state.phase === 'goal' || state.goalFlash > 0) {
      const a = Math.min(1, state.goalFlash);
      context.globalAlpha = a;
      text('GOAL!', FIELD.width / 2, 330, 92, PALETTE.gold, 'center', true);
      text(`${TEAMS[state.lastScorer].name} score — ${state.score[0]} : ${state.score[1]}`, FIELD.width / 2, 380, 26, PALETTE.text, 'center', true);
      context.globalAlpha = 1;
    }
    drawStamina(state);
    drawTicker(commentary, time);
    if (screen === SCREEN_TITLE) {
      drawPanel('TIKI TEMPO', [
        'A two-minute five-a-side match. Keep the ball, build the tempo, score.',
        'Pass in a chain of five without losing it and your next shot is boosted.',
        'WASD / arrows move · Space pass · Click or K shoot · Shift sprint · Tab switch',
      ], 'Press Enter or click to kick off');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is stopped. The crowd waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const winner = state.score[0] === state.score[1] ? 'A draw — honours even' : `${TEAMS[state.score[0] > state.score[1] ? 0 : 1].name} win it!`;
      drawPanel('FULL TIME', [
        `${TEAMS[0].name} ${state.score[0]} — ${state.score[1]} ${TEAMS[1].name}`,
        winner,
        `Shots: ${state.shots[0]} — ${state.shots[1]}   ·   Best result: ${best}`,
      ], 'Press Enter or click for a rematch');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / (rect.width / FIELD.width),
      y: (clientY - rect.top) / (rect.height / FIELD.height),
    };
  } };
}
