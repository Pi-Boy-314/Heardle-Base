// Year in Review: when it is shown, and the facts it can truly tell from what this phone has saved.
// Pure functions; anything saved may be missing or damaged.

/** The year being looked back on: from December 15 to January 31 (local time), otherwise null. */
export function reviewYear(now = new Date()) {
    const m = now.getMonth();
    return m === 11 && now.getDate() >= 15 ? now.getFullYear() : m === 0 ? now.getFullYear() - 1 : null;
}

export const SHORT = 5; // fewer puzzles than this gets the short version

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BESTS = [
    ['rapidBest', 'Rapid', 'right'], ['rapidHardBest', 'Rapid, hard mode', 'right'], ['versionsBest', 'Original or Remix?', 'right'],
    ['duelBest', 'duel', 'in a row'], ['timelineBest', 'Timeline', 'placed'], ['blipBest', 'Blip', 'points'],
    ['oddoneBest', 'Odd One Out', 'right'], ['mashupBest', 'Mashup', 'points'], ['matchBest', 'Same Song', 'right'],
    ['dropBest', 'Call the Drop', 'points'],
];

const object = (x) => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const count = (x) => Number.isInteger(x) && x > 0 ? x : 0;

/** Finished daily puzzles, oldest first, one per day. `dayOne` is the calendar date of puzzle 0. */
function finished(stats, { dayOne, songs, tries }) {
    const known = new Set(songs.map((s) => s.id)), start = Date.parse(dayOne), days = new Map();
    for (const g of Array.isArray(stats) ? stats : []) {
        if (!g?.isFinished || !Number.isInteger(g.id) || g.id < 0 || !Array.isArray(g.guessed)) continue;
        const n = g.guessed.length, last = g.guessed[n - 1], date = new Date(start + g.id * 86400000);
        if (!n || n > tries || !last || Number.isNaN(date.getTime())) continue;
        const won = !!last.isCorrect, song = [g.song, won && last['equal-to']?.id].find((id) => known.has(id));
        days.set(g.id, { day: g.id, year: date.getUTCFullYear(), month: date.getUTCMonth(), won, tries: n, song });
    }
    return [...days.values()].sort((a, b) => a.day - b.day);
}

/**
 * saved: { userStats, named, albumBests, ghost, rapidBest, ... } exactly as read from storage.
 * game: { year, songs: music.json, dayOne: 'YYYY-MM-DD', tries: 6, secret: today's song while unfinished, duel: its name, hidden: 'Ghosts' or who else hides }
 */
export function review(saved, game) {
    const { year, songs, secret, duel, tries = 6 } = game;
    const all = finished(saved?.userStats, { ...game, tries });
    const games = all.filter((g) => g.year === year), solved = games.filter((g) => g.won);
    const byId = new Map(songs.map((s) => [s.id, s]));
    const shown = (g) => g.song && g.song !== secret;

    let run = 0, streak = 0;
    const spread = Array(tries + 1).fill(0), months = MONTHS.map((name) => ({ name, played: 0, solved: 0 }));
    for (const g of games) {
        run = g.won ? run + 1 : 0;
        streak = Math.max(streak, run);
        spread[g.won ? g.tries - 1 : tries]++;
        months[g.month].played++;
        months[g.month].solved += g.won;
    }
    const most = Math.max(...spread.slice(0, tries));
    // Ties go to the later month.
    const best = months.filter((m) => m.played).length > 1 && solved.length
        ? months.reduce((a, b) => b.solved && b.solved >= a.solved ? b : a) : null;

    const named = new Set([...Object.keys(object(saved?.named)), ...all.filter((g) => g.won).map((g) => g.song)].filter((id) => byId.has(id)));

    const bests = BESTS.flatMap(([key, name, unit]) => {
        const n = count(saved?.[key]), label = key === 'duelBest' ? duel : name;
        return n && label ? [{ name: label, value: `${n} ${n === 1 && unit === 'points' ? 'point' : unit}` }] : [];
    });
    const albums = Object.values(object(saved?.albumBests)).filter((ms) => ms > 0).length;
    if (albums) bests.push({ name: 'Album Speedrun', value: `${albums} ${albums === 1 ? 'record' : 'records'}` });
    const ghosts = count(saved?.ghost?.total); // Ghost Hunt saves { day, found (today), total }
    if (ghosts) bests.push({ name: `${game.hidden ?? 'Ghosts'} found`, value: String(ghosts) });

    const beat = games.findLast((g) => !g.won && shown(g));
    return {
        year, played: games.length, solved: solved.length, streak, spread,
        common: most ? spread.slice(0, tries).flatMap((n, i) => n === most ? [i + 1] : []) : [],
        // Latest first; a song that came round twice is listed once.
        firsts: [...new Set(solved.filter((g) => g.tries === 1 && shown(g)).reverse().map((g) => g.song))].map((id) => byId.get(id)),
        month: best,
        beat: beat ? byId.get(beat.song) : null,
        named: named.size, songs: songs.length, bests,
    };
}

const list = (items) => items.length < 3 ? items.join(' or ') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`;

/** "Most often it took you 3 tries." */
export const often = (common) => !common.length ? '' : `Most often it took you ${list(common)} ${common.length === 1 && common[0] === 1 ? 'try' : 'tries'}.`;

/** One line that fits the numbers. */
export function praise({ year, played, solved }) {
    if (!played) return `No finished puzzles from ${year} are saved on this phone.`;
    if (played < SHORT) return 'A few puzzles in, and a good start.';
    if (solved === played) return 'You solved every puzzle you finished.';
    if (played > 182) return 'You were here more days than not.';
    if (solved / played >= .8) return 'You solved nearly all of them.';
    if (solved / played >= .5) return 'You solved more than you missed.';
    return 'Some hard ones, and you kept coming back.';
}

export function shareText({ year, played, streak, named, songs }, name, url) {
    const parts = [
        played && `${played} ${played === 1 ? 'puzzle' : 'puzzles'}`,
        streak > 1 && `best streak ${streak}`,
        named && `${named} of ${songs} songs named`,
    ].filter(Boolean);
    return `My ${year} with ${name} Heardle: ${parts.join(', ')}\n${url}`;
}
