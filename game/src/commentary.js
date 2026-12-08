// The live radio commentator: a ticker under the pitch that reacts to real
// events — goals, saves, pass chains, a full momentum meter — in the voice of
// a small-town radio broadcast. Lines are picked from the seeded random, so a
// fixed seed replays the same commentary.

import { pick } from './random.js';

const GOAL_LINES = [
  'GOAL! {team} rip it into the net and the whole stand is on its feet!',
  'It is in! {team} score — a finish struck like it owed them money!',
  'GOAL for {team}! The keeper had no chance, the crowd has lost its voice!',
  '{team} find the net! That one will be talked about on the bus home!',
];
const SAVE_LINES = [
  'What a save! The keeper throws a glove at it and turns it away!',
  'Saved! The goalkeeper reads it like a headline and palms it wide!',
  'The keeper gets down low and the shot dies on his gloves!',
];
const SHOT_LINES = [
  'A shot! It rises towards the top corner...',
  'They pull the trigger from distance — the crowd gasps!',
  'A strike! The ball is still climbing as it leaves the boot!',
];
const CHAIN_LINES = [
  'Three passes, one touch each — this is tiki-taka, pure and simple.',
  'Four in a row, the ball barely touches the grass. Beautiful.',
  'The passing triangle is humming now. You can feel the tempo rising.',
];
const FULL_LINES = [
  'TEMPO MAX! Five passes without a touch — the next shot carries fire!',
  'Momentum is FULL! The crowd can smell a goal coming!',
  'Five clean passes! The shooter is glowing — this next one will sting!',
];
const START_LINES = [
  'Welcome to Tiki Tempo! Ember FC against Teal Tide, two minutes on the clock.',
  'And we are underway! Keep the ball, keep the tempo, find the net.',
];
const END_LINES = [
  'Full time! The whistle goes and the players shake hands.',
  'That is the match! A two-minute classic, settled at the whistle.',
];

export function createCommentary(random) {
  let line = pick(random, START_LINES);
  let age = 0;
  let flash = 0;

  function say(text, isFlash) {
    line = text;
    age = 0;
    if (isFlash) flash = 2.2;
  }

  return {
    get line() { return line; },
    get flash() { return flash; },
    tick(dt) {
      age += dt;
      if (flash > 0) flash = Math.max(0, flash - dt);
      if (age > 7) {
        line = 'Tiki Tempo radio — keep the ball moving, the tempo does the rest.';
        age = 0;
      }
    },
    goal(teamName) { say(pick(random, GOAL_LINES).replace('{team}', teamName), true); },
    save() { say(pick(random, SAVE_LINES), true); },
    shot() { say(pick(random, SHOT_LINES), false); },
    chain(n) { if (n === 2 || n === 3 || n === 4) say(pick(random, CHAIN_LINES), false); },
    full() { say(pick(random, FULL_LINES), true); },
    kickoff() { say(pick(random, START_LINES), false); },
    fullTime() { say(pick(random, END_LINES), true); },
    set(text, isFlash) { say(text, isFlash); },
  };
}
