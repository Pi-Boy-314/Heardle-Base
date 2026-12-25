// Song Stories: what the site truly knows about one song, and nothing it would have to make up.
// No Vue and no "@/", so tests can load it.
import { baseTitle } from './rapid.js';
import { usable } from './mashup.js';

const MIXES = 2;

/** "2021-03-05" -> "March 5, 2021", or '' if it is no date. */
export function longDate(date) {
    const time = /^\d{4}-\d\d-\d\d/.test(date ?? '') ? Date.parse(date.slice(0, 10)) : NaN;
    return Number.isNaN(time) ? '' : new Date(time).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * The story of song `id`, or null when there is nothing to tell. data: { songs (music.json), released, albums
 * (extras.json), mashups (game-audio.json), secret (today's song while it is unsolved: never told or named) }
 * Returns { released, album, track, of, versions: [title], mixes: [{ title, file }] }; what is unknown is empty.
 */
export function story(id, { songs, released = {}, albums = [], mashups = [], secret }) {
    const open = songs.filter((s) => s.id !== secret), song = open.find((s) => s.id === id);
    if (!song) return null;
    const title = new Map(open.map((s) => [s.id, s.title]));

    const listed = albums.find((a) => a.songs.includes(id));
    const album = listed?.name ?? (song.album && song.album !== 'Single' ? song.album : '');
    // A track number only when the list holds the whole album as the site knows it.
    const whole = listed && songs.filter((s) => s.album === listed.name).every((s) => listed.songs.includes(s.id));
    const track = whole ? listed.songs.indexOf(id) + 1 : 0;

    const versions = open.filter((s) => s.id !== id && baseTitle(s.title) === baseTitle(song.title)).map((s) => s.title);
    const mixes = [];
    for (const { ids, file } of usable(mashups, open)) {
        const at = ids.indexOf(id), other = title.get(ids[1 - at]);
        if (at >= 0 && mixes.length < MIXES && !mixes.some((m) => m.title === other)) mixes.push({ title: other, file });
    }

    const told = { released: longDate(released[id]), album, track, of: whole ? listed.songs.length : 0, versions, mixes };
    return told.released || album || versions.length || mixes.length ? told : null;
}
