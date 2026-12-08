// Gol Kilat — the tournament. Four fictional clubs, two semi-finals and a
// final, drawn on one bracket screen. The player's club plays its semi-final
// live; the other semi-final is simulated with the seeded RNG and shown on
// the bracket, so the final opponent is decided before the final kicks off.
import { TOURNAMENT_TEAMS } from './config.js';

export function createTournament(rng, playerTeamId) {
  const others = TOURNAMENT_TEAMS.filter((id) => id !== playerTeamId);
  // The player's semi is first; the other two clubs play the second semi.
  return {
    playerTeamId,
    stage: 'semi', // 'semi' | 'final' | 'champion' | 'out'
    semi1: { home: playerTeamId, away: others[2], score: null },
    semi2: { home: others[0], away: others[1], score: null },
    final: { home: null, away: null, score: null },
    champion: null,
    rng,
  };
}

// Simulate one match between two clubs: goals from a seeded Poisson-ish draw.
// A simulated semi can end level; the tie is broken by a seeded coin toss,
// shown as a penalty score in parentheses on the bracket.
export function simulateMatch(rng, homeId, awayId) {
  const homeGoals = Math.min(4, Math.floor(rng.next() * 2.4 + rng.next() * 1.6));
  const awayGoals = Math.min(4, Math.floor(rng.next() * 2.4 + rng.next() * 1.6));
  let winner = homeGoals > awayGoals ? homeId : awayGoals > homeGoals ? awayId : null;
  let pens = null;
  if (!winner) {
    winner = rng.next() < 0.5 ? homeId : awayId;
    pens = winner === homeId ? '4-3' : '3-4';
  }
  return { home: homeGoals, away: awayGoals, winner, pens };
}

// Play the other semi-final now, so the bracket is complete before the final.
export function playOtherSemi(tournament) {
  if (tournament.semi2.score) return;
  tournament.semi2.score = simulateMatch(tournament.rng, tournament.semi2.home, tournament.semi2.away);
}

// Record the player's semi-final and set up the final against its winner.
export function recordSemi(tournament, playerWon, score) {
  tournament.semi1.score = {
    home: score[0],
    away: score[1],
    winner: playerWon ? tournament.semi1.home : tournament.semi1.away,
    pens: null,
  };
  playOtherSemi(tournament);
  if (!playerWon) {
    tournament.stage = 'out';
    return null;
  }
  tournament.final.home = tournament.semi1.home;
  tournament.final.away = tournament.semi2.score.winner;
  tournament.stage = 'final';
  return tournament.final.away;
}

// Record the final. Returns the champion's club id.
export function recordFinal(tournament, playerWon, score) {
  tournament.final.score = {
    home: score[0],
    away: score[1],
    winner: playerWon ? tournament.final.home : tournament.final.away,
    pens: null,
  };
  tournament.champion = tournament.final.score.winner;
  tournament.stage = tournament.champion === tournament.playerTeamId ? 'champion' : 'out';
  return tournament.champion;
}

// The bracket lines the renderer draws: each tie with its teams and score.
export function bracketLines(tournament) {
  const lines = [];
  lines.push({ label: 'SEMI-FINAL 1', tie: tournament.semi1 });
  lines.push({ label: 'SEMI-FINAL 2', tie: tournament.semi2 });
  if (tournament.final.home) lines.push({ label: 'FINAL', tie: tournament.final });
  return lines;
}
