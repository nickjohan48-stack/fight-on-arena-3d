import { ROUND_TIME, ROUNDS_TO_WIN, MAX_ROUNDS } from './config.js';

// Tracks rounds, wins and the round clock. Winners are 'player', 'enemy' or null (draw).
export class Match {
  constructor({ roundsToWin = ROUNDS_TO_WIN, maxRounds = MAX_ROUNDS, roundTime = ROUND_TIME } = {}) {
    this.roundsToWin = roundsToWin;
    this.maxRounds = maxRounds;
    this.roundTime = roundTime;
    this.reset();
  }

  reset() {
    this.round = 0;
    this.timeLeft = this.roundTime;
    this.wins = { player: 0, enemy: 0 };
    this.history = [];
  }

  startRound() {
    this.round += 1;
    this.timeLeft = this.roundTime;
  }

  // Returns true when the clock reaches zero.
  tick(dt) {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    return this.timeLeft <= 0;
  }

  endRound(winner) {
    if (winner === 'player' || winner === 'enemy') this.wins[winner] += 1;
    this.history.push(winner ?? null);
  }

  get over() {
    return (
      this.wins.player >= this.roundsToWin ||
      this.wins.enemy >= this.roundsToWin ||
      this.history.length >= this.maxRounds
    );
  }

  get winner() {
    if (this.wins.player > this.wins.enemy) return 'player';
    if (this.wins.enemy > this.wins.player) return 'enemy';
    return null;
  }
}

// When time runs out, the fighter with more health wins the round.
export function decideTimeUp(player, enemy) {
  if (player.hp > enemy.hp) return 'player';
  if (enemy.hp > player.hp) return 'enemy';
  return null;
}
