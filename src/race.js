// Racing your own best run, for Rapid, Original or Remix? and Album Speedrun. A "pace" is the seconds at
// which each right answer of that run came. No Vue, so tests can run it.

/** The kept pace, when it really is that best run's: one time for each of its `n` answers. Otherwise null. */
export function paceOf(saved, n, end) {
    if (!Array.isArray(saved) || !n || saved.length !== n) return null;
    if (!saved.every((t, i) => Number.isFinite(t) && t >= (i ? saved[i - 1] : 0))) return null;
    // `end` is for a best that is a time: the last answer came right then.
    return end === undefined || Math.abs(saved[n - 1] - end) < 1 ? saved : null;
}

/** How many right answers the best run had by `at` seconds. */
export function passed(pace, at) {
    let n = 0;
    while (n < pace.length && pace[n] <= at) n++;
    return n;
}

/** "2 ahead", "1 behind" or "Level", comparing your right answers with the best run's at this moment. */
export function standing(you, them) {
    return you > them ? `${you - them} ahead` : you < them ? `${them - you} behind` : 'Level';
}

/**
 * Where the best run is on the clock line: 1 at the start (the right end, where the bar begins to drain),
 * 0 once it has its last answer. It glides from one answer to the next, or jumps if `stepped`.
 */
export function placeOn(pace, at, stepped = false) {
    const n = passed(pace, at), from = n ? pace[n - 1] : 0;
    const part = stepped || n === pace.length ? 0 : Math.max(0, at - from) / (pace[n] - from);
    return 1 - (n + part) / pace.length;
}
