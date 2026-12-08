// Team intelligence: where every player who is not human-controlled runs, and
// what the computer-controlled ball carrier does with the ball. Teammates hold
// a shifting formation, press when defending, chase a loose ball, and the
// keeper guards his line. The away carrier dribbles, passes out of pressure
// and shoots when the goal is in range.

import { GOAL, PITCH, PLAYER } from './config.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function moveToward(p, tx, ty, speed, dt, movePlayer, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { movePlayer(p, 0, 0, dt, false); return; }
  movePlayer(p, dx / d, dy / d, dt, sprint && d > 90);
}

export function steerPlayers(state, controlledIndex, ctx, random, dt, movePlayer) {
  const ball = state.ball;
  const players = state.players;

  for (let i = 0; i < players.length; i += 1) {
    const p = players[i];
    if (i === controlledIndex) continue;
    const hasBall = ball.owner === p;
    const myTeamHasIt = ball.owner && ball.owner.team === p.team;
    const gkSpotX = p.team === 0 ? PITCH.x + 26 : PITCH.x + PITCH.width - 26;
    const goalY = PITCH.y + PITCH.height / 2;

    if (p.role === 'gk') {
      // The keeper guards his line: he shadows the ball only once it is
      // close and coming at him, so a placed shot can still beat him.
      const coming = ball.owner === null && Math.abs(ball.vx) > 200
        && ((p.team === 0 && ball.vx < 0) || (p.team === 1 && ball.vx > 0));
      const near = ball.owner === null && dist(p.x, p.y, ball.x, ball.y) < 120;
      const tx = clamp(ball.x, gkSpotX - 6, gkSpotX + 6);
      const ty = clamp(ball.y, goalY - 70, goalY + 70);
      const holdY = clamp(goalY + (ball.y - goalY) * 0.25, goalY - 50, goalY + 50);
      moveToward(p, near ? ball.x : tx, near ? ball.y : (coming ? ty : holdY), PLAYER.speed, dt, movePlayer, false);
      continue;
    }

    if (hasBall) {
      if (p.team === 1) {
        // Away carrier: dribble at the goal, pass when pressed, shoot in range.
        const goal = { x: PITCH.x, y: goalY };
        const dGoal = dist(p.x, p.y, goal.x, goal.y);
        let pressed = false;
        for (const q of players) {
          if (q.team === 0 && dist(q.x, q.y, p.x, p.y) < 70) pressed = true;
        }
        if (dGoal < 280 && random() < 0.02) {
          ctx.shoot(p);
        } else if (pressed && random() < 0.08) {
          const dirX = goal.x - p.x;
          const dirY = goal.y - p.y;
          const d = Math.hypot(dirX, dirY) || 1;
          ctx.pass(p, dirX / d, dirY / d);
        } else {
          moveToward(p, goal.x, goal.y + (random() - 0.5) * 40, PLAYER.speed, dt, movePlayer, dGoal < 380);
        }
      } else {
        // A home carrier left to the AI (title backdrop): drift forward.
        moveToward(p, PITCH.x + PITCH.width, goalY, PLAYER.speed, dt, movePlayer, false);
      }
      continue;
    }

    if (!ball.owner) {
      // The intended receiver always runs to meet the pass, before anyone
      // else's chase is considered. Loose ball: the nearest outfield player
      // of each team chases it.
      if (ball.intended === p) {
        moveToward(p, ball.x, ball.y, PLAYER.speed, dt, movePlayer, true);
        continue;
      }
      let nearest = true;
      for (const q of players) {
        if (q.team === p.team && q.role !== 'gk' && q !== p && dist(q.x, q.y, ball.x, ball.y) < dist(p.x, p.y, ball.x, ball.y)) nearest = false;
      }
      if (nearest) {
        moveToward(p, ball.x, ball.y, PLAYER.speed, dt, movePlayer, dist(p.x, p.y, ball.x, ball.y) > 140);
        continue;
      }
    }

    if (myTeamHasIt) {
      // Support: spread out ahead of the carrier, the intended receiver runs
      // to meet the pass.
      if (ball.intended === p) {
        moveToward(p, ball.x, ball.y, PLAYER.speed, dt, movePlayer, true);
        continue;
      }
      const spot = supportSpot(state, p);
      moveToward(p, spot.x, spot.y, PLAYER.speed, dt, movePlayer, false);
      continue;
    }

    // Defending: the nearest presses the carrier, the next contains at arm's
    // length on the goal side, the rest hold distinct zones up the pitch.
    let rank = 0;
    for (const q of players) {
      if (q.team === p.team && q.role !== 'gk' && q !== p && dist(q.x, q.y, ball.x, ball.y) < dist(p.x, p.y, ball.x, ball.y)) rank += 1;
    }
    if (rank === 0 && ball.owner) {
      moveToward(p, ball.owner.x, ball.owner.y, PLAYER.speed, dt, movePlayer, true);
    } else if (rank === 1 && ball.owner) {
      const ownGoalX = p.team === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const mx = ball.owner.x + (ownGoalX - ball.owner.x) * 0.25;
      const my = ball.owner.y + (p.index % 2 === 0 ? -70 : 70);
      moveToward(p, mx, my, PLAYER.speed, dt, movePlayer, false);
    } else {
      const zone = zoneSpot(state, p);
      moveToward(p, zone.x, zone.y, PLAYER.speed, dt, movePlayer, false);
    }
  }
}

function zoneSpot(state, p) {
  const ball = state.ball;
  const dir = p.team === 0 ? 1 : -1;
  // Distinct lanes per shirt number, on the goal side of the ball.
  const lane = (p.index - 2) * 120;
  const x = clamp(ball.x - dir * (140 + p.index * 45), PITCH.x + 50, PITCH.x + PITCH.width - 50);
  const y = clamp(PITCH.y + PITCH.height / 2 + lane, PITCH.y + 50, PITCH.y + PITCH.height - 50);
  return { x, y };
}

function supportSpot(state, p) {
  const ball = state.ball;
  const dir = p.team === 0 ? 1 : -1;
  // Distinct pockets per shirt number, ahead of the carrier: no two
  // teammates ever run to the same spot.
  const pockets = [
    { dx: 150, dy: -150 },
    { dx: 210, dy: -40 },
    { dx: 150, dy: 150 },
    { dx: 240, dy: 80 },
    { dx: 90, dy: 0 },
  ];
  const pk = pockets[p.index] || pockets[0];
  const x = clamp(ball.x + dir * pk.dx, PITCH.x + 40, PITCH.x + PITCH.width - 40);
  const y = clamp(ball.y + pk.dy, PITCH.y + 50, PITCH.y + PITCH.height - 50);
  return { x, y };
}
