// Blip: name a song from half a second. The rules, kept apart from the screen so they can be tested.
import { swapOut } from './challenge.js';
import { baseTitle, makeQuestion, shuffled } from './rapid.js';

export const ROUND = 10;
export const LENGTHS = [0.5, 1, 2, 4]; // seconds: the first listen, then each "Hear more"
export const LABELS = ['½ second', '1 second', '2 seconds', '4 seconds'];
export const REWARD = 2.5;             // seconds played after an answer
export const BEST = ROUND * LENGTHS.length;
const SPOTS = [2, 2.5, 3, 3.5, 4, 4.5]; // where in the clip a listen may begin
const FADE = 0.01;

export const points = (step, right) => right ? LENGTHS.length - step : 0;

/** Every song in a random order, no two with the same base title. The first ROUND are played, the rest are spares. */
export function deal(songs, random = Math.random) {
    const used = new Set();
    return shuffled(songs, random).filter((song) => !used.has(baseTitle(song.title)) && used.add(baseTitle(song.title)));
}

/** Lookalikes among the choices: 2 to begin with, then 3, and 4 for the last two. */
export const near = (asked) => 2 + Math.floor(asked / 4);

/** The six choices for question `number`; the ids in `out` give their place to others. `rng(...label)`: challenge runs. */
export function choices(song, songs, number, { released, out = new Set(), rng }) {
    const { options } = makeQuestion(song, songs, { near: near(number), released, random: rng(number, 'choices') });
    return swapOut(options.map((s) => ({ id: s.id, label: s.title })), out, shuffled(songs, rng(number, 'spare')));
}

/** The spot whose first half second is loudest, so a listen is never silence. 2 seconds in if nothing is. */
export function loudest(data, rate) {
    let best = SPOTS[0], most = 0;
    for (const spot of SPOTS) {
        const from = Math.round(spot * rate), to = from + Math.round(LENGTHS[0] * rate);
        if (to > data.length) break;
        let energy = 0;
        for (let i = from; i < to; i++) energy += data[i] * data[i];
        if (energy > most) { most = energy; best = spot; }
    }
    return best;
}

/** Exactly `length` seconds from `start`, faded at both ends so it does not click. */
export function cut(data, rate, start, length) {
    const out = new Float32Array(Math.round(length * rate));
    out.set(data.subarray(Math.round(start * rate), Math.round(start * rate) + out.length));
    const fade = Math.round(FADE * rate);
    for (let i = 0; i < fade; i++) { out[i] *= i / fade; out[out.length - 1 - i] *= i / fade; }
    return out;
}

/** 'first' (got on the first listen), 'later' or 'miss'. */
export const kind = (score) => score === LENGTHS.length ? 'first' : score ? 'later' : 'miss';

export function shareText(name, scores, url) {
    const squares = { first: '🟩', later: '🟨', miss: '🟥' };
    return `${name} Heardle: Blip ${scores.reduce((a, b) => a + b, 0)}/${BEST}\n${scores.map((s) => squares[kind(s)]).join('')}\n${url}`;
}
