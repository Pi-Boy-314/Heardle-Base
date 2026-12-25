// What has been played, for the Stats dialog: counts and sums for each game, never a log of rounds.
//   { since, days: [[first, last]], games: { key: entry } }
// Bests are also kept by the games under their own keys. Those are read each time and never copied, so
// nothing from before this record existed is lost. No Vue and no "@/", so tests can load it.
import { readSaved, writeSaved } from './storage.js';
import { MISTAKES } from './tries.js';
import { TRIES as COVER } from './cover.js';
import { TRIES as STEMS } from './stems.js';

/** How each game counts. `old` is the game's own key for its best; `low` means fewer is better. */
export const KINDS = {
    backwards: { kind: 'daily', tries: 4 }, cover: { kind: 'daily', tries: COVER }, stems: { kind: 'daily', tries: STEMS },
    connections: { kind: 'weekly', tries: MISTAKES },
    rapid: { kind: 'score', old: 'rapidBest' }, rapidHard: { kind: 'score', old: 'rapidHardBest' },
    versions: { kind: 'score', old: 'versionsBest' }, duel: { kind: 'score', old: 'duelBest' },
    timeline: { kind: 'score', old: 'timelineBest' }, blip: { kind: 'score', old: 'blipBest' },
    oddone: { kind: 'score', old: 'oddoneBest' }, mashup: { kind: 'score', old: 'mashupBest' },
    match: { kind: 'score', old: 'matchBest' }, drop: { kind: 'score', old: 'dropBest' },
    pairs: { kind: 'score', old: 'pairsBest', low: true },
    speedrun: { kind: 'time', old: 'albumBests' }, glass: { kind: 'time', old: 'glassBest' },
    showdown: { kind: 'showdown' }, ghost: { kind: 'found' },
    party: { kind: 'played' }, // only that it was: the points are the room's
    cup: { kind: 'score' }, // out of 100, one a day
};
/** A game that isn't listed here yet counts as one with a score. */
export const kindOf = (key) => KINDS[key] ?? { kind: 'score' };

const LAST = 20;
const object = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const list = (x) => (Array.isArray(x) ? x : []);
const num = (x) => Number.isFinite(x) && x >= 0;
const count = (x) => (Number.isInteger(x) && x > 0 ? x : 0);
const better = (a, b, low) => (!num(a) ? b : !num(b) ? a : low ? Math.min(a, b) : Math.max(a, b));
/** A best from a game's own key: 0 there means none yet. */
const positive = (x) => (num(x) && x > 0 ? x : undefined);

function entry(raw) {
    const e = object(raw), items = {};
    for (const [name, value] of Object.entries(object(e.items))) {
        const item = object(value);
        items[name] = { n: count(item.n), best: positive(item.best) };
    }
    return {
        n: count(e.n), c: count(e.c), own: count(e.own), sum: num(e.sum) ? e.sum : 0, best: num(e.best) ? e.best : undefined,
        last: list(e.last).filter(num).slice(-LAST), won: count(e.won), run: count(e.run), max: count(e.max),
        day: Number.isInteger(e.day) ? e.day : undefined, dist: list(e.dist).map(count), items,
    };
}

/** Whatever was saved, made safe to use. */
export function clean(raw) {
    const r = object(raw), games = {};
    for (const [key, value] of Object.entries(object(r.games))) games[key] = entry(value);
    return {
        since: /^\d{4}-\d\d-\d\d$/.test(r.since) ? r.since : undefined,
        days: list(r.days).filter((d) => Array.isArray(d) && Number.isInteger(d[0]) && Number.isInteger(d[1]) && d[0] <= d[1]),
        games,
    };
}

const covered = (days, day) => days.some(([a, b]) => day >= a && day <= b);
function addDay(days, day) {
    if (!Number.isInteger(day) || covered(days, day)) return;
    const end = days.at(-1);
    if (end && end[1] + 1 === day) end[1] = day;
    else days.push([day, day]);
}

/**
 * One finished round, added to `record` (which is changed and returned).
 * result: { score, won, tries, seconds, album, size, own }. `own` marks a round with the player's own choice
 * of songs: it is a round, but not part of best or average. now: { day, week }.
 */
