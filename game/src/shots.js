// The screenshot scenes behind ?shot=start|play|end|goal. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (chase the ball, pass out of pressure, shoot in
// range), so the frame is what a short game really looks like and the same
// seed always gives the same frame.

import { PITCH, STEP } from './config.js';
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const END_SECONDS = 125;
const GOAL_LIMIT_SECONDS = 115;

function makePilot(world) {
  const state = world.state;
  let lastOwner = null;
  let holdSteps = 0;
  return {
    move() {
      const me = state.players[state.controlled];
      if (!me) return { x: 0, y: 0 };
      const target = state.ball.owner === me
        ? { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 }
        : { x: state.ball.x, y: state.ball.y };
      const dx = target.x - me.x;
      const dy = target.y - me.y;
      const d = Math.hypot(dx, dy) || 1;
      return { x: dx / d, y: dy / d };
    },
    get sprint() {
      const me = state.players[state.controlled];
      if (!me) return false;
      // Sprint only on a long chase, so the stamina bar stays readable.
      return state.ball.owner !== me && Math.hypot(state.ball.x - me.x, state.ball.y - me.y) > 200;
    },
    get mouse() {
      const goalY = PITCH.y + PITCH.height / 2;
      // Aim at the far post from the ball's side: a placed shot, not a
      // straight one at the keeper.
      const side = state.ball.y < goalY ? -62 : 62;
      return { x: PITCH.x + PITCH.width, y: goalY + side };
    },
    takeActions() {
      const me = state.players[state.controlled];
      if (!me || state.ball.owner !== me) { lastOwner = state.ball.owner; holdSteps = 0; return 0; }
      if (lastOwner !== me) { lastOwner = me; holdSteps = 0; }
      holdSteps += 1;
      const goalX = PITCH.x + PITCH.width;
      const goalY = PITCH.y + PITCH.height / 2;
      const dGoal = Math.hypot(goalX - me.x, goalY - me.y);
      if (dGoal < 280) return 2;
      // Tiki-taka: pass out of pressure, or after three seconds of holding.
      let nearestFoe = Infinity;
      for (const q of state.players) {
        if (q.team === 1) nearestFoe = Math.min(nearestFoe, Math.hypot(q.x - me.x, q.y - me.y));
      }
      if (nearestFoe < 100 || holdSteps > 180) return 1;
      return 0;
    },
  };
}

function simulate(world, seconds) {
  const pilot = makePilot(world);
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events = world.step(STEP, pilot);
    // Goals pause the match for a celebration, then play resumes — only the
    // final whistle ends a simulation.
    if (events & EVENT_OVER) break;
  }
  return events;
}

export function stageShot(name, world) {
  world.reset(0);
  if (name !== 'play' && name !== 'end' && name !== 'goal') {
    // Kickoff: both teams in formation, the ball at the centre spot, 00:00.
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'play') {
    // Step until the momentum chain first reaches two (or a goal, or the
    // whistle): the frame is captured at the moment the meter comes alive,
    // instead of hoping it is still alive at a fixed minute mark.
    const pilot = makePilot(world);
    const steps = Math.floor(80 / STEP);
    for (let i = 0; i < steps; i += 1) {
      const events = world.step(STEP, pilot);
      if (world.state.momentum.chain >= 2 && world.state.clock > 8) break;
      if (events & (EVENT_GOAL | EVENT_OVER)) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score[0] + world.state.score[1] };
  }
  if (name === 'goal') {
    // A goal usually comes quickly, but a dry spell can last the whole
    // match — retry the match (the seeded random has moved on, so each
    // attempt plays out differently) until the net ripples.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) world.reset(0);
      const pilot = makePilot(world);
      const steps = Math.floor(GOAL_LIMIT_SECONDS / STEP);
      let scored = false;
      for (let i = 0; i < steps; i += 1) {
        const events = world.step(STEP, pilot);
        if (events & EVENT_GOAL) { scored = true; break; }
        if (events & EVENT_OVER) break;
      }
      if (scored || world.state.phase === 'over') break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score[0] + world.state.score[1] };
  }
  // End: a full match, played out to the whistle.
  simulate(world, END_SECONDS);
  const over = world.state.phase === 'over';
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score[0] + world.state.score[1] };
}
