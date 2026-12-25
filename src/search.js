// Finding a song from what someone typed.
import FuzzySearch from 'fuzzy-search';

/** Letters and quotes as anyone would type them: "é" -> "e", "Ü" -> "U", and the
 *  curly apostrophes that phone keyboards insert -> plain ones. */
export function normalize(text) {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, "'").replace(/[\u201C\u201D]/g, '"')
        .replace(/\s+/g, " ").trim().toLowerCase();
}

/** Without any punctuation: "I Ain't Worried" -> "i aint worried". */
export const plain = (text) => normalize(text).replace(/['.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || normalize(text);

export const label = (song) => song.title + " — " + song.album;

/** Songs whose title or album holds the text, titles that start with it first. Failing that, a looser search. */
export function matches(songs, text, max = 30) {
    const t = plain(text);
    if (!t) return [];
    const found = songs.filter((s) => plain(`${s.title} ${s.album}`).includes(t))
        .sort((a, b) => plain(b.title).startsWith(t) - plain(a.title).startsWith(t));
    if (found.length) return found.slice(0, max);
    return new FuzzySearch(songs.map((song) => ({ song, title: normalize(song.title), album: normalize(song.album) })), ['title', 'album'], { sort: true })
        .search(normalize(text)).slice(0, max).map((item) => item.song);
}

/** The one song meant by text typed out in full, or undefined. */
export function exact(songs, text) {
    const t = normalize(text), labelled = songs.find((s) => normalize(label(s)) === t);
    if (labelled) return labelled;
    for (const same of [songs.filter((s) => normalize(s.title) === t), songs.filter((s) => plain(s.title) === plain(text))]) if (same.length === 1) return same[0];
}
