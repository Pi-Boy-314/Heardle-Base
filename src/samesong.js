// Same Song: the rules. Hear a snippet, then find another snippet of the same song among four.
import { baseTitle, closest, shuffled } from './rapid.js';

export const ROUND = 8, CHOICES = 4;
/** Snippets get shorter: 4 seconds, then 3, then 2. */
export const seconds = (n) => (n < 3 ? 4 : n < 6 ? 3 : 2);
/** And the wrong songs get closer: how many of the three are from the same album or time. */
export const lookalikes = (n) => (n < 2 ? 0 : n < 5 ? 1 : n < 7 ? 2 : 3);

/** Question `n` (0 to 7): { answer, part, options: [{ song, part }], seconds }. The answer's option is another part of the song. */
export function makeQuestion(answer, songs, n, released = {}, random = Math.random) {
    const used = new Set([baseTitle(answer.title)]), others = [], [part, other] = shuffled([1, 2, 3], random);
    const add = (list, limit) => {
        for (const song of list) {
            if (others.length >= limit) return;
            if (used.has(baseTitle(song.title))) continue;
            used.add(baseTitle(song.title));
            others.push(song);
        }
    };
    add(closest(answer, songs, released, random), lookalikes(n));
    const far = shuffled(songs, random);
    add(far.filter((song) => song.album !== answer.album || song.album === 'Single'), CHOICES - 1);
    add(far, CHOICES - 1);
    const options = [{ song: answer, part: other }, ...others.map((song) => ({ song, part: 1 + Math.floor(random() * 3) }))];
    return { answer, part, options: shuffled(options, random), seconds: seconds(n) };
}

/** The question with the songs in `out` replaced by others; its snippets stay where they are. */
export function swapped(question, out, spares) {
    const used = new Set(question.options.map((o) => baseTitle(o.song.title)));
    return { ...question, options: question.options.map((option) => {
        if (!out.has(option.song.id)) return option;
        const song = spares.find((spare) => !out.has(spare.id) && !used.has(baseTitle(spare.title)));
        used.add(baseTitle(song.title));
        return { ...option, song };
    }) };
}

/** Eight songs to ask (or `count`), no two versions of the same one. */
export function deck(songs, random = Math.random, lean = (list) => list, count = ROUND) {
    const seen = new Set();
    return lean(shuffled(songs, random)).filter((song) => { const base = baseTitle(song.title); return !seen.has(base) && seen.add(base); }).slice(0, count);
}

export const shareText = (name, marks, url) => `${name} Heardle: Same Song ${marks.filter(Boolean).length}/${ROUND}\n${marks.map((right) => (right ? '🟩' : '🟥')).join('')}\n${url}`;