export function add(record, key, result = {}, now = {}) {
    const { kind, tries, low } = kindOf(key);
    const e = record.games[key] ?? entry();
    const { score, won, seconds, own } = result;
    if (kind === 'daily' || kind === 'weekly' || kind === 'found') {
        // Once a day (or week): a reload or a second call changes nothing.
        const when = kind === 'weekly' ? now.week : now.day;
        if (!Number.isInteger(when) || (e.day !== undefined && when <= e.day)) return record;
        // A missed day does not end a puzzle's streak, only a loss does. Finding has no loss, so there a missed day does.
        e.run = kind === 'found' ? (e.day === when - 1 ? e.run + 1 : 1) : won ? e.run + 1 : 0;
        e.max = Math.max(e.max, e.run);
        e.day = when;
        if (kind !== 'found') {
            const at = !won ? tries : Math.max(0, Math.min(tries - 1, (result.tries ?? 1) - (kind === 'daily' ? 1 : 0)));
            e.dist = Array.from({ length: tries + 1 }, (_, i) => (e.dist[i] ?? 0) + (i === at ? 1 : 0));
            if (won) e.won++;
        }
    } else if (kind === 'time') {
        const name = String((key === 'glass' ? result.size : result.album) ?? '');
        if (!name) return record;
        const item = e.items[name] ?? { n: 0 };
        const value = key === 'glass' ? score : num(seconds) ? Math.round(seconds * 1000) : undefined;
        item.n++;
        if (!own) item.best = better(item.best, positive(value), true);
        e.items[name] = item;
    } else if (kind === 'score' && !own && num(score)) {
        e.c++;
        e.sum += score;
        e.best = better(e.best, score, low);
        e.last = [...e.last, score].slice(-LAST);
    }
    e.n++;
    if (own) e.own++;
    record.games[key] = e;
    addDay(record.days, now.day);
    return record;
}

/** Today's daily games that are already finished. Their state is gone tomorrow, so it is counted when seen. */
function sync(record, now) {
    for (const key of ['backwards', 'cover', 'stems']) {
        const s = object(readSaved(key, null)), tries = list(s.tries).length;
        const done = key === 'backwards' ? s.won || tries >= KINDS.backwards.tries : s.done;
        if (s.day === now.day && tries && done) add(record, key, { won: !!s.won, tries }, now);
    }
    const c = object(readSaved('connections', null));
    if (c.week === now.week && c.done) {
        // Its mistakes need the puzzle to count: the guesses that found nothing are all but the groups found.
        add(record, 'connections', { won: !!c.won, tries: list(c.guesses).length - list(c.found).length }, now);
    }
    const g = object(readSaved('ghost', null));
    if (g.day === now.day && g.found) add(record, 'ghost', {}, now);
    return record;
}

/** The record as it stands, saved if anything in it is new. now: { day, week, date: 'YYYY-MM-DD' } */
export function load(now) {
    const saved = readSaved('record', null), record = clean(saved);
    record.since ??= now.date;
    sync(record, now);
    if (JSON.stringify(record) !== JSON.stringify(saved)) writeSaved('record', record);
    return record;
}

/** Call once when a round ends. */
export function finish(key, result, now) {
    const record = add(load(now), key, result, now);
    writeSaved('record', record);
    return record;
}

/** One game's numbers, with the bests it has saved itself. */
export function stats(record, key) {
    const { kind, old, low, tries } = kindOf(key);
    const e = entry(record.games[key]);
    if (kind === 'daily' || kind === 'weekly') e.dist = Array.from({ length: tries + 1 }, (_, i) => e.dist[i] ?? 0);
    else if (kind === 'score') {
        if (old) e.best = better(e.best, positive(readSaved(old, 0)), low);
    } else if (kind === 'time') {
        for (const [name, value] of Object.entries(object(readSaved(old, null)))) {
            if (!positive(value)) continue;
            const item = e.items[name] ?? { n: 0 };
            e.items[name] = { ...item, best: better(item.best, value, true) };
        }
        if (key === 'glass') e.mended = Object.keys(object(readSaved('glassDone', null))).length;
    } else if (kind === 'showdown') {
        e.wins = Object.entries(object(readSaved('showdownWins', null))).filter(([, n]) => count(n)).sort((a, b) => b[1] - a[1]);
        e.lastWon = object(readSaved('showdownLast', null));
        // The winners' counts go back further than this record does.
        e.n = Math.max(e.n, e.wins.reduce((sum, [, n]) => sum + n, 0), e.lastWon.id ? 1 : 0);
    } else if (kind === 'found') {
        e.total = Math.max(count(object(readSaved('ghost', null)).total), e.n);
    }
    return e;
}

/** A found streak is only still running if yesterday or today was found. */
export const running = (e, day) => (e.day >= day - 1 ? e.run : 0);

/** Rounds and days across every game. `puzzles` are the ids of the finished daily puzzles. */
export function totals(record, puzzles) {
    let rounds = puzzles.length;
    for (const key of new Set([...Object.keys(record.games), 'showdown'])) if (kindOf(key).kind !== 'found') rounds += stats(record, key).n;
    const inRecord = record.days.reduce((sum, [a, b]) => sum + b - a + 1, 0);
    return { rounds, days: inRecord + new Set(puzzles.filter((id) => !covered(record.days, id))).size };
}

/** "December 23", with the year once it is no longer this one. */
export function sinceText(since, today = new Date()) {
    const [y, m, d] = since.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(y === today.getFullYear() ? {} : { year: 'numeric' }) });
}
