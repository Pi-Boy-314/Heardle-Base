// Question rules for the bonus games, kept apart from the screens so they can be tested.

export const CHOICES = 6;
export const SNIPPETS_PER_SONG = 3; // made by tools/build_audio.mjs

/** "Whisper (BOUE Remix)" and "whisper" share a base, so Rapid mode never offers both. */
export const baseTitle = (title) => title.toLowerCase().replace(/[([].*$/, '').replace(/[^\p{L}\p{N}]+/gu, '') || title.toLowerCase();

export function shuffled(list, random = Math.random) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

export const randomPart = (random = Math.random) => 1 + Math.floor(random() * SNIPPETS_PER_SONG);

/** The three parts of a song play one after another, then around again. */
export const nextPart = (part) => part % SNIPPETS_PER_SONG + 1;

/** How many of the wrong choices are close to the answer: 2 to begin with, up to 4 as the score climbs. */
export const lookalikes = (score) => Math.min(4, 2 + Math.floor(score / 4));

/**
 * Songs most easily mixed up with `answer`, closest first: the same album in
 * random order, then whatever came out around the same time.
 */
export function closest(answer, songs, released = {}, random = Math.random) {
    const others = shuffled(songs.filter((song) => song.id !== answer.id), random);
    const album = answer.album === 'Single' ? [] : others.filter((song) => song.album === answer.album);
    const when = Date.parse(released[answer.id]);
    const apart = (song) => Math.abs(Date.parse(released[song.id]) - when);
    const era = others.filter((song) => !album.includes(song) && Number.isFinite(apart(song)))
        .sort((a, b) => apart(a) - apart(b)).slice(0, 12);
    return [...album, ...shuffled(era, random)];
}

/** One Rapid question: `answer`, some songs that are easy to mix up with it, and random ones. */
export function makeQuestion(answer, songs, { near = 2, released = {}, random = Math.random } = {}) {
    const used = new Set([baseTitle(answer.title)]), options = [answer];
    const add = (list, limit) => {
        for (const song of list) {
            if (options.length >= limit) return;
            if (used.has(baseTitle(song.title))) continue;
            used.add(baseTitle(song.title));
            options.push(song);
        }
    };
    add(closest(answer, songs, released, random), 1 + near);
    add(shuffled(songs, random), CHOICES);
    return { answer, options: shuffled(options, random), part: randomPart(random) };
}

/** Whose song?: one run's songs, more of each artist's own than of the shared ones. `lean` favors newer ones. */
export function duelDeck(pool, lean = (list) => list, random = Math.random) {
    const pick = (by, n) => lean(shuffled(pool.filter((song) => song.by === by), random)).slice(0, n);
    return shuffled([...pick('me', 16), ...pick('friend', 16), ...pick('both', 10)], random);
}

/** "whisper (BOUE Remix)" -> "BOUE Remix"; a plain title -> "Original". */
export const versionName = (title) => title.match(/[([]([^()[\]]+)[)\]]\s*$/)?.[1] ?? 'Original';

/** Every song but the extra versions (live, acoustic ...), which only Original or Remix? plays. */
export const mainSongs = (songs) => songs.filter((song) => !song.extra);

/** Songs the game has in more than one version, grouped, original first. */
export function versionGroups(songs) {
    const groups = new Map();
    for (const song of songs) groups.set(baseTitle(song.title), [...(groups.get(baseTitle(song.title)) ?? []), song]);
    return [...groups.values()].filter((group) => group.length > 1).map((group) => group.sort((a, b) =>
        (versionName(b.title) === 'Original') - (versionName(a.title) === 'Original') || versionName(a.title).localeCompare(versionName(b.title))));
}

/** Album runs: every album whole, and the longer ones as two sides like a record. */
export function albumRuns({ name, songs }) {
    if (songs.length <= 10) return [{ key: name, side: '', songs }];
    const half = Math.ceil(songs.length / 2);
    return [
        { key: `${name}|A`, side: 'Side A', songs: songs.slice(0, half) },
        { key: `${name}|B`, side: 'Side B', songs: songs.slice(half) },
        { key: name, side: 'Full album', songs },
    ];
}
