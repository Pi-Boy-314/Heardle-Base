// Pairs: the rules. Twelve tiles hide six songs, two different snippets of each; find the pairs by ear.
import { baseTitle, shuffled } from './rapid.js';

export const PAIRS = 6;

/** Twelve tiles { song, part }: six songs (no two versions of one, different albums where possible). */
export function deal(songs, random = Math.random, lean = (list) => list) {
    const titles = new Set(), albums = new Set(), picked = [], list = lean(shuffled(songs, random));
    for (const strict of [true, false]) {
        for (const song of list) {
            const base = baseTitle(song.title), album = song.album === 'Single' ? null : song.album;
            if (picked.length === PAIRS || titles.has(base) || (strict && albums.has(album))) continue;
            titles.add(base);
            if (album) albums.add(album);
            picked.push(song);
        }
    }
    return shuffled(picked.flatMap((song) => shuffled([1, 2, 3], random).slice(0, 2).map((part) => ({ song, part }))), random);
}

/** open: the unpaired tiles that are open. done: paired tiles, two by two, in the order found. */
export const begin = (cards) => ({ cards, open: [], done: [], turns: 0 });

/** Tap tile `i`. Returns [state, what happened]: 'replay', 'first', 'match' or 'miss'. */
export function tap(state, i) {
    if (state.done.includes(i)) return [state, 'replay'];
    const open = state.open.length === 2 ? [] : state.open;
    if (open.includes(i)) return [state, 'replay'];
    if (!open.length) return [{ ...state, open: [i] }, 'first'];
    const [a] = open, turns = state.turns + 1;
    return state.cards[a].song.id === state.cards[i].song.id
        ? [{ ...state, open: [], done: [...state.done, a, i], turns }, 'match']
        : [{ ...state, open: [a, i], turns }, 'miss'];
}

/** Two tiles that didn't match close again. */
export const close = (state) => (state.open.length === 2 ? { ...state, open: [] } : state);

export const verdict = (turns) => (turns <= 8 ? 'Perfect memory' : turns <= 12 ? 'Sharp ears' : 'All six pairs');

export const shareText = (name, turns, url) => `${name} Heardle: Pairs 🪟 ${turns} turns\n${url}`;
