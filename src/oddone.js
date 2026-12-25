// Odd One Out rules: four titles, three share something and one doesn't. Pure: all song data is passed in.
// `data` is { released: { id: 'YYYY-MM-DD' }, together: [ids], friend: 'name of who those songs are with',
//   lean: optional, puts a shuffled list in the order to take from (favoring newer songs) }.
import { baseTitle, shuffled } from './rapid.js';

export const LIVES = 3;
export const GAP = 8; // a song rests this many questions before it comes back
export const KINDS = ['album', 'year', 'remix', 'together', 'letter', 'color', 'oneword', 'hidden'];
const WORDPLAY = KINDS.slice(4);

const COLOR = /\b(red|orange|yellow|green|blue|indigo|violet|purple|pink|gold|golden|silver|black|white|gr[ae]y|colou?r(ed|s)?)\b/i;
/** Little words that can sit inside a longer one. */
export const HIDDEN = ['one', 'day', 'her', 'ear', 'our', 'low', 'hat', 'all', 'and', 'ice'];

const words = (title) => title.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
const bare = (title) => title.replace(/(?!^)\s*[([].*$/, ''); // the title without "(… Remix)"; "(Yellow)" stays whole
const letter = (title) => title.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase();
const year = (song, data) => data.released?.[song.id]?.slice(0, 4);
const isRemix = (title) => /\bremix\b/i.test(title);
const isVersion = (title) => /remix|version|\bmix\b|\bv\d\b/i.test(title);
const withFriend = (song, data) => !!data.together?.includes(song.id)
    || (!!data.friend && song.title.toLowerCase().includes(data.friend.toLowerCase()));
const hides = (title, w) => words(title).some((word) => word !== w && word.includes(w));

/** What a player might sort by: one value per song, or a yes or no. */
const VALUED = [(s) => s.album, year, (s) => letter(s.title)];
const YESNO = [
    (s) => isRemix(s.title),
    (s) => COLOR.test(s.title),
    (s) => words(bare(s.title)).length === 1,
    withFriend,
];

/** True when no simple trait points at any song but `four[odd]`. */
export function defensible(four, odd, data) {
    const alone = (marks) => { // the song that stands alone when the split is three to one, else -1
        const at = marks.findIndex((m) => marks.filter((x) => x === m).length === 1);
        return at >= 0 && new Set(marks).size === 2 ? at : -1;
    };
    return [...VALUED, ...YESNO].every((of) => {
        const at = alone(four.map((s) => of(s, data)));
        return at < 0 || at === odd;
    }) && HIDDEN.every((w) => {
        const has = four.map((s) => hides(s.title, w));
        return has.filter(Boolean).length !== 3 || !has[odd];
    });
}

/** The groups of one kind: who is in, who is clearly out, and the sentence that explains it. */
export function groups(kind, songs, data) {
    const make = (inside, outside, reason) => ({ kind, reason, inside: songs.filter(inside), outside: songs.filter(outside) });
    const each = (of) => [...new Set(songs.map(of).filter(Boolean))];
    if (kind === 'album') return each((s) => s.album !== 'Single' && s.album)
        .map((a) => make((s) => s.album === a, (s) => s.album !== a, `The other three are on ${a}`));
    if (kind === 'year') return each((s) => year(s, data))
        .map((y) => make((s) => year(s, data) === y, (s) => year(s, data) && year(s, data) !== y, `The other three came out in ${y}`));
    if (kind === 'remix') return [make((s) => isRemix(s.title), (s) => !isVersion(s.title), 'The other three are remixes')];
    if (kind === 'together') return data.friend
        ? [make((s) => withFriend(s, data), (s) => !withFriend(s, data), `The other three are with ${data.friend}`)] : [];
    if (kind === 'letter') return each((s) => letter(s.title))
        .map((l) => make((s) => letter(s.title) === l, (s) => letter(s.title) !== l, `The other three start with ${l}`));
    if (kind === 'color') return [make((s) => COLOR.test(s.title), (s) => !COLOR.test(s.title), 'The other three have a color in the title')];
    // Brackets would leave "one word" open to argument, so these titles have none (a whole title in brackets is fine).
    const plain = (s) => bare(s.title) === s.title && !/[([].*[([]/.test(s.title);
    if (kind === 'oneword') return [make((s) => plain(s) && words(s.title).length === 1,
        (s) => plain(s) && words(s.title).length > 1, 'The other three are one word')];
    return HIDDEN.map((w) => make((s) => hides(s.title, w), (s) => !words(s.title).some((x) => x.includes(w)),
        `The other three hide the word “${w}”`));
}

/** The kinds to try for question number `n` (from 0), easiest first: albums, versions, then years (a guess), then wordplay. */
export function tier(n) {
    if (n < 3) return ['album'];
    if (n < 6) return ['remix', 'together'];
    if (n < 9) return ['year'];
    return WORDPLAY;
}

export const newRun = () => ({ asked: [], score: 0, lives: LIVES });
export const isOver = (run) => run.lives <= 0;

function build(kind, songs, data, run, gap, random) {
    const resting = new Set(run.asked.slice(Math.max(0, run.asked.length - gap)).flatMap((q) => q.songs.map((s) => s.id)));
    const seen = new Set(run.asked.map((q) => q.group));
    const last = run.asked.at(-1)?.reason;
    const list = shuffled(groups(kind, songs.filter((s) => !resting.has(s.id)), data), random);
    list.sort((a, b) => (a.reason === last) - (b.reason === last));
    for (const g of list) {
        if (g.inside.length < 3 || !g.outside.length) continue;
        for (let go = 0; go < 60; go++) {
            const three = (data.lean ? data.lean(shuffled(g.inside, random)) : shuffled(g.inside, random)).slice(0, 3);
            const odd = data.lean ? data.lean(g.outside)[0] : g.outside[Math.floor(random() * g.outside.length)];
            const group = three.map((s) => s.id).sort().join();
            if (seen.has(group)) continue;
            const four = shuffled([...three, odd], random);
            if (new Set(four.map((s) => baseTitle(s.title))).size < 4) continue;
            if (defensible(four, four.indexOf(odd), data)) return { kind, songs: four, odd, group, reason: g.reason };
        }
    }
    return null;
}

/** The next question. Falls back to other kinds, and only then lets songs come back sooner. */
export function nextQuestion(run, songs, data, random = Math.random) {
    const last = run.asked.at(-1)?.kind;
    const first = shuffled(tier(run.asked.length), random).sort((a, b) => (a === last) - (b === last));
    // The first six never fall back to years or wordplay.
    const fallback = run.asked.length < 6 ? ['album', 'remix', 'together'] : KINDS;
    const rest = shuffled(fallback.filter((k) => !first.includes(k)), random);
    for (const gap of [GAP, GAP / 2, 0]) {
        for (const kind of [...first, ...rest]) {
            const q = build(kind, songs, data, run, gap, random);
            if (q) return q;
        }
    }
    return null;
}

/**
 * A run's questions one at a time, each with its `number`, made from the full list whatever is answered.
 * One with a song in `out` is passed over, so all the others stay as they are. `rng(...label)`: challenge runs.
 */
export function sequence(songs, data, out, rng) {
    let made = newRun();
    return () => {
        for (;;) {
            const number = made.asked.length, q = nextQuestion(made, songs, data, rng(number, 'question'));
            if (!q) return null;
            made = answer(made, q, q.odd.id);
            if (q.songs.every((song) => !out.has(song.id))) return { ...q, number };
        }
    };
}

/** The run after `id` was tapped on `question`. `extra` is kept with the question, for the end list. */
export function answer(run, question, id, extra) {
    const right = id === question.odd.id;
    return { asked: [...run.asked, { ...question, ...extra, right }], score: run.score + right, lives: run.lives - !right };
}
