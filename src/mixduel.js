// Mashup Duel: two mashups, pick the better one, the winner stays. The rules, free of the screen.
import { deal } from './mashup.js';
import { shuffled } from './rapid.js';

export const MATCHES = 10;
/** A list of your own top mashups takes this many duels. */
export const FEW = 10;
const KEPT = 1000, START = 1000, K = 32;

/** One mashup for each side and a new challenger for every duel after the first. As few songs come twice as can be. */
export function draw(mashups, songs, random = Math.random) {
    const apart = deal(mashups, songs, random);
    const rest = shuffled(mashups.filter((m) => !apart.includes(m)), random);
    return [...apart, ...rest].slice(0, MATCHES + 1).map((m) => m.file);
}

export const begin = (files) => ({ files, sides: [files[0], files[1]], n: 0 });

/** The winner keeps its side and the next one takes the other. After the last duel there is a champion. */
export function pick(duel, won) {
    const n = duel.n + 1;
    if (n === MATCHES || n + 1 >= duel.files.length) return { ...duel, n, champion: won };
    return { ...duel, n, sides: duel.sides.map((file) => file === won ? file : duel.files[n + 1]) };
}

// Choices are kept as plain pairs, [{ a, b, won, at }], so they can be sent to a database as they are.
export const record = (list, [a, b], won, at) => [...list, { a, b, won, at }].slice(-KEPT);
export const valid = (list) => Array.isArray(list)
    ? list.filter((r) => r && typeof r.a === 'string' && typeof r.b === 'string' && r.a !== r.b && (r.won === r.a || r.won === r.b)) : [];

/** A simple rating, like Elo: beating a strong one counts for more. */
export function ratings(list) {
    const out = new Map();
    const get = (file) => out.get(file) ?? out.set(file, { rating: START, won: 0, duels: 0 }).get(file);
    for (const { a, b, won } of valid(list)) {
        const winner = get(won), loser = get(won === a ? b : a);
        const gain = K * (1 - 1 / (1 + 10 ** ((loser.rating - winner.rating) / 400)));
        winner.rating += gain;
        loser.rating -= gain;
        winner.won++;
        winner.duels++;
        loser.duels++;
    }
    return out;
}

/** Your best rated among `files` that have won at least once. Empty until there are enough duels. */
export function top(list, files, most = 5) {
    if (valid(list).length < FEW) return [];
    const rated = ratings(list);
    return files.filter((f) => rated.get(f)?.won).sort((x, y) => rated.get(y).rating - rated.get(x).rating).slice(0, most);
}
