// Everything the player chose on the Settings page, and what follows from it: which songs the replayable
// games draw from, how a shared result says so, and the copy of your progress. No Vue, so tests can run it.
// Daily and weekly games never look here for songs: they are the same for everyone.
import { albumArt } from './cover.js';
import { baseTitle } from './rapid.js';
import { readSaved, writeSaved } from './storage.js';

/** The replayable games that draw songs, by their page's key. */
export const GAMES = ['rapid', 'versions', 'duel', 'blip', 'match', 'mashup', 'drop', 'timeline', 'oddone', 'pairs', 'glass', 'showdown'];
/** Fewer chosen songs than this, and every song stays in. */
export const MIN = 12;
export const SINGLES = 'Singles';

/**
 * Albums are kept as the ones ticked (`only`) or the ones unticked, whichever the player started from,
 * so that a release added later joins "all but these" and stays out of "only these".
 */
export function clean(raw) {
    const p = raw && typeof raw === 'object' ? raw : {};
    const words = (list) => Array.isArray(list) ? [...new Set(list.filter((x) => typeof x === 'string'))] : [];
    return {
        newer: p.newer === true, only: p.only === true, albums: words(p.albums), off: words(p.off).filter((key) => GAMES.includes(key)),
        // Until December 2026 everyone started at 50%, and it was saved along with any other choice. `full` marks what came later.
        volume: typeof p.volume === 'number' && p.volume >= 0 && p.volume <= 1 && (p.full || p.volume !== .5) ? p.volume : 1, full: true,
        voice: typeof p.voice === 'string' ? p.voice : '', still: p.still === true,
        look: ['light', 'dark'].includes(p.look) ? p.look : 'auto', rate: p.rate !== false, link: p.link !== false, race: p.race !== false,
    };
}

