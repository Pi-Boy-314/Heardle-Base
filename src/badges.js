// The badges on Your Songs, worked out from what is already saved, so past play counts at once.
// No Vue and no "@/", so tests can load it.
import { stats } from './record.js';
import { readSaved } from './storage.js';
import { BEST as BLIP } from './blip.js';
import { BEST as MASHUP } from './mashup.js';

const object = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

/** Albums as Your Songs counts them: more than two songs, and not the singles. */
function albumsIn(music) {
    const albums = new Map();
    for (const s of music) if (s.album !== 'Single') albums.set(s.album, [...(albums.get(s.album) ?? []), s.id]);
    return [...albums.values()].filter((ids) => ids.length > 2);
}

/** Whether a game has ever been finished a round of, by the record or by what the game saved itself. */
function played(record, key, puzzles) {
    if (key === 'daily') return puzzles.length > 0;
    if (key === 'rapid' && played(record, 'rapidHard', puzzles)) return true;
    const e = stats(record, key), last = object(readSaved(key, null));
    return !!(e.n || e.best !== undefined || e.total || e.mended || Object.keys(e.items).length || last.done || last.won || last.tries?.length >= 4);
}

/**
 * Every badge this site can earn: [{ key, icon, name, what, have, need, earned }].
 *   music      every song          named   { id: day } of the songs named
 *   userStats  the daily puzzles   streak  the longest daily winning streak
 *   record     from record.js      games   keys of the games the site has
 *   hider      from hider.js       seen    { key: day } of badges already had: those stay
 */
export function badges({ music, named = {}, userStats = [], streak = 0, record, games, hider, seen = {} }) {
    const list = [];
    const add = (key, icon, name, what, have, need) => {
        const earned = have >= need || Object.hasOwn(object(seen), key);
        list.push({ key, icon, name, what, have: earned ? need : Math.max(0, have), need, earned });
    };
    const has = (key) => games.includes(key);
    const of = (key) => stats(record, key);
    const best = (key) => of(key).best ?? 0;
    const today = (key) => { const s = object(readSaved(key, null)); return s.done && s.won && s.tries?.length === 1; };

    const songs = music.filter((s) => s.id in named).length, all = music.length;
    add('light', 'light', 'First one', 'Name a song in any game.', songs, 1);
    if (all > 10) add('ten', 'ten', 'Ten songs', 'Name 10 songs.', songs, 10);
    if (all > 50) add('fifty', 'fifty', 'Fifty songs', 'Name 50 songs.', songs, 50);
    add('half', 'half', 'Half the songs', 'Name half of all the songs.', songs, Math.ceil(all / 2));
    add('whole', 'all', 'Every song', 'Name every song.', songs, all);

    const albums = albumsIn(music).map((ids) => ({ got: ids.filter((id) => id in named).length, size: ids.length }));
    if (albums.length) {
        const closest = albums.reduce((a, b) => (b.got / b.size > a.got / a.size ? b : a));
        add('album', 'album', 'Whole album', 'Name every song on one album.', closest.got, closest.size);
    }
    if (albums.length >= 3) add('albums', 'albums', 'Three whole albums', 'Name every song on three albums.', albums.filter((a) => a.got === a.size).length, 3);

    const puzzles = (Array.isArray(userStats) ? userStats : []).filter((g) => g?.isFinished);
    const first = puzzles.some((g) => g.guessed?.length === 1 && g.guessed[0]?.isCorrect);
    add('firsttry', 'firsttry', 'First try', 'Get today’s song on your first try.', first ? 1 : 0, 1);
    add('roll', 'roll', 'On a roll', 'Win today’s song 3 times in a row.', streak, 3);
    add('week', 'week', 'Week of wins', 'Win today’s song 7 times in a row.', streak, 7);
    add('month', 'month', 'Month of wins', 'Win today’s song 30 times in a row.', streak, 30);

    if (has('rapid')) {
        add('rapid', 'rapid', 'Quick ears', 'Get 15 right in one round of Rapid.', best('rapid'), 15);
        add('nohelp', 'nohelp', 'No help', 'Get 8 right in Rapid on hard mode.', best('rapidHard'), 8);
    }
    if (has('blip')) add('blip', 'blip', 'Half a second', `Score ${BLIP * .8} of ${BLIP} points in Blip.`, best('blip'), BLIP * .8);
    if (has('mashup')) add('mashup', 'mashup', 'Two at once', `Score ${MASHUP - 2} of ${MASHUP} points in Mashup.`, best('mashup'), MASHUP - 2);
    // The first bar of a game's tries: no mistakes, or got it at once.
    const connections = object(readSaved('connections', null));
    if (has('connections')) add('perfect', 'connections', 'Perfect week', 'Solve Weekly Connections without a mistake.', of('connections').dist[0] || (connections.won && connections.guesses?.length === 4) ? 1 : 0, 1);
    if (has('cover')) add('eye', 'cover', 'Good eye', 'Get Blurry Cover on your first try.', of('cover').dist[0] || today('cover') ? 1 : 0, 1);
    if (has('ghost')) add('found', hider.symbol, 'Found it', `Find the hidden ${hider.one} 7 times.`, of('ghost').total, 7);
    if (has('glass')) {
        const { items } = of('glass');
        add('mender', 'glass', 'Mender', 'Mend a Broken Glass cover in 9 pieces and in 16.', ['9', '16'].filter((size) => items[size]).length, 2);
    }
    add('explorer', 'explorer', 'Explorer', 'Play every game once.', games.filter((key) => played(record, key, puzzles)).length, games.length);
    return list;
}

/** The keys of the badges earned since the player last looked. */
export const unseen = (list, seen) => list.filter((b) => b.earned && !Object.hasOwn(object(seen), b.key)).map((b) => b.key);
