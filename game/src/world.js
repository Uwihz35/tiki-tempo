// The game's rules and state, with no drawing and no browser in it: players,
// the ball, possession, passing, shooting, tackles, the Momentum Tiki-Taka
// chain, stamina, the clock and goals. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sound,
// commentary, crowd) without the world knowing about screens.

import { BALL, FIELD, GOAL, MATCH_SECONDS, MOMENTUM, PITCH, PLAYER, TEAMS } from './config.js';
import { steerPlayers } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_SHOT = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_OVER = 32;
export const EVENT_FULL = 64;

const ROLES = ['gk', 'df', 'mf', 'mf', 'fw'];
// Formation offsets (fractions of the pitch), team 0 attacks right.
const SPOTS = [
  { x: 0.04, y: 0.5 },
  { x: 0.24, y: 0.3 },
  { x: 0.45, y: 0.68 },
  { x: 0.48, y: 0.32 },
  { x: 0.62, y: 0.5 },
];

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function goalCenter(team) {
  const cx = team === 0 ? PITCH.x + PITCH.width : PITCH.x;
  return { x: cx, y: PITCH.y + PITCH.height / 2 };
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < 5; i += 1) {
      players.push({
        team, index: i, role: ROLES[i],
        x: 0, y: 0, vx: 0, vy: 0, facing: team === 0 ? 0 : Math.PI,
        stamina: 100, tackleCd: 0, kickCd: 0,
      });
    }
  }
  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: null, intended: null, lastTouch: 0, gkBeaten: false };
  const state = {
    players, ball,
    score: [0, 0],
    clock: 0,
    phase: 'kickoff',
    phaseTimer: 0,
    controlled: 2,
    momentum: { chain: 0, timer: 0, full: false },
    crowd: 0,
    goalFlash: 0,
    kickoffTeam: 0,
    lastScorer: -1,
    shots: [0, 0],
  };

  function spotOf(p, ballX) {
    const s = SPOTS[p.index];
    const dir = p.team === 0 ? 1 : -1;
    const shift = (ballX - (PITCH.x + PITCH.width / 2)) / PITCH.width * 0.22 * dir;
    const x = PITCH.x + (p.role === 'gk' ? 0.04 : s.x + shift) * PITCH.width * (p.team === 0 ? 1 : 1);
    const y = PITCH.y + s.y * PITCH.height;
    return { x: p.team === 0 ? x : PITCH.x + PITCH.width - (x - PITCH.x), y };
  }

  function placeTeams(kickoffTeam) {
    for (const p of players) {
      const s = spotOf(p, PITCH.x + PITCH.width / 2);
      p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0;
      p.facing = p.team === 0 ? 0 : Math.PI;
      p.tackleCd = 0; p.kickCd = 0;
    }
    const fw = players.find((p) => p.team === kickoffTeam && p.role === 'fw');
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = PITCH.y + PITCH.height / 2;
    ball.vx = 0; ball.vy = 0;
    ball.owner = fw;
    ball.intended = null;
    ball.lastTouch = kickoffTeam;
    state.controlled = kickoffTeam === 0 ? players.indexOf(fw) : state.controlled;
  }

  function reset(kickoffTeam) {
    state.score = [0, 0];
    state.clock = 0;
    state.phase = 'kickoff';
    state.phaseTimer = 1.0;
    state.momentum = { chain: 0, timer: 0, full: false };
    state.crowd = 0.3;
    state.goalFlash = 0;
    state.lastScorer = -1;
    state.shots = [0, 0];
    for (const p of players) p.stamina = 100;
    placeTeams(kickoffTeam);
  }

  function nearestOutfield(team, x, y) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team || p.role === 'gk') continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function giveBall(p) {
    ball.owner = p;
    ball.intended = null;
    ball.vx = 0; ball.vy = 0;
    ball.lastTouch = p.team;
    if (p.team === 0 && p.role !== 'gk') state.controlled = players.indexOf(p);
  }

  function passBall(from, dirX, dirY) {
    let best = null;
    let bestScore = -Infinity;
    for (const p of players) {
      if (p.team !== from.team || p === from) continue;
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const d = Math.hypot(dx, dy);
      if (d < 30 || d > 620) continue;
      const align = (dx * dirX + dy * dirY) / (d || 1);
      const forward = from.team === 0 ? dx : -dx;
      const score = align * 2 + forward / 400 - d / 900 + (p.role === 'fw' ? 0.25 : 0);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    if (!best) return false;
    const dx = best.x - from.x;
    const dy = best.y - from.y;
    const d = Math.hypot(dx, dy);
    const speed = Math.min(640, 380 + d * 1.1);
    ball.owner = null;
    ball.intended = best;
    ball.gkBeaten = false;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.lastTouch = from.team;
    from.kickCd = 0.25;
    return true;
  }

  function shootBall(from, aimX, aimY) {
    const target = goalCenter(1 - from.team);
    const tx = aimX !== undefined ? aimX : target.x;
    // An aimed shot picks a corner; a blind one sprays near a post, so the
    // keeper — who guards the middle — can be beaten.
    const ty = aimY !== undefined ? aimY : target.y + (random() < 0.5 ? -1 : 1) * (55 + random() * 60);
    const dx = tx - from.x;
    const dy = ty - from.y;
    const d = Math.hypot(dx, dy) || 1;
    const powered = state.momentum.full && from.team === 0;
    const speed = BALL.shootSpeed + (powered ? BALL.shootBoost : 0);
    ball.owner = null;
    ball.intended = null;
    ball.gkBeaten = false;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.lastTouch = from.team;
    state.shots[from.team] += 1;
    from.kickCd = 0.35;
    if (powered) {
      state.momentum.chain = 0;
      state.momentum.full = false;
      state.momentum.timer = 0;
    }
    return powered;
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.lastScorer = scoringTeam;
    state.crowd = 1;
    state.goalFlash = 2.5;
    state.momentum = { chain: 0, timer: 0, full: false };
    // The ball stays in the net while the crowd celebrates; the kickoff
    // reset happens only when the goal phase ends (see step()).
    state.kickoffTeam = 1 - scoringTeam;
    state.phase = 'goal';
    state.phaseTimer = 2.4;
  }

  function movePlayer(p, mx, my, dt, sprinting) {
    const len = Math.hypot(mx, my);
    if (len < 0.01) {
      p.vx *= 0.8; p.vy *= 0.8;
    } else {
      const want = sprinting && p.stamina > 1 ? PLAYER.sprintSpeed : PLAYER.speed;
      p.vx = (mx / len) * want;
      p.vy = (my / len) * want;
      p.facing = Math.atan2(my, mx);
      if (sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    }
    if (!sprinting || len < 0.01) p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = Math.max(PITCH.x - 10, Math.min(PITCH.x + PITCH.width + 10, p.x));
    p.y = Math.max(PITCH.y - 10, Math.min(PITCH.y + PITCH.height + 10, p.y));
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.kickCd > 0) p.kickCd -= dt;
  }

  function step(dt, input, actions) {
    let events = 0;
    if (state.phase === 'over') return events;
    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      state.goalFlash = Math.max(0, state.goalFlash - dt);
      if (state.phaseTimer <= 0) {
        placeTeams(state.kickoffTeam ?? 0);
        state.phase = 'play';
      }
      return events;
    }
    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) state.phase = 'play';
    }
    state.clock += dt;
    if (state.clock >= MATCH_SECONDS) {
      state.clock = MATCH_SECONDS;
      state.phase = 'over';
      return events | EVENT_OVER;
    }
    state.crowd = Math.max(0.15, state.crowd - dt * 0.12);
    if (state.goalFlash > 0) state.goalFlash -= dt;
    const m = state.momentum;
    if (m.chain > 0 && !m.full) {
      m.timer -= dt;
      if (m.timer <= 0) m.chain = 0;
    }

    const controlled = players[state.controlled];
    const ctx = { pass: passBall, shoot: shootBall, give: giveBall, random };
    // Human-controlled player. `actions` is the frame's one-shot snapshot
    // (the loop takes it once per frame); a caller that passes none lets the
    // world take it, as the screenshot autopilot does.
    if (input && controlled) {
      const mv = input.move();
      movePlayer(controlled, mv.x, mv.y, dt, input.sprint);
      const acts = actions !== undefined ? actions : input.takeActions();
      if (ball.owner === controlled) {
        if (acts & 1) {
          const dirX = mv.x !== 0 || mv.y !== 0 ? mv.x : Math.cos(controlled.facing);
          const dirY = mv.x !== 0 || mv.y !== 0 ? mv.y : Math.sin(controlled.facing);
          if (passBall(controlled, dirX, dirY)) events |= EVENT_PASS;
        } else if (acts & 2) {
          const aim = input.mouse;
          shootBall(controlled, aim.x, aim.y);
          events |= EVENT_SHOT;
        }
      } else if (acts & 16) {
        const alt = nearestOutfield(0, ball.x, ball.y);
        if (alt) state.controlled = players.indexOf(alt);
      }
    }

    // AI for everyone else.
    steerPlayers(state, players.indexOf(controlled), ctx, random, dt, movePlayer);

    // Ball follows its owner, or flies free.
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + Math.cos(o.facing) * BALL.dribbleOffset;
      ball.y = o.y + Math.sin(o.facing) * BALL.dribbleOffset;
      ball.vx = 0; ball.vy = 0;
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const fr = Math.max(0, 1 - BALL.friction * dt);
      ball.vx *= fr; ball.vy *= fr;
      // Top / bottom walls bounce.
      if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.7; }
      if (ball.y > PITCH.y + PITCH.height - BALL.radius) { ball.y = PITCH.y + PITCH.height - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.7; }
      // Goal mouths: left goal is team 1's target, right goal team 0's.
      const cy = PITCH.y + PITCH.height / 2;
      const inMouth = Math.abs(ball.y - cy) < GOAL.mouth / 2;
      if (ball.x < PITCH.x - BALL.radius) {
        if (inMouth) { onGoal(1); return events | EVENT_GOAL; }
        ball.x = PITCH.x - BALL.radius; ball.vx = Math.abs(ball.vx) * 0.7;
      }
      if (ball.x > PITCH.x + PITCH.width + BALL.radius) {
        if (inMouth) { onGoal(0); return events | EVENT_GOAL; }
        ball.x = PITCH.x + PITCH.width + BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.7;
      }
    }

    // Pickups, interceptions and tackles on a free ball. The intended
    // receiver reads the pass and meets it; an opponent must get properly
    // to the ball to cut it out, so passing chains can actually build.
    if (!ball.owner) {
      const speed = Math.hypot(ball.vx, ball.vy);
      for (const p of players) {
        if (p.kickCd > 0) continue;
        const d = dist(p.x, p.y, ball.x, ball.y);
        const reach = ball.intended === p ? 40 : PLAYER.radius + BALL.radius + 4;
        if (d < reach) {
          const isIntended = ball.intended === p;
          const isGkSave = p.role === 'gk' && speed > 380 && p.team !== ball.lastTouch;
          if (isIntended || d < 16 || (p.team !== ball.lastTouch && random() < 0.12)) {
            if (isGkSave) {
              // The keeper beats most shots — but a well-placed one can slip
              // past him, and then he is beaten for that shot.
              if (!ball.gkBeaten && random() < 0.65) {
                ball.vx = (p.team === 0 ? 1 : -1) * 260 + (random() - 0.5) * 200;
                ball.vy = (random() - 0.5) * 420;
                ball.intended = null;
                p.kickCd = 0.4;
                events |= EVENT_SAVE;
                continue;
              }
              ball.gkBeaten = true;
              continue;
            }
            const prevTouch = ball.lastTouch;
            // giveBall clears ball.intended, so capture it first. The chain
            // is the home side's tempo: only Ember's completed passes build
            // it, and a Teal pass completed breaks it.
            const wasIntended = ball.intended === p;
            giveBall(p);
            if (wasIntended && prevTouch === p.team && p.team === 0) {
              m.chain += 1;
              m.timer = MOMENTUM.chainWindow;
              if (m.chain >= MOMENTUM.passesToFull && !m.full) {
                m.full = true;
                events |= EVENT_FULL;
              }
              events |= EVENT_PASS;
            } else if (wasIntended && prevTouch === p.team) {
              // A Teal pass completed: Ember's tempo is broken.
              m.chain = 0; m.full = false; m.timer = 0;
            } else if (prevTouch !== p.team) {
              m.chain = 0; m.full = false; m.timer = 0;
            }
            break;
          }
        }
      }
    } else {
      // Tackles on the carrier: a nearby opponent lunges for the ball. The
      // lunge can miss — a failed tackle costs the tackler his position
      // (the cooldown), so dribbling into space beats standing and waiting.
      const carrier = ball.owner;
      for (const p of players) {
        if (p.team === carrier.team || p.tackleCd > 0) continue;
        if (dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRadius) {
          p.tackleCd = PLAYER.tackleCooldown;
          if (random() < 0.55) {
            giveBall(p);
            m.chain = 0; m.full = false; m.timer = 0;
            events |= EVENT_TACKLE;
          }
          break;
        }
      }
    }

    // Auto-switch control to the receiver / nearest defender.
    if (ball.owner && ball.owner.team === 0 && ball.owner.role !== 'gk') {
      state.controlled = players.indexOf(ball.owner);
    } else if (!ball.owner || ball.owner.team === 1) {
      const near = nearestOutfield(0, ball.x, ball.y);
      if (near && players.indexOf(near) !== state.controlled) state.controlled = players.indexOf(near);
    }
    return events;
  }

  reset(0);
  return { state, reset, step, pass: passBall, shoot: shootBall, give: giveBall, spotOf };
}
