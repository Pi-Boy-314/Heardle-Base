// What to offer when a game is over (NextUp.vue). No Vue and no "@/", so tests can load it.

/** Good to have in the list, but not the one to push: a hunt across the site, and a game for a room full of people. */
const QUIET = ['ghost', 'party'];

/**
 * The games to offer after `here`, best first. Today's open ones come before all others: after one of them it goes on
 * down the list, after any other game it starts at the top. Then the ones never played, then those not played for the longest time.
 * `last(key)` is the day a game was last played, or undefined. `empty` holds games with nothing in them yet.
 */
export function nextUp(games, here, last = () => undefined, empty = []) {
    const today = (g) => g.daily || g.weekly, at = games.findIndex((g) => g.key === here), others = [...games.slice(at + 1), ...games.slice(0, Math.max(0, at))];
    const open = (games[at] && today(games[at]) ? others : games).filter((g) => today(g) && !g.finished()), free = others.filter((g) => g.group);
    const age = (g) => last(g.key) ?? -Infinity;
    const all = [...open, ...free.sort((a, b) => (age(a) === age(b) ? 0 : age(a) - age(b)))].filter((g) => !empty.includes(g.key));
    return [...all.filter((g) => !QUIET.includes(g.key)), ...all.filter((g) => QUIET.includes(g.key))];
}
