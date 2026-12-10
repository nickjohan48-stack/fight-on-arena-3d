import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, decideTimeUp } from '../src/game/match.js';

test('first to two round wins takes the match', () => {
  const m = new Match();
  m.startRound(); m.endRound('player');
  assert.equal(m.over, false);
  m.startRound(); m.endRound('player');
  assert.equal(m.over, true);
  assert.equal(m.winner, 'player');
});

test('draw rounds give nobody a win and the match ends after the round limit', () => {
  const m = new Match({ maxRounds: 3 });
  for (let i = 0; i < 3; i += 1) { m.startRound(); m.endRound(null); }
  assert.equal(m.over, true);
  assert.equal(m.winner, null);
});

test('the round clock counts down and reports zero', () => {
  const m = new Match({ roundTime: 1 });
  m.startRound();
  assert.equal(m.tick(0.4), false);
  assert.equal(m.tick(0.7), true);
  assert.equal(m.timeLeft, 0);
});

test('time up goes to the fighter with more health', () => {
  assert.equal(decideTimeUp({ hp: 40 }, { hp: 30 }), 'player');
  assert.equal(decideTimeUp({ hp: 10 }, { hp: 30 }), 'enemy');
  assert.equal(decideTimeUp({ hp: 30 }, { hp: 30 }), null);
});
