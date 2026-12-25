// Songs and clips this player reported (SongReport.vue). They stay out of the games that can be replayed, on this device.
import { readSaved, writeSaved } from '@/storage';

const all = () => readSaved('reported', {});
export function report(game, clip) { const list = all(); writeSaved('reported', { ...list, [game]: [...new Set([...(list[game] ?? []), clip])] }); }
export const reportedCount = () => Object.values(all()).reduce((n, list) => n + list.length, 0);
export const forgive = () => writeSaved('reported', {});
/** The list without what was reported in this game, or all of it when too few would be left. */
export function without(game, list, clipOf, least) {
    const out = new Set(all()[game]), left = list.filter((x) => !out.has(clipOf(x)));
    return left.length >= least ? left : list;
}
