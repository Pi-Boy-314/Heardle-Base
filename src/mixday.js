// Mashup of the Day: the same pair for everybody, and never one with today's song in it.

/**
 * `deal(list, salt, day)` is today.js's fair dealing: nothing comes back before all have had a turn.
 * `secret` is the daily song's id. It is left out even after it is solved, so the day's pair never changes.
 */
export function mixOfDay(mashups, deal, day, secret) {
    if (!mashups.length) return null;
    const first = deal(mashups, 'mixday', day);
    if (!first.ids.includes(secret)) return first;
    const others = mashups.filter((m) => !m.ids.includes(secret));
    return others.length ? deal(others, 'mixday|spare', day) : null;
}
