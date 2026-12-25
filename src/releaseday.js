// Release day: which songs came out today, going by the release dates in settings/extras.json, and the rules
// of its small game, "First Listen". No Vue and no "@/", so tests can load it.
import { shuffled } from './rapid.js';

export const PIECES = 5, SECONDS = 5, CHECKS = 4;

/**
 * What is out on `day` (YYYY-MM-DD), or null. `secret` is today's unsolved daily song: a release that holds it
 * shows nothing at all, since even a card without it would hint. `asked` (test site) stands in for the dates.
 */
export function outToday({ music, released, day, secret = null, asked = [] }) {
    const songs = music.filter((s) => (asked.length ? asked.includes(s.id) : released[s.id] === day));
    if (!songs.length || songs.some((s) => s.id === secret?.id)) return null;
    const album = songs.length > 1 && songs.every((s) => s.album === songs[0].album) && songs[0].album !== 'Single' ? songs[0].album : null;
    return { songs, album, title: songs.length === 1 ? songs[0].title : album ?? `${songs.length} new songs` };
}

/** The pieces 0..PIECES-1 in a mixed order, never already solved. */
export function mixed(rand) {
    let order;
    do order = shuffled([...Array(PIECES).keys()], rand); while (order.every((p, i) => p === i));
    return order;
}

/** One check of an order: which places are right. */
export const check = (order) => order.map((piece, i) => piece === i);

/** `order` with the piece at `from` moved to `to`. */
export function move(order, from, to) {
    const next = [...order];
    next.splice(Math.max(0, Math.min(order.length - 1, to)), 0, ...next.splice(from, 1));
    return next;
}

export function shareText({ name, title, checks, address }) {
    const solved = checks.at(-1)?.every(Boolean);
    const rows = checks.map((row) => row.map((right) => (right ? '🟩' : '🟥')).join(''));
    return `${name} Heardle: First Listen\n${title} ${solved ? checks.length : 'X'}/${CHECKS}\n${rows.join('\n')}\n${address}`;
}
