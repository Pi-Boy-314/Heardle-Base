// Showdown: sixteen songs, two at a time, until one is left. A bracket is { ids: [16], wins: [] }.
export const SIZE = 16, MATCHES = SIZE - 1;
const ROUNDS = ['Round of 16', 'Quarterfinals', 'Semifinals', 'The final'];

/** The title without brackets or "V2", so two versions of one song count as one. */
export const baseTitle = (title) => title.replace(/[([].*?[)\]]/g, '').replace(/\bv\d+\b/gi, '').trim().toLowerCase()
    || title.replace(/[()[\]]/g, '').trim().toLowerCase(); // "(Green)" is all brackets

function shuffle(list, rng) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** Sixteen ids in bracket order: the albums take turns, and no song comes twice. */
export function draw(songs, rng = Math.random, lean) {
    // Favoring newer songs: the albums taking turns would even it out, so the draw goes by the leaning order alone.
    if (lean) {
        const seen = new Set();
        const first = lean(shuffle(songs, rng)).filter((s) => !seen.has(baseTitle(s.title)) && seen.add(baseTitle(s.title)));
        return shuffle(first.slice(0, SIZE).map((s) => s.id), rng);
    }
    const albums = new Map();
    for (const song of shuffle(songs, rng)) {
        const key = song.album === 'Single' ? song.id : song.album; // a single stands for itself
        albums.set(key, [...albums.get(key) ?? [], song]);
    }
    const lists = shuffle([...albums.values()], rng), taken = new Set(), ids = [];
    while (ids.length < SIZE && lists.some((l) => l.length)) {
        for (const list of lists) {
            const song = list.find((s) => !taken.has(baseTitle(s.title)));
            list.splice(0, song ? list.indexOf(song) + 1 : list.length);
            if (!song || ids.length === SIZE) continue;
            taken.add(baseTitle(song.title));
            ids.push(song.id);
        }
    }
    return shuffle(ids, rng);
}

/** The two songs of match `k` (0 to 14). The winner of match k stands at place 16 + k. */
export const pair = ({ ids, wins }, k = wins.length) => [...ids, ...wins].slice(2 * k, 2 * k + 2);

/** Where match `k` sits: its round's name, its number in the round and how many the round has. */
export function place(k) {
    let round = 0, first = 0, size = SIZE / 2;
    while (k >= first + size && size > 1) { first += size; size /= 2; round++; }
    return { name: ROUNDS[round], n: k - first + 1, of: size };
}

/** Match `k` once it is decided. */
export const result = (bracket, k) => ({ winner: bracket.wins[k], loser: pair(bracket, k).find((id) => id !== bracket.wins[k]) });

/** A saved bracket worth resuming: begun, unfinished, and every song still allowed. */
export const usable = (saved, allowed) => Array.isArray(saved?.ids) && Array.isArray(saved.wins)
    && saved.ids.length === SIZE && saved.ids.every((id) => allowed.has(id))
    && saved.wins.length > 0 && saved.wins.length < MATCHES
    && saved.wins.every((id, k) => pair(saved, k).includes(id));

export const ordinal = (n) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

export const shareText = (artist, title, other, site) => `${artist} Heardle: Showdown 🏆 ${title}\nBeat ${other} in the final\n${site}`;
