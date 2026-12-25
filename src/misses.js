// Songs You Miss: the songs this player gets wrong, and the practice made of them. Stays on this device.
//   saved as 'misses': { song id: { missed: times wrong, right: times right in a row since } }
// No Vue and no "@/", so tests can load it.
import { readSaved, writeSaved } from './storage.js';
import { baseTitle, closest, shuffled } from './rapid.js';

export const LEARNED = 2; // right this many times in a row, and a song leaves the list
export const NEEDED = 5; // fewer missed songs than this is not a practice yet
export const ROUND = 10, CHOICES = 4, SECONDS = 4;

const object = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const count = (x) => (Number.isInteger(x) && x > 0 ? x : 0);

/** The list after one answer: { list, learned }. A song never missed is not listed for being right. */
export function add(list, id, right) {
    const next = { ...object(list) }, had = object(next[id]), missed = count(had.missed);
    if (!right) next[id] = { missed: missed + 1, right: 0 };
    else if (missed) {
        if (count(had.right) + 1 >= LEARNED) delete next[id];
        else next[id] = { missed, right: count(had.right) + 1 };
    }
    return { list: next, learned: right && missed > 0 && !(id in next) };
}

export const saved = () => object(readSaved('misses', {}));

/** Call once for every answer that says whether the player knows a song. True if that one finished learning it. */
export function countAnswer(id, right) {
    const { list, learned } = add(saved(), id, right);
    writeSaved('misses', list);
    return learned;
}

/** The listed songs that can be asked, the most missed first. */
export function missed(list, songs) {
    const of = (song) => object(object(list)[song.id]);
    return songs.filter((song) => count(of(song).missed))
        .sort((a, b) => of(b).missed - of(a).missed || count(of(a).right) - count(of(b).right) || a.title.localeCompare(b.title));
}

/** One round's questions: the most missed songs in a random order. Empty until there are enough. */
export function deal(list, songs, random = Math.random) {
    const all = missed(list, songs);
    return all.length < NEEDED ? [] : shuffled(all.slice(0, ROUND), random);
}

/** Four titles: the answer, two easily mixed up with it, one from anywhere. Never two versions of one song. */
export function choices(answer, songs, released = {}, random = Math.random) {
    const used = new Set([baseTitle(answer.title)]), options = [answer];
    const take = (list, upTo) => {
        for (const song of list) {
            if (options.length >= upTo) return;
            if (used.has(baseTitle(song.title))) continue;
            used.add(baseTitle(song.title));
            options.push(song);
        }
    };
    take(closest(answer, songs, released, random), CHOICES - 1);
    take(shuffled(songs, random), CHOICES);
    return shuffled(options, random).map((song) => ({ id: song.id, label: song.title }));
}