// Kept in memory too: with storage blocked, choices still hold for the visit.
let cache;
export const prefs = () => cache ??= clean(readSaved('prefs', null));
export function setPrefs(change) {
    cache = clean({ ...prefs(), ...change });
    writeSaved('prefs', cache);
    return cache;
}
/** Read storage again (after a copy was brought in, and in tests). */
export const forget = () => { cache = undefined; };
export const volume = () => prefs().volume;
/** Nothing should glide or fade: chosen here, or on the phone itself. */
export const calm = () => prefs().still || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Light colors: as the device has it, unless the player chose in Settings. */
export const isLight = ({ look } = prefs()) => look === 'light' || (look === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
/** "Less movement" and the colors from Settings, for the styles. The browser's own bar takes the page's color. */
export function applyLook() {
    const root = document.documentElement;
    root.classList.toggle('calm', prefs().still);
    root.classList.toggle('light', isLight());
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--page').trim());
}

// ---- Which songs ----

/** The albums, newest first, with everything that stands alone together as Singles at the end. */
export function albumsOf(songs, released = {}) {
    const count = {};
    for (const s of songs) count[s.album] = (count[s.album] ?? 0) + 1;
    const groups = new Map();
    for (const s of songs) {
        const name = s.album === 'Single' || count[s.album] < 2 ? SINGLES : s.album;
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(s);
    }
    const newest = (list) => list.reduce((late, s) => (released[s.id] ?? '') > late ? released[s.id] : late, '');
    return [...groups].map(([name, list]) => ({ name, songs: list, art: albumArt(list) }))
        .sort((a, b) => (a.name === SINGLES) - (b.name === SINGLES) || newest(b.songs).localeCompare(newest(a.songs)));
}
export const albumOn = (name, p = prefs()) => p.only === p.albums.includes(name);

/** The albums ticked, their songs, how many are missing to reach MIN, and whether they narrow anything. */
export function selection(songs, p = prefs(), released = {}) {
    const on = albumsOf(songs, released).filter((a) => albumOn(a.name, p));
    const chosen = on.flatMap((a) => a.songs), short = Math.max(0, MIN - chosen.length);
    return { names: on.map((a) => a.name), songs: chosen, count: chosen.length, short, active: !short && chosen.length < songs.length };
}

// ---- Favor newer songs ----

/** By rank of release date: the newest third weighs four times the oldest third, smoothly. */
export function rankWeights(songs, released) {
    const dated = songs.filter((s) => released[s.id]).sort((a, b) => released[a.id].localeCompare(released[b.id]));
    const at = new Map(songs.map((s) => [s.id, .5])), last = Math.max(1, dated.length - 1);
    // Songs out on the same day share the middle of their places.
    for (let i = 0, j; i < dated.length; i = j) {
        for (j = i; j < dated.length && released[dated[j].id] === released[dated[i].id];) j++;
        for (let k = i; k < j; k++) at.set(dated[k].id, (i + j - 1) / 2 / last);
    }
    return new Map([...at].map(([id, r]) => [id, 8 ** r]));
}

/** A random order in which heavier entries tend to come first: taking the first n is a fair weighted draw. */
export function weighted(list, weightOf, random = Math.random) {
    return list.map((item) => [Math.log(random() || 1e-12) / weightOf(item), item]).sort((a, b) => b[0] - a[0]).map(([, item]) => item);
}

// ---- One game's choice ----

const hash = (text) => {
    let h = 2166136261;
    for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return (h >>> 0).toString(36);
};
/** "only First Light", "3 albums", "2 albums and Singles". */
function short(names) {
    if (names.length === 1) return `only ${names[0]}`;
    const albums = names.filter((n) => n !== SINGLES);
    if (albums.length === names.length) return `${albums.length} albums`;
    return `${albums.length === 1 ? albums[0] : `${albums.length} albums`} and ${SINGLES}`;
}
/** How many different songs there are, when versions of one count once. */
export const titles = (songs) => new Set(songs.map((s) => baseTitle(s.title))).size;

/**
 * What the player's choice means for one game. `music` is every song, `playable` the ones allowed today,
 * `fits(songs)` whether the game can be played with just those (otherwise it takes them all and says so).
 */
export function choose(game, { music, released = {}, playable = music, fits = () => true, p = prefs(), random = Math.random }) {
    const uses = GAMES.includes(game) && !p.off.includes(game);
    const picked = uses ? selection(music, p, released) : null;
    let ids = null, cannot = false;
    if (picked?.active) {
        const wanted = new Set(picked.songs.map((s) => s.id));
        if (fits(playable.filter((s) => wanted.has(s.id)))) ids = wanted; else cannot = true;
    }
    const newer = uses && p.newer;
    const weights = newer ? rankWeights(music, released) : null;
    const weight = (song) => weights?.get(song?.id) ?? (weights ? 8 ** .5 : 1);
    const only = (list) => ids ? list.filter((s) => ids.has(s.id)) : list;
    /** Newer ones toward the front (or, for a deck that is popped, the back). Unchanged when not favoring. */
    const first = (list, of = (item) => [item.id]) => newer
        ? weighted(list, (item) => { const found = of(item); return found.reduce((sum, id) => sum + weight({ id }), 0) / found.length; }, random)
        : list;
    const last = (list, of) => newer ? first(list, of).reverse() : list;

    const mark = [...(ids ? [short(picked.names)] : []), ...(newer ? ['newer favored'] : [])];
    const said = [...(ids ? [picked.names.length === 1 ? `only ${picked.names[0]}` : `${picked.names[0]} and ${picked.names.length - 1} more`] : []), ...(newer ? ['newer ones favored'] : [])];
    const note = cannot
        ? `Songs: ${newer ? 'all, newer ones favored' : 'all of them'}. This game needs more than your albums have.`
        : said.length ? `Songs: ${said.join(', ')}` : '';
    // Records from a narrowed or tilted round are kept apart, one for each choice.
    const signature = mark.length ? `${newer ? 'newer' : ''};${ids ? `${p.only ? 'only' : 'not'}:${[...p.albums].sort().join('|')}` : ''}` : '';
    return {
        newer, only, first, last, weight, note,
        own: !!mark.length,
        mark: mark.length ? `Songs: ${mark.join(', ')}` : '',
        key: (base) => signature ? `${base}~${hash(signature)}` : base,
    };
}

// ---- Sharing ----

/** The text with the round's songs line above the site's link, and without that link if the player wants. */
export function forSharing(text, mark, url, link = true) {
    let lines = text.split('\n');
    const at = lines.indexOf(url);
    if (mark) lines.splice(at < 0 ? lines.length : at, 0, mark);
    if (!link) lines = lines.filter((line) => line !== url);
    return lines.join('\n');
}

// ---- A copy of your progress ----

// Only these are copied, replaced or wiped. Notes waiting to be sent are never among them.
const BESTS = 'rapid|rapidHard|versions|duel|timeline|blip|oddone|mashup|match|drop|pairs';
const NUMBER = new RegExp(`^((${BESTS})Best(~[0-9a-z]+)?|glassSize)$`);
// The times of a best run, to race it (race.js).
const PACE = /^(rapid|rapidHard|versions)Pace(~[0-9a-z]+)?$/;
const YES_NO = /^(firstPlay|rapidHard)$/;
const GROUP = /^(prefs|named|record|connections|ghost|albumBests|albumPaces|glassBest(~[0-9a-z]+)?|glassDone|showdown|showdownWins|showdownLast|reported|badges|cup|misses)$/;
const TRIES = /^(backwards|cover|stems)$/;
const LIST = /^(userStats|mixDuels)$/;
const WORDS = /^(mashupHearts|partyNames)$/;
export const ours = (key) => [NUMBER, PACE, YES_NO, GROUP, TRIES, LIST, WORDS].some((kind) => kind.test(key));

const group = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function wellFormed(key, v) {
    if (NUMBER.test(key)) return Number.isFinite(v) && v >= 0;
    if (PACE.test(key)) return Array.isArray(v) && v.every(Number.isFinite);
    if (YES_NO.test(key)) return typeof v === 'boolean';
    if (GROUP.test(key)) return group(v) || (v === null && key === 'showdown');
    if (TRIES.test(key)) return group(v) && Array.isArray(v.tries);
    if (WORDS.test(key)) return Array.isArray(v) && v.every((x) => typeof x === 'string');
    return Array.isArray(v) && v.every(group);
}
const KIND = 'heardle-progress';
const keysOf = (storage) => Array.from({ length: storage.length }, (_, i) => storage.key(i));

/** Your progress as one line of text. Damaged entries are left out. */
export function pack(storage, app, now = new Date()) {
    const data = {};
    try {
        for (const key of keysOf(storage).filter(ours).sort()) {
            try {
                const value = JSON.parse(storage.getItem(key));
                if (wellFormed(key, value)) data[key] = value;
            } catch { /* damaged: not worth carrying over */ }
        }
    } catch { /* storage blocked */ }
    return JSON.stringify({ kind: KIND, app, v: 1, saved: now.toISOString().slice(0, 10), data });
}

/** { data, saved } from a copy of this site's, or { error } in words for the player. */
export function unpack(text, app) {
    const bad = { error: 'That isn’t a copy of your progress. Copy all of it, then try again.' };
    if (typeof text !== 'string' || text.length > 2e6) return bad;
    let copy;
    try { copy = JSON.parse(text.trim()); } catch { return bad; }
    if (copy?.kind !== KIND || !group(copy.data)) return bad;
    if (copy.app !== app) return { error: typeof copy.app === 'string' && copy.app.length < 40 ? `That copy is from ${copy.app}. It only fits there.` : bad.error };
    if (copy.v !== 1) return { error: 'That copy is from a newer version of this site. Reload and try again.' };
    const data = Object.fromEntries(Object.entries(copy.data).filter(([key, value]) => ours(key) && wellFormed(key, value)));
    if (!Object.keys(data).length) return { error: 'That copy has nothing in it.' };
    return { data, saved: typeof copy.saved === 'string' ? copy.saved.slice(0, 10) : '' };
}

/** What a copy holds, in a few short lines. */
export function summary(data) {
    const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
    const puzzles = (data.userStats ?? []).filter((g) => g.isFinished).length;
    const songs = Object.keys(data.named ?? {}).length;
    const bests = Object.keys(data).filter((k) => /Best(~|$)/.test(k) && !/^albumBests/.test(k)).length + Object.keys(data.albumBests ?? {}).length;
    return [many(puzzles, 'daily puzzle finished', 'daily puzzles finished'), many(songs, 'song named', 'songs named'), many(bests, 'best score'),
        data.prefs ? 'Your settings' : 'No settings'];
}

/** Takes away everything of ours, including the copies kept of damaged data. */
export function wipe(storage) {
    try {
        for (const key of keysOf(storage)) if (ours(key.replace(/-damaged$/, ''))) storage.removeItem(key);
        forget();
        return true;
    } catch { return false; }
}

/** Replaces your progress with a copy's. Returns false, leaving things as they were, if the device will not take it. */
export function restore(storage, data) {
    let before;
    try {
        before = Object.fromEntries(keysOf(storage).filter(ours).map((key) => [key, storage.getItem(key)]));
        for (const [key, value] of Object.entries(data)) storage.setItem(key, JSON.stringify(value));
        for (const key of Object.keys(before)) if (!(key in data)) storage.removeItem(key);
        forget();
        return true;
    } catch {
        try {
            for (const key of Object.keys(data)) if (!(key in before)) storage.removeItem(key);
            for (const [key, value] of Object.entries(before)) storage.setItem(key, value);
        } catch { /* storage blocked */ }
        return false;
    }
}
