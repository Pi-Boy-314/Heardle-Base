// Blurry Cover: the rules. A cover is one picture and every song that wears it.

/** How many blocks across the picture is on tries 1 to 6. */
export const BLOCKS = [6, 9, 14, 22, 36, 60];
export const TRIES = BLOCKS.length;

/** 0 means the whole picture. */
export const blocksFor = (tries, done) => (done ? 0 : BLOCKS[Math.min(tries, TRIES - 1)]);

const shortest = (titles) => [...titles].sort((a, b) => a.length - b.length)[0];

/** Every cover: { id, art, songs, name, names, album, year, single }. `names` are all the answers that count; `single` is the
 *  song a picture belongs to when its album also has other covers. */
export function covers(music, released = {}) {
    const byArt = new Map();
    for (const song of music) if (song.art) byArt.set(song.art, [...(byArt.get(song.art) ?? []), song]);
    const pictures = (album) => new Set(music.filter((s) => s.album === album && s.art).map((s) => s.art)).size;
    return [...byArt].map(([art, songs]) => {
        const albums = [...new Set(songs.map((s) => s.album).filter((a) => a !== 'Single'))];
        const singles = songs.filter((s) => s.album === 'Single').map((s) => s.title);
        const years = songs.map((s) => released[s.id]?.slice(0, 4)).filter(Boolean).sort();
        const single = albums.length && songs.length === 1 && pictures(albums[0]) > 1 ? songs[0].title : '';
        return { id: songs[0].id, art, songs, album: albums.length > 0, year: years[0] ?? '', single,
            name: albums[0] ?? shortest(singles), names: [...albums, ...singles, ...(single ? [single] : [])] };
    });
}

/** What can be typed, shaped like songs for the title box: { id, title, album: a helpful second line }. */
export function options(music) {
    const found = new Map();
    for (const s of music) {
        if (s.album === 'Single') continue;
        const o = found.get(s.album) ?? { id: s.id, title: s.album, count: 0 };
        o.count++;
        found.set(s.album, o);
    }
    for (const s of music) if (s.album === 'Single' && s.art && !found.has(s.title)) found.set(s.title, { id: s.id, title: s.title });
    // A song on an album can have had its own cover as a single: its name counts too.
    for (const { single, songs } of covers(music)) if (single && !found.has(single)) found.set(single, { id: songs[0].id, title: single });
    return [...found.values()].map(({ id, title, count }) => ({ id, title, album: count ? `Album, ${count} ${count === 1 ? 'song' : 'songs'}` : 'Single' }));
}

export const isRight = (cover, option) => !!option && cover.names.includes(option.title);

/** The line under the message: what has been given away so far. */
export function hint(cover, tries) {
    if (tries < 3) return 'Each miss or skip makes it sharper.';
    const kind = cover.album ? 'It’s an album' : 'It’s a single';
    return tries >= 5 && cover.year ? `${kind}, from ${cover.year}.` : `${kind}.`;
}

/** Six squares for sharing. `kinds` is 'right' | 'wrong' | 'skip' for each try made. */
export const squares = (kinds) => Array.from({ length: TRIES }, (_, i) => ({ right: '🟩', wrong: '🟥', skip: '⬛' })[kinds[i]] ?? '⬜').join('');

/** An album's own cover: the picture most of its songs wear, since some wear the cover of their single. */
export function albumArt(songs) {
    const worn = new Map();
    for (const { art } of songs) if (art) worn.set(art, (worn.get(art) ?? 0) + 1);
    return [...worn].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}
