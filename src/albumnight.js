// Album Night: one album in track order, a different small round for each song. The rules, kept apart from the screen.
import { baseTitle, shuffled } from './rapid.js';

export const NEED = 5;   // songs with sound an album needs
export const TRIES = 2;  // "Same or not?" has two answers, so only one

/** The albums with enough songs, each with its songs that can be heard, in track order. */
export function nights(albums, songs, audio) {
    const byId = new Map(songs.map((s) => [s.id, s]));
    return albums.map((a) => {
        const tracks = a.songs.map((id) => byId.get(id)).filter((s) => s && audio[s.id]);
        // Pairs that truly follow one another on the album: a left out song breaks the chain.
        const follows = new Set(tracks.filter((s, i) => i && a.songs.indexOf(s.id) === a.songs.indexOf(tracks[i - 1].id) + 1).map((s) => s.id));
        return { name: a.name, tracks, follows };
    }).filter((a) => a.tracks.length >= NEED);
}

/** A round for every track: never the same kind twice in a row, and the kinds used least come first. */
export function plan({ tracks, follows }, stems, random = Math.random) {
    const used = {};
    let last = '';
    return tracks.map((track, i) => {
        const fits = ['blip', 'back', 'same', ...(stems.has(track.id) ? ['stems'] : []), ...(follows.has(track.id) ? ['next'] : [])].filter((k) => k !== last);
        const least = Math.min(...fits.map((k) => used[k] ?? 0));
        const pool = fits.filter((k) => (used[k] ?? 0) === least);
        const kind = pool[Math.floor(random() * pool.length)];
        used[kind] = (used[kind] ?? 0) + 1;
        last = kind;
        return { id: track.id, kind, ...(kind === 'same' ? pair(tracks, i, random) : { options: options(tracks, i, random) }) };
    });
}

/** The song and up to three others, no two versions of one song. Songs still to come go first: the list has not named them yet. */
function options(tracks, i, random) {
    const used = new Set([baseTitle(tracks[i].title)]), out = [tracks[i].id];
    for (const s of [...shuffled(tracks.slice(i + 1), random), ...shuffled(tracks.slice(0, i), random)]) {
        if (out.length === 4) break;
        if (used.has(baseTitle(s.title))) continue;
        used.add(baseTitle(s.title));
        out.push(s.id);
    }
    return shuffled(out, random);
}

/** Two moments: two parts of the track, or one part of it and one of another song (never a version of it). */
function pair(tracks, i, random) {
    const others = tracks.filter((s) => baseTitle(s.title) !== baseTitle(tracks[i].title));
    const same = !others.length || random() < .5;
    const first = 1 + Math.floor(random() * 3), second = 1 + (first + Math.floor(random() * 2)) % 3;
    return { other: same ? tracks[i].id : others[Math.floor(random() * others.length)].id, parts: [first, second] };
}

/** What counts as right. */
export const rightAnswer = (round) => round.kind !== 'same' ? round.id : round.other === round.id ? 'same' : 'different';
export const tries = (round) => round.kind === 'same' ? 1 : TRIES;
/** 2 for the first try, 1 for the second, 0 for a miss. */
export const score = (round, missed, right) => !right ? 0 : missed ? 1 : 2;
export const known = (results) => results.filter(Boolean).length;

/** A saved night can go on only if it still fits: every song in it can be played today. */
export const fits = (night, ids) => !!night?.rounds?.length && night.results?.length <= night.rounds.length
    && night.rounds.every((r) => [r.id, r.other ?? r.id, ...(r.options ?? [])].every((id) => ids.has(id)));

/** No titles. */
export function shareText(name, results, url) {
    return `${name} Heardle: Album Night ${known(results)}/${results.length}\n${results.map((r) => ['🟥', '🟨', '🟩'][r]).join('')}\n${url}`;
}
