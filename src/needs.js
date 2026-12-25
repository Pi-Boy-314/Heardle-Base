// What each game needs before it can be played. A game whose rule fails is left off the site.
// Pure: the song data is passed in (catalogue.js gathers it), so tests can load this.
import { nights } from './albumnight.js';
import { bosses } from './boss.js';
import { covers } from './cover.js';
import { newRun, answer, nextQuestion } from './oddone.js';
import { baseTitle, versionGroups } from './rapid.js';
import { inPlay } from './stems.js';

const titles = (music) => new Set(music.map((s) => baseTitle(s.title))).size;
const releaseDays = ({ music, released }) => new Set(music.map((s) => released[s.id]).filter(Boolean)).size;

/** Can Odd One Out ask this many questions in a row? It depends on albums, years and titles together. */
function oddQuestions(data, many = 12) {
    let seed = 0, run = newRun();
    const random = () => (seed = (seed * 48271 + 11) % 2147483647) / 2147483647;
    for (let n = 0; n < many; n++) {
        const q = nextQuestion(run, data.music, data, random);
        if (!q) return false;
        run = answer(run, q, q.odd.id);
    }
    return true;
}

/** One rule per game, by its key in games.js. A game with no rule is always on. */
const RULES = {
    daily: (d) => d.music.length > 0,
    // Not a game of its own: the card for a song on the day it comes out, with First Listen.
    releaseday: (d) => d.music.some((s) => d.released[s.id] && d.sound[s.id]),
    backwards: (d) => d.music.length > 0,
    ghost: (d) => d.music.length > 0,
    rapid: (d) => titles(d.music) >= 8,
    party: (d) => titles(d.music) >= 8,
    match: (d) => titles(d.music) >= 8,
    blip: (d) => titles(d.music) >= 10,
    pairs: (d) => titles(d.music) >= 6,
    showdown: (d) => d.music.length >= 16,
    boss: (d) => bosses(d.albums, d.music, d.sound).length > 0,
    albumnight: (d) => nights(d.albums, d.music, d.sound).length > 0,
    misses: (d) => d.music.length >= 10,
    mixduel: (d) => d.mashups.length >= 12,
    // Not a game of its own: the card on the games page and the shelf.
    mixday: (d) => d.mashups.length >= 7,
    speedrun: (d) => d.albums.some((a) => a.songs.length >= 5),
    versions: (d) => versionGroups(d.everyVersion).length >= 4,
    duel: (d) => !!d.friend,
    cover: (d) => covers(d.music, d.released).length >= 4,
    glass: (d) => d.music.some((s) => s.art),
    // Three, so that today's daily song can always be stepped around.
    stems: (d) => inPlay(d.stems, d.day).length >= 3,
    drop: (d) => d.drops.length >= 5,
    mashup: (d) => d.mashups.length >= 8 && titles(d.music) >= 6,
    shelfmix: (d) => d.mashups.length > 0,
    connections: (d) => d.puzzles.length > 0,
    timeline: (d) => releaseDays(d) >= 8,
    oddone: (d) => titles(d.music) >= 8 && oddQuestions(d),
    cup: (d) => cupKinds(d).length >= 3,
};

// Daily Cup hides today's song and never repeats one, so each of its rounds asks for a little more than the bare game.
const CUP = {
    versions: (d) => versionGroups(d.everyVersion).length >= 2,
    match: (d) => titles(d.music) >= 12,
    oddone: (d) => titles(d.music) >= 16 && oddQuestions(d),
    cover: (d) => covers(d.music, d.released).length >= 6,
    mashup: (d) => d.mashups.length >= 4 && titles(d.music) >= 8,
    blip: (d) => titles(d.music) >= 12,
};

/** `leaveOut` holds the games this site does without ("leave-out" in settings.json). */
export const can = (key, data) => !data.leaveOut?.includes(key) && (RULES[key]?.(data) ?? true);
/** The kinds of round Daily Cup can ask with this much data. */
export const cupKinds = (data) => Object.keys(CUP).filter((kind) => !data.leaveOut?.includes(kind) && CUP[kind](data));
