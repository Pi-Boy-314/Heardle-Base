// Which puzzle is it, which song does it use, and when does the next one start?
//
// Pure functions only (no browser APIs), so the game, the song tools and the
// tests all share exactly the same rules.

function wallClock(timeZone, date) {
    // hourCycle, not `hour12: false`: older browsers report midnight as hour 24
    // for the latter, which used to send the end screen into a reload loop.
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone, hourCycle: 'h23',
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric',
    }).formatToParts(date);
    const p = Object.fromEntries(parts.map((x) => [x.type, Number(x.value)]));
    return { ...p, hour: p.hour % 24 };
}

const asUTC = (w) => Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);

/** Whole calendar days between the start date and now, both in the game's time zone. */
export function dayNumber(startISO, timeZone, now = new Date()) {
    const a = wallClock(timeZone, new Date(startISO)), b = wallClock(timeZone, now);
    return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86400000);
}

/** Seconds until the next midnight in the game's time zone, right on clock-change days too. */
export function secondsToNextDay(timeZone, now = new Date()) {
    const w = wallClock(timeZone, now);
    const target = Date.UTC(w.year, w.month - 1, w.day + 1);
    const offset = (t) => asUTC(wallClock(timeZone, new Date(t))) - Math.floor(t / 1000) * 1000;
    let t = target - offset(now.getTime());
    t = target - offset(t); // the offset may change between now and midnight
    return Math.ceil((t - now.getTime()) / 1000);
}

/**
 * Song id for a given day.
 *
 * The order is a saved list (schedule.json) rather than a shuffle of music.json.
 * With the shuffle, adding a single song re-dealt every day, today included.
 */
export function songIdForDay(schedule, day) {
    const n = schedule.order.length;
    return schedule.order[(((day - schedule.firstDay) % n) + n) % n];
}

/**
 * Add songs to a schedule without disturbing days people may already have seen.
 * Everything through `today + buffer` stays put; after that, one new song turns up
 * roughly every 12 days until they have all had a turn.
 */
export function addToSchedule(schedule, newIds, today, buffer, random = Math.random) {
    const n = schedule.order.length;
    if (!n) return { firstDay: today, order: newIds.map((id) => ({ id, at: random() })).sort((a, b) => a.at - b.at).map(({ id }) => id) }; // a brand-new calendar: shuffled
    const order = Array.from({ length: n }, (_, i) => songIdForDay(schedule, today + i));
    const from = Math.min(buffer + 1, n), gap = Math.min(12, (n - from) / newIds.length);
    newIds.map((id, i) => ({ id, at: from + Math.floor(gap * (i + random())) }))
        .sort((a, b) => b.at - a.at)
        .forEach(({ id, at }) => order.splice(at, 0, id));
    return { firstDay: today, order };
}
