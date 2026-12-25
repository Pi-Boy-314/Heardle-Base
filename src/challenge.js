// "Challenge a friend". A run of a timed game is nothing but its seed, so a link is enough to play it
// again. Also in the link: the score to beat, hard mode, a fingerprint of the song list, and the days
// whose daily song the run left out. Never a song's id: that would give a day's answer away.
import { baseTitle } from './rapid.js';

const hash = (text) => {
    let h = 2166136261;
    for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return (h >>> 0).toString(36);
};
/** Changes when a song is added, removed or renamed by id. */
export const fingerprint = (ids) => hash([...ids].sort().join());
export const newSeed = () => Math.floor(Math.random() * 36 ** 6).toString(36);

/**
 * <seed>.<score>.<n or h><fingerprint>.<day>[.<day>].<check>
 * A time to beat (Album Speedrun): <seed>.<tenths of a second>.t<fingerprint>.<fingerprint of the album's key>.<check>
 */
export function writeCode({ seed, score, hard, print, days, album }) {
    const kind = album ? 't' : hard ? 'h' : 'n';
    const body = [seed, score, kind + print, ...(album ? [album] : days.map((day) => day.toString(36)))].join('.');
    return `${body}.${hash(body)}`;
}

const SCORE = /^([0-9a-z]{1,8})\.(\d{1,3})\.([nh])([0-9a-z]{1,7})((?:\.[0-9a-z]{1,4}){1,3})\.([0-9a-z]{1,7})$/;
const TIME = /^([0-9a-z]{1,8})\.(\d{1,6})\.t([0-9a-z]{1,7})\.([0-9a-z]{1,7})\.([0-9a-z]{1,7})$/;

/** The challenge in an address such as "#rapid?c=...", or null when there is none or it is damaged. */
export function readCode(address, key) {
    const [page, code] = address.split('?c=');
    if (page !== `#${key}` || !code) return null;
    const timed = key === 'speedrun', match = code.match(timed ? TIME : SCORE);
    if (!match || hash(code.slice(0, code.lastIndexOf('.'))) !== match.at(-1)) return null;
    if (timed) {
        const [, seed, score, print, album] = match;
        return { code, seed, score: Number(score), print, album };
    }
    const [, seed, score, hard, print, days] = match;
    return { code, seed, score: Number(score), hard: hard === 'h', print, days: days.slice(1).split('.').map((day) => parseInt(day, 36)) };
}

/**
 * The songs of a run, one at a time. `deal(lap)` shuffles the FULL song list; a song that does not fit
 * this player is passed over without renumbering, so every other question stays exactly the same.
 */
export function dealer(deal, fits) {
    let deck = [], lap = 0, number = 0;
    return () => {
        for (;;) {
            if (!deck.length) deck = deal(lap++);
            const song = deck.pop(), at = number++;
            if (fits(song)) return { song, number: at };
        }
    };
}

/** Choices that may not be shown give their place to a spare; all the others stay where they are. */
export function swapOut(options, out, spares) {
    const used = new Set(options.map((o) => baseTitle(o.label)));
    return options.map((option) => {
        if (!out.has(option.id)) return option;
        const spare = spares.find((song) => !out.has(song.id) && !used.has(baseTitle(song.title)));
        used.add(baseTitle(spare.title));
        return { id: spare.id, label: spare.title };
    });
}
