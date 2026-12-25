// The rules of Weekly Connections. A puzzle is { groups: [{ name, songs: [4 ids] }] }, easiest group first.
// The save is { week, found: [group numbers, in the order found], guesses: [[4 ids]], done, won }.

import { MISTAKES } from './tries.js';

export { MISTAKES };

/** This week's puzzle. The list starts over when it runs out. */
export const weekly = (list, week) => list[((week % list.length) + list.length) % list.length];

/** The 16 songs in their starting order. `random` is seeded, so everyone gets the same one. */
export function mixed(items, random) {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

export const fresh = (week) => ({ week, found: [], guesses: [], done: false, won: false });

/** The group a song belongs to, 0 (easiest) to 3. */
export const groupOf = (puzzle, id) => puzzle.groups.findIndex((g) => g.songs.includes(id));
const same = (a, b) => a.every((id) => b.includes(id));
export const mistakes = (puzzle, save) => save.guesses.filter((g) => new Set(g.map((id) => groupOf(puzzle, id))).size > 1).length;

/** Makes a guess of four songs. Returns { save, kind: 'right'|'wrong'|'repeat'|'no', group?, oneAway? }; `save` is new if it counted. */
export function guess(puzzle, save, ids) {
    if (save.done || new Set(ids).size !== 4 || ids.some((id) => groupOf(puzzle, id) < 0 || save.found.includes(groupOf(puzzle, id)))) return { save, kind: 'no' };
    if (save.guesses.some((g) => same(g, ids))) return { save, kind: 'repeat' };
    const counts = [0, 0, 0, 0];
    for (const id of ids) counts[groupOf(puzzle, id)]++;
    const most = Math.max(...counts), group = counts.indexOf(most), right = most === 4;
    const next = { ...save, guesses: [...save.guesses, [...ids]], found: right ? [...save.found, group] : save.found };
    next.won = next.found.length === 4;
    next.done = next.won || mistakes(puzzle, next) >= MISTAKES;
    return right ? { save: next, kind: 'right', group } : { save: next, kind: 'wrong', oneAway: most === 3 };
}

/** What was saved, played again from the start. Another week's (or a changed puzzle's) is left behind. */
export function restore(puzzle, saved, week) {
    let save = fresh(week);
    if (saved?.week !== week || !Array.isArray(saved.guesses)) return save;
    for (const ids of saved.guesses) {
        const result = Array.isArray(ids) ? guess(puzzle, save, ids) : null;
        if (result?.kind !== 'right' && result?.kind !== 'wrong') return fresh(week);
        save = result.save;
    }
    return save;
}

/** The groups in the order they are shown at the end: found ones first, then the rest, easiest first. */
export const endOrder = (save) => [...save.found, ...[0, 1, 2, 3].filter((n) => !save.found.includes(n))];

/** One line of colored squares per guess. */
export const squares = (puzzle, save) => save.guesses.map((g) => g.map((id) => '🟨🟩🟦🟪'.match(/./gu)[groupOf(puzzle, id)]).join('')).join('\n');
