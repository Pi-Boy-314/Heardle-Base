// Boss Album: the album is the boss, one tile of its cover for each song. The rules, kept apart from the screen.
import { baseTitle, shuffled } from './rapid.js';

export const HEARTS = 3;
export const ANSWER = 10;     // seconds to name a clip
export const NEED = 8;        // different songs an album needs to be a boss
export const MOST = 12;       // tiles, however long the album
export const CHOICES = 4;

/** The albums that can be a boss, each with its songs that have sound. */
export function bosses(albums, songs, audio) {
    const byId = new Map(songs.map((s) => [s.id, s]));
    return albums.map((a) => ({ name: a.name, songs: a.songs.map((id) => byId.get(id)).filter((s) => s && audio[s.id]) }))
        .filter((a) => new Set(a.songs.map((s) => baseTitle(s.title))).size >= NEED);
}

export function newFight(songs, { oneHeart = false, random = Math.random } = {}) {
    const panes = Math.min(MOST, songs.length);
    return {
        pile: shuffled(songs.map((s) => s.id), random),
        panes, order: shuffled(Array.from({ length: panes }, (_, i) => i), random), // which tile each hit turns
        lit: [], hearts: oneHeart ? 1 : HEARTS,
    };
}

export const won = (f) => f.lit.length >= f.panes;
export const lost = (f) => f.hearts <= 0;

/** Right: the next tile turns and the song is done. Wrong: a heart goes and the song goes back into the pile. */
export function answer(f, right) {
    const [id, ...rest] = f.pile;
    return right ? { ...f, pile: rest, lit: [...f.lit, f.order[f.lit.length]] } : { ...f, pile: [...rest, id], hearts: f.hearts - 1 };
}

/** How the next clip plays: shorter as the boss loses tiles; the last one backwards or very short. */
export function clipFor(f, random = Math.random) {
    const left = f.panes - f.lit.length, share = left / f.panes;
    if (left === 1) return random() < .5 ? { seconds: 2, backwards: true } : { seconds: .5, backwards: false };
    return { seconds: share > .7 ? 4 : share > .45 ? 2 : share > .2 ? 1 : .5, backwards: false };
}
export const clipLabel = ({ seconds, backwards }) => backwards ? 'Backwards' : seconds === .5 ? 'Half a second' : `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;

/** The song and three others of the album, never two versions of one song. */
export function choices(id, songs, random = Math.random) {
    const right = songs.find((s) => s.id === id), used = new Set([baseTitle(right.title)]), out = [right];
    for (const s of shuffled(songs, random)) {
        if (out.length === CHOICES) break;
        if (used.has(baseTitle(s.title))) continue;
        used.add(baseTitle(s.title));
        out.push(s);
    }
    return shuffled(out, random).map((s) => ({ id: s.id, label: s.title }));
}

/** An album's record after a fight: { beaten, one (beaten with one heart), hearts, seconds }. Only wins count. */
export function keep(old, { win, hearts, seconds, oneHeart }) {
    if (!win) return old ?? null;
    return {
        beaten: true, one: !!(old?.one || oneHeart),
        hearts: Math.max(old?.hearts ?? 0, hearts),
        seconds: Math.min(old?.seconds ?? Infinity, seconds),
    };
}

export const time = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Hearts and tiles, no titles. */
export function shareText(name, f, oneHeart, url) {
    const max = oneHeart ? 1 : HEARTS;
    const panes = Array.from({ length: f.panes }, (_, i) => (f.lit.includes(i) ? '🟨' : '⬛')).join('');
    return `${name} Heardle: Boss Album ${won(f) ? 'beaten' : `${f.lit.length}/${f.panes}`}${oneHeart ? ' (one heart)' : ''}\n${'❤️'.repeat(f.hearts)}${'🖤'.repeat(max - f.hearts)}\n${panes}\n${url}`;
}
