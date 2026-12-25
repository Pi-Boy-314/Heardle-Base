// Daily Cup: a question from each of up to five games, the same for everyone each day. Every question
// is made by its own game's rules. Kept apart from the screen: no Vue and no "@/", so tests can load it.
import { choices as blipChoices, deal as blipDeal } from './blip.js';
import { BLOCKS, covers } from './cover.js';
import { deal as mashupDeal, offered } from './mashup.js';
import { newRun, nextQuestion } from './oddone.js';
import { baseTitle, randomPart, shuffled, versionGroups } from './rapid.js';
import { deck, makeQuestion } from './samesong.js';

export const ROUNDS = 5; // at most: a site with less data has fewer (needs.js)
export const RIGHT = 12, SPEED = 8, FALL = 15000; // points, and the milliseconds in which the speed points run out
export const BLUR = BLOCKS[2]; // how many blocks across the cover is
export const bestFor = (rounds) => rounds * (RIGHT + SPEED);
export const BEST = bestFor(ROUNDS);
export const NAMES = { versions: 'Original or Remix?', match: 'Same Song', oddone: 'Odd One Out', cover: 'Blurry Cover', mashup: 'Mashup', blip: 'Blip' };
const MOST = 6; // answers that fit on a screen
const SAME_SONG = 3; // which of Same Song's eight questions to be as hard as
const HARDEST = 8; // and which of Blip's ten

/**
 * The day's rounds: { kind, options: [{ id, label }], right: [id], ... }. No song comes twice, and no
 * version of a song in `secret` (today's daily song) comes at all.
 *   data: { music, released, together, friend, mashups, secret: [ids], avoid: today's Blurry Cover id,
 *           kinds: the rounds this site can ask (needs.js), all by default,
 *           everyVersion: the songs with their extra versions, for Original or Remix? }
 *   versions: the "Original or Remix?" mode (modes.js). rng(label): the day's random numbers for that part.
 */
export function makeCup(day, { music, released = {}, together, friend, mashups, secret = [], avoid, everyVersion = music, kinds = Object.keys(NAMES) }, versions, rng) {
    const hidden = new Set(music.filter((s) => secret.includes(s.id)).map((s) => baseTitle(s.title)));
    const used = new Set();
    const free = (song) => !hidden.has(baseTitle(song.title)) && !used.has(baseTitle(song.title));
    const use = (songs) => songs.forEach((song) => used.add(baseTitle(song.title)));
    const left = () => music.filter(free);
    const byId = new Map(music.map((s) => [s.id, s]));
    const titled = (songs) => songs.map((s) => ({ id: s.id, label: s.title }));

    function version() {
        const pool = everyVersion.filter(free), random = rng('versions');
        const [group] = shuffled(versionGroups(pool), random), [song] = shuffled(group, random);
        const q = versions.ask(song, 0, pool, randomPart(random), random);
        const others = q.options.filter((o) => o.id !== q.right);
        const keep = new Set([q.right, ...shuffled(others, random).slice(0, MOST - 1).map((o) => o.id)]);
        use(group);
        return { kind: 'versions', song, part: q.part, title: q.title, options: q.options.filter((o) => keep.has(o.id)), right: [q.right] };
    }
    function cover() {
        const random = rng('cover');
        const open = covers(music, released).filter((c) => c.songs.every(free));
        const [answer] = shuffled(open.filter((c) => c.id !== avoid), random);
        // Albums among albums, singles among singles, so the kind of picture gives nothing away.
        const like = shuffled(open, random).sort((a, b) => (b.album === answer.album) - (a.album === answer.album));
        const four = [answer], names = new Set([baseTitle(answer.name)]);
        for (const c of like) {
            if (four.length === 4) break;
            if (names.has(baseTitle(c.name))) continue;
            names.add(baseTitle(c.name));
            four.push(c);
        }
        use([answer, ...four.filter((c) => !c.album)].flatMap((c) => c.songs));
        return { kind: 'cover', art: answer.art, album: answer.album, reason: answer.single && `It’s the single cover of ${answer.single}`, options: shuffled(four, random).map((c) => ({ id: c.id, label: c.name })), right: [answer.id] };
    }
    function sameSong() {
        const pool = left(), [song] = deck(pool, rng('match'), undefined, 1);
        const q = makeQuestion(song, pool, SAME_SONG, released, rng('match question'));
        use(q.options.map((o) => o.song));
        const own = q.options.find((o) => o.song.id === song.id);
        return { kind: 'match', song, part: q.part, seconds: q.seconds,
            options: q.options.map((o) => ({ id: o.song.id, label: o.song.title, part: o.part })), right: [own.song.id] };
    }
    function oddOne() {
        const q = nextQuestion(newRun(), left(), { released, together, friend }, rng('oddone'));
        use(q.songs);
        return { kind: 'oddone', song: q.odd, part: randomPart(rng('oddone part')), reason: q.reason, options: titled(q.songs), right: [q.odd.id] };
    }
    function mashup() {
        const pool = left(), [mix] = mashupDeal(mashups, pool, rng('mashup'));
        const options = offered(mix.ids, pool, 0, { released, rng: (n, label) => rng(`mashup ${label}`) });
        use(options.map((o) => byId.get(o.id)));
        return { kind: 'mashup', file: mix.file, options: options.map((o) => ({ id: o.id, label: o.title })), right: [...mix.ids] };
    }
    function blip() {
        const pool = left(), [song] = blipDeal(pool, rng('blip'));
        const options = blipChoices(song, pool, HARDEST, { released, rng: (n, label) => rng(`blip ${label}`) });
        return { kind: 'blip', song, part: randomPart(rng('blip part')), options, right: [song.id] };
    }

    const make = { versions: version, oddone: oddOne, match: sameSong, cover, mashup, blip };
    // Odd One Out and Same Song take turns, when the site has both.
    const spare = day % 2 ? 'match' : 'oddone';
    const order = ['versions', day % 2 ? 'oddone' : 'match', 'cover', 'mashup', 'blip'].map((kind, i) => (i === 1 && !kinds.includes(kind) ? spare : kind))
        .filter((kind) => kinds.includes(kind));
    // The rounds with the fewest songs to choose from are made first; they are played in the order above.
    const made = {};
    for (const kind of ['versions', 'cover', ...order]) if (order.includes(kind)) made[kind] ??= make[kind]();
    return order.map((kind) => made[kind]);
}

