// The clock rules of the timed games. One honest minute: it never stops and never jumps.
// A miss locks the answers for 3 of its seconds. After a right answer the next question comes at once.
// Times come from a wall clock (milliseconds), so a sleeping tab cannot cheat.
export const ROUND = 60, LOCK = 3, AFTER = .35;

export const newRound = (now) => ({ phase: 'asking', left: ROUND, wait: 0, score: 0, answered: 0, last: now });

/** Moves the clock to `now`. Returns 'over', 'next' (time for a new question) or null. */
export function advance(r, now) {
    if (r.phase === 'over') return null;
    const passed = Math.max(0, now - r.last) / 1000;
    r.last = now;
    r.left = Math.max(0, r.left - passed);
    if (!r.left) { r.phase = 'over'; return 'over'; }
    if (r.phase === 'asking') return null;
    r.wait = Math.max(0, r.wait - passed);
    if (r.wait) return null;
    r.phase = 'asking';
    return 'next';
}

/** Returns false when answers are locked or the time is up. */
export function answer(r, right, now) {
    advance(r, now);
    if (r.phase !== 'asking') return false;
    r.answered++;
    if (right) r.score++;
    r.phase = right ? 'right' : 'wrong';
    r.wait = right ? AFTER : LOCK;
    return true;
}
