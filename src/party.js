// Party mode: 2 to 6 players, one phone, one question a turn. No Vue and no "@/", so tests can run it.
import { baseTitle, shuffled } from './rapid.js';

export const PLAYERS = { min: 2, max: 6 };
export const ROUNDS = [3, 5, 8];
export const NAME_MAX = 12;
export const SECONDS = 15;
export const STEAL = 40;
const MOST = 100, LEAST = 40;

export const playerName = (raw, i) => (typeof raw === 'string' ? raw.trim().slice(0, NAME_MAX).trim() : '') || `Player ${i + 1}`;

/** The start card from the names saved last time: a name for every seat, and how many sat down. */
export function setup(saved) {
    const list = Array.isArray(saved) ? saved : [];
    return {
        names: Array.from({ length: PLAYERS.max }, (_, i) => playerName(list[i], i)),
        count: Math.min(PLAYERS.max, Math.max(PLAYERS.min, list.length)),
    };
}

/** `points` as they stand, `before` as they stood when this round began. A turn is one player's question. */
export function newGame(names, rounds) {
    const points = names.map(() => 0);
    return { names: names.map(playerName), rounds, turn: 0, points, before: points };
}
export const turns = (game) => game.rounds * game.names.length;
export const player = (game) => game.turn % game.names.length;
/** The round now being played, from 1. */
export const round = (game) => Math.floor(game.turn / game.names.length) + 1;
/** The last round counts double. */
export const double = (game) => (round(game) === game.rounds ? 2 : 1);

/** 100 for an answer at once, down to 40 as the time runs out. Twice that in the last round. */
export const answerPoints = (ms, twice = 1) => Math.round(MOST - (MOST - LEAST) * Math.min(1, Math.max(0, ms / (SECONDS * 1000)))) * twice;
export const stealPoints = (game) => STEAL * double(game);

export const give = (game, who, gain) => ({ ...game, points: game.points.map((p, i) => (i === who ? p + gain : p)) });

/** On to the next turn. `then`: 'pass' the phone, show the 'standings' between rounds, or the 'podium'. */
export function advance(game) {
    const turn = game.turn + 1;
    if (turn >= turns(game)) return { game, then: 'podium' };
    const between = turn % game.names.length === 0;
    return { game: { ...game, turn, before: between ? game.points : game.before }, then: between ? 'standings' : 'pass' };
}

/** Most points first; level players keep their seats' order and share a place. */
export function standings(points) {
    const sorted = points.map((n, i) => ({ i, points: n })).sort((a, b) => b.points - a.points || a.i - b.i);
    return sorted.map((row) => ({ ...row, place: 1 + sorted.filter((other) => other.points > row.points).length }));
}

/**
 * The order songs are asked in: every title once before any second version of it, and those in `heard`
 * (from the last game) at the back. `lean` favors newer ones.
 */
export function partyDeck(songs, { heard = new Set(), lean = (list) => list, random = Math.random } = {}) {
    const order = lean(shuffled(songs, random));
    const titles = new Set(), first = [], again = [];
    for (const song of [...order.filter((s) => !heard.has(s.id)), ...order.filter((s) => heard.has(s.id))]) {
        const title = baseTitle(song.title);
        (titles.has(title) ? again : first).push(song);
        titles.add(title);
    }
    return [...first, ...again];
}
