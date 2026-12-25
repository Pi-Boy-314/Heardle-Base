// Broken Glass: the rules. An order says which piece sits in each slot; piece n belongs in slot n.

/** One entry per cover picture, with the songs that wear it. */
export function covers(songs) {
    const by = new Map();
    for (const song of songs) {
        const key = song.art.replace(/\/\d+x\d+-/, '/500x500-');
        if (!by.has(key)) by.set(key, { key, songs: [] });
        by.get(key).songs.push(song);
    }
    return [...by.values()].map((c) => ({ ...c, name: c.songs.length > 1 && c.songs[0].album ? c.songs[0].album : c.songs[0].title }));
}

/** A cover not mended yet (any, once all are), never `last` if there is another. */
export function pickCover(list, done, rng = Math.random, last, weight) {
    const fresh = list.filter((c) => !(c.key in done) && c.key !== last);
    const from = fresh.length ? fresh : list.length > 1 ? list.filter((c) => c.key !== last) : list;
    if (!weight) return from[Math.floor(rng() * from.length)];
    let at = rng() * from.reduce((sum, c) => sum + weight(c), 0);
    return from.find((c) => (at -= weight(c)) < 0) ?? from.at(-1);
}

/** A new order with no piece in its place. */
export function shuffle(count, rng = Math.random) {
    const order = Array.from({ length: count }, (_, i) => i);
    do {
        for (let i = count - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
        }
    } while (count > 1 && order.some((piece, slot) => piece === slot));
    return order;
}

/** The order with two slots swapped, or null if that is no move: pieces in their place stay there. */
export function swap(order, a, b) {
    if (a === b || order[a] === a || order[b] === b || !(a in order) || !(b in order)) return null;
    const next = [...order];
    [next[a], next[b]] = [next[b], next[a]];
    return next;
}

export const placed = (order) => order.filter((piece, slot) => piece === slot).length;
/** How many pieces in place wake the song. */
export const wakes = (count) => Math.ceil(count / 3);
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Whether all n x n pieces can be told apart: no two look alike (`least`: average difference in brightness, of 255).
 * `rgba`: a square picture `side` pixels wide.
 */
export function distinct(rgba, side, n, least = 5) {
    const tile = side / n;
    const piece = (k) => {
        const x0 = (k % n) * tile, y0 = Math.floor(k / n) * tile, out = [];
        for (let y = 0; y < tile; y++) for (let x = 0; x < tile; x++) for (let c = 0; c < 3; c++) out.push(rgba[((y0 + y) * side + x0 + x) * 4 + c]);
        return out;
    };
    const all = Array.from({ length: n * n }, (_, k) => piece(k));
    return all.every((a, i) => all.every((b, j) => j <= i || a.reduce((sum, v, k) => sum + Math.abs(v - b[k]), 0) / a.length > least));
}
