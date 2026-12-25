// Mashup: two songs at once, name both. The rules, kept apart from the screen.
import { swapOut } from './challenge.js';
import { baseTitle, closest, shuffled } from './rapid.js';

export const ROUND = 8;
export const BEST = ROUND * 2;
const SQUARES = ['🟥', '🟨', '🟩'];

/**
 * Every mashup that can follow the ones before it without a song coming back, in random order.
 * The first ROUND are the game, the rest are spares. `songs` is what may be used today.
 */
export function deal(mashups, songs, random = Math.random) {
    const byId = new Map(songs.map((s) => [s.id, s])), used = new Set();
    return shuffled(mashups, random).filter(({ ids: [a, b] }) => {
        if (!byId.has(a) || !byId.has(b) || used.has(a) || used.has(b)) return false;
        if (baseTitle(byId.get(a).title) === baseTitle(byId.get(b).title)) return false;
        used.add(a).add(b);
        return true;
    });
}

/** Six choices: both songs, and two that are easy to mix up with each. No two share a base title. */
export function choices(ids, songs, released = {}, random = Math.random) {
    const truth = ids.map((id) => songs.find((s) => s.id === id));
    const used = new Set(truth.map((s) => baseTitle(s.title))), out = [...truth];
    for (const answer of truth) {
        let wanted = 2;
        for (const song of [...closest(answer, songs, released, random), ...shuffled(songs, random)]) {
            if (!wanted) break;
            if (used.has(baseTitle(song.title))) continue;
            used.add(baseTitle(song.title));
            out.push(song);
            wanted--;
        }
    }
    return shuffled(out, random);
}

/** The choices of round `number`; the ids in `out` give their place to others. `rng(...label)`: challenge runs. */
export function offered(ids, songs, number, { released, out = new Set(), rng }) {
    const list = choices(ids, songs, released, rng(number, 'choices')).map((s) => ({ id: s.id, label: s.title }));
    return swapOut(list, out, shuffled(songs, rng(number, 'spare'))).map((o) => ({ id: o.id, title: o.label }));
}

/** Tapping a chosen title takes it back. A third title takes the place of the first one chosen. */
export const toggle = (picks, id) => picks.includes(id) ? picks.filter((p) => p !== id) : [...picks, id].slice(-2);

export const points = (picks, ids) => ids.filter((id) => picks.includes(id)).length;

export const shareText = (name, scores, url) =>
    `${name} Heardle: Mashup ${scores.reduce((a, b) => a + b, 0)}/${BEST}\n${scores.map((s) => SQUARES[s]).join('')}\n${url}`;

// ---- Sharing one pair, hearts and the shelf ----

/** The mashups both of whose songs are in `songs`, and are not two versions of one. */
export function usable(mashups, songs) {
    const title = new Map(songs.map((s) => [s.id, baseTitle(s.title)]));
    return mashups.filter(({ ids: [a, b] }) => title.has(a) && title.has(b) && title.get(a) !== title.get(b));
}

/** The mashup in an address such as "#shelfmix?m=<file>", or null when there is none or it is not among these. */
export function readMix(address, mashups) {
    const [page, file] = address.split('?m=');
    return (page === '#shelfmix' && mashups.find((m) => m.file === file)) || null;
}

/** Words and a link for one pair. The two songs are the news, so they come first. `own`: the player put them together. */
export const mixText = ([beat, voice], site, file, own) =>
    `${own ? `I mixed “${beat}” with “${voice}”.` : `“${beat}” mixed with “${voice}”.`} Listen to this!\n${site}#shelfmix?m=${file}`;

/** What `id` can be mixed with: [{ id, mashups }]. The mashup that has `id` as the beat comes first. */
export function partners(id, mashups) {
    const found = new Map();
    for (const mashup of mashups) {
        const at = mashup.ids.indexOf(id);
        if (at < 0) continue;
        const other = mashup.ids[1 - at], list = found.get(other) ?? [];
        if (at === 0) list.unshift(mashup); else list.push(mashup);
        found.set(other, list);
    }
    return [...found].map(([other, list]) => ({ id: other, mashups: list }));
}

/** Hearted files, newest first. */
export const toggleHeart = (list, file) => list.includes(file) ? list.filter((f) => f !== file) : [file, ...list];
