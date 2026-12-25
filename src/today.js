// The same surprise for everyone on the same day or week, without a server.
import { dayId, SelectedMusic } from '@/game';
import { shuffled } from '@/rapid';

/** Random numbers that come out the same for the same seed (text or number). */
export function seeded(seed) {
    let h = 2166136261;
    for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => {
        h = (h + 0x6D2B79F5) | 0;
        let t = Math.imul(h ^ (h >>> 15), 1 | h);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Item `n` of a list that is dealt in a new order each time round, so nothing repeats before everything has had a turn. */
export function dealt(list, salt, n) {
    const round = Math.floor(n / list.length), order = shuffled(list, seeded(`${salt}|${round}`));
    // Never the same one twice in a row where two rounds meet.
    if (round && list.length > 2 && order[0] === shuffled(list, seeded(`${salt}|${round - 1}`)).at(-1)) order.push(order.shift());
    return order[((n % list.length) + list.length) % list.length];
}

/** Today's item for a daily game. `ids(item)` lists its song ids: today's daily song is never used. */
export function todays(list, salt, ids = (item) => [item.id]) {
    const pick = dealt(list, salt, dayId);
    return ids(pick).includes(SelectedMusic.id) ? dealt(list, `${salt}|spare`, dayId) : pick;
}

/** Weeks begin on Monday, at midnight in the game's time zone (day 0 was a Wednesday). */
export const weekId = Math.floor((dayId + 2) / 7);
export const daysLeftInWeek = 7 - ((dayId + 2) % 7);
