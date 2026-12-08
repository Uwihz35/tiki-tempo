// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|end|goal (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULL, EVENT_GOAL, EVENT_OVER, EVENT_PASS, EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createCommentary } from './commentary.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const commentary = createCommentary(random);
const audio = createAudio();
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // The staged scene never ran through the live event loop, so set the
  // commentator to match what the frame actually shows.
  if (world.state.phase === 'over') commentary.fullTime();
  else if (world.state.goalFlash > 0) commentary.goal(world.state.lastScorer === 0 ? 'Ember FC' : 'Teal Tide');
  else if (world.state.momentum.chain >= 2) commentary.chain(world.state.momentum.chain);
  else if (world.state.score[0] + world.state.score[1] > 0) commentary.set(`Ember ${world.state.score[0]} — ${world.state.score[1]} Teal. The crowd is right behind this one.`, false);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, commentary, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toLogical(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset(0);
    commentary.kickoff();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Ember FC against Teal Tide.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    commentary.fullTime();
    audio.whistle(true);
    const mine = world.state.score[0] - world.state.score[1];
    if (mine > best) {
      best = mine;
      saveBest(best);
    }
    announce(`Full time. Ember ${world.state.score[0]}, Teal ${world.state.score[1]}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      const scorer = world.state.lastScorer;
      commentary.goal(scorer === 0 ? 'Ember FC' : 'Teal Tide');
      audio.goal();
    }
    if (events & EVENT_SAVE) { commentary.save(); }
    if (events & EVENT_SHOT) { commentary.shot(); audio.kick(); }
    if (events & EVENT_PASS) { audio.pass(); }
    if (events & EVENT_TACKLE) { audio.tackle(); }
    if (events & EVENT_FULL) {
      commentary.full();
      audio.full();
    }
    if (events & EVENT_OVER) endGame();
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    const events = world.step(STEP, input, actions);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // One-shot presses are taken exactly once per frame and shared between
    // the screen handling above and the world's pass/shoot handling.
    const actions = input.takeActions();
    const before = screen;
    handleActions(actions);
    if (screen === SCREEN_PLAY) {
      // A press that just started the game must not also shoot the kickoff.
      let pending = screen !== before ? 0 : actions;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(pending);
        pending = 0;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    commentary.tick(STEP);
    renderer.draw(world.state, screen, best, commentary, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tiki Tempo. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