// ---- Points ----

/** `got` of `of` answers right, `ms` after the round began. Speed counts only when all are right. */
export function points(got, of, ms) {
    const speed = got === of ? Math.round(SPEED * Math.min(1, Math.max(0, 1 - ms / FALL))) : 0;
    return Math.round(RIGHT * got / of) + speed;
}
export const total = (state) => state.rounds.reduce((sum, r) => sum + r.points, 0);
export function cupFor(score, best = BEST) {
    const share = score * 100 / best;
    return share >= 85 ? 'gold' : share >= 65 ? 'silver' : share >= 40 ? 'bronze' : '';
}
/** 'right', 'part' or 'wrong'. */
export const mark = (round) => (round.got === round.of ? 'right' : round.got ? 'part' : 'wrong');

export const shareText = (name, state, url, best = BEST) =>
    `${name} Heardle: Daily Cup 🏆 ${total(state)} / ${best}\n${state.rounds.map((r) => ({ right: '🟩', part: '🟨', wrong: '🟥' })[mark(r)]).join('')}\n${url}`;

// ---- The day's save: { day, rounds: [{ points, got, of }], at, done }. `at`: when the open round began. ----

const whole = (n) => Number.isInteger(n) && n >= 0;

/** Today's progress from whatever was saved. */
export function read(saved, day, count = ROUNDS) {
    if (saved?.day !== day || !Array.isArray(saved.rounds)) return { day, rounds: [], done: false };
    const rounds = saved.rounds.filter((r) => r && whole(r.points) && whole(r.got) && whole(r.of)).slice(0, count);
    const done = rounds.length === count;
    return { day, rounds, done, ...(!done && whole(saved.at) && { at: saved.at }) };
}
/** A round begun stays begun: its time is not started again. */
export const begin = (state, now) => (state.done || state.at !== undefined ? state : { ...state, at: now });
/** The state after the open round was answered with `got` of `of` right. */
export function close(state, got, of, now, count = ROUNDS) {
    if (state.done || state.at === undefined) return state;
    const { at, ...rest } = state, rounds = [...state.rounds, { points: points(got, of, now - at), got, of }];
    return { ...rest, rounds, done: rounds.length === count };
}
/** What the Games page says. */
export function status(saved, day, count) {
    const state = read(saved, day, count);
    return state.done ? `Got ${total(state)}` : state.rounds.length || state.at !== undefined ? 'In progress' : 'Ready today';
}
