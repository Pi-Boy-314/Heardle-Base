// Rules of Timeline: a line of songs in the order they came out. Pure functions; data is passed in.
import { baseTitle, shuffled } from './rapid.js';

export const LIVES = 3;
// How many days a new song keeps from every song in the line, by score: years at first, then closer.
const APART = [540, 450, 365, 300, 240, 180, 150, 120, 90, 60, 45, 30, 14, 1];

/** Songs with a release date, shuffled, one version per base title. */
export function deck(songs, released, random = Math.random) {
    const seen = new Set();
    return shuffled(songs, random).filter((song) => {
        const base = baseTitle(song.title);
        if (!released[song.id] || seen.has(base)) return false;
        seen.add(base);
        return true;
    }).map((song) => ({ ...song, date: released[song.id] }));
}

const dayOf = new Map(); // each date is read once
const day = (date) => { let d = dayOf.get(date); if (d === undefined) dayOf.set(date, d = Date.parse(date) / 864e5); return d; };
const days = (a, b) => Math.abs(day(a) - day(b));

/** The next song to offer. Early on it is far from all in the line; the distance shrinks as the score climbs. */
export function pick(pool, line, score, random = Math.random, weight) {
    let gap = APART[score] ?? 0;
    const distance = pool.map((song) => Math.min(...line.map((other) => days(song.date, other.date))));
    let choices = [];
    for (; gap >= 1 && !choices.length; gap = Math.floor(gap / 2)) choices = pool.filter((_, i) => distance[i] >= gap);
    if (!choices.length) {
        // Early on, a song sharing its day with the fewest in the line; later, anything.
        const same = (song) => line.filter((other) => other.date === song.date).length;
        const least = score < APART.length ? Math.min(...pool.map(same)) : Infinity;
        choices = least === Infinity ? pool : pool.filter((song) => same(song) === least);
    }
    if (!weight) return choices[Math.floor(random() * choices.length)] ?? null;
    let at = random() * choices.reduce((sum, song) => sum + weight(song), 0);
    return choices.find((song) => (at -= weight(song)) < 0) ?? choices.at(-1) ?? null;
}

/** Gap i is before line[i] (line.length: after the last). The same day is right on either side. */
export const fits = (line, date, i) => (i === 0 || line[i - 1].date <= date) && (i === line.length || date <= line[i].date);

/** The right gap closest to the chosen one. */
export function rightGap(line, date, chosen) {
    let best = -1;
    for (let i = 0; i <= line.length; i++)
        if (fits(line, date, i) && (best < 0 || Math.abs(i - chosen) < Math.abs(best - chosen))) best = i;
    return best;
}

const insert = (line, song) => line.toSpliced(rightGap(line, song.date, 0), 0, song);

/**
 * The whole run is chosen at the start, so what comes does not hang on the answers. A song in `out` keeps
 * its turn in the choosing but is never shown, so the others stay as they are.
 * `next` is the song to place; `after` is already known so it can load early.
 */
export function newRun(songs, released, random = Math.random, weight, out = new Set()) {
    const [first, ...pool] = deck(songs, released, random);
    const order = [first];
    for (let line = [first]; pool.length;) {
        const song = pick(pool, line, line.length - 1, random, weight);
        order.push(song);
        pool.splice(pool.indexOf(song), 1);
        line = insert(line, song);
    }
    const [start, next = null, after = null, ...rest] = order.filter((song) => !out.has(song.id));
    return { line: [start], next, after, rest, score: 0, lives: LIVES, log: [] };
}

/** Put `next` in gap i. A wrong one goes to its true place, marked as a miss. */
export function place(state, i) {
    const { next, line } = state;
    const right = fits(line, next.date, i), at = right ? i : rightGap(line, next.date, i);
    const placed = {
        ...state,
        line: line.toSpliced(at, 0, right ? next : { ...next, miss: true }),
        score: state.score + (right ? 1 : 0),
        lives: state.lives - (right ? 0 : 1),
        log: [...state.log, right],
        next: state.after,
        after: state.rest[0] ?? null,
        rest: state.rest.slice(1),
    };
    return { state: placed, right, at };
}

export const isOver = (state) => state.lives <= 0 || !state.next;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2021-03-05' -> 'Mar 2021' */
export const monthYear = (date) => `${MONTHS[date.slice(5, 7) - 1]} ${date.slice(0, 4)}`;
