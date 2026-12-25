import assert from 'node:assert/strict';
import test from 'node:test';
import { makeCup } from '../src/cup.js';
import { can, cupKinds } from '../src/needs.js';
import { mainSongs } from '../src/rapid.js';
import { demo } from './data.mjs';

const every = demo('music'), extras = demo('extras'), audio = demo('game-audio');
const full = {
    music: mainSongs(every), everyVersion: every, puzzles: demo('connections'), friend: undefined, day: 0, sound: demo('audio'),
    albums: extras.albums, together: extras.together, released: extras.released,
    stems: audio.stems, drops: audio.drops, mashups: audio.mashups,
};
const none = { music: [], everyVersion: [], puzzles: [], day: 0, sound: {}, albums: [], together: [], released: {}, stems: [], drops: [], mashups: [] };
const GAMES = ['daily', 'cup', 'rapid', 'backwards', 'speedrun', 'versions', 'duel', 'cover', 'stems', 'connections', 'ghost', 'timeline', 'blip', 'oddone', 'mashup', 'match', 'drop', 'pairs', 'party', 'glass', 'showdown', 'shelfmix', 'boss', 'albumnight', 'misses', 'mixduel', 'mixday', 'releaseday'];

test('a new site, with no songs, has no games and breaks nothing', () => {
    assert.deepEqual(GAMES.filter((key) => can(key, none)), []);
    assert.deepEqual(cupKinds(none), []);
    assert.ok(can('songs', none), 'a game with no rule is always on');
});

test('the made-up artist has every game but the two-artist one', () => {
    assert.deepEqual(GAMES.filter((key) => !can(key, full)), ['duel']);
    assert.ok(can('duel', { ...full, friend: 'Another Singer' }));
});

test('a few singles and no extra audio: only the games that can be played', () => {
    const music = Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}`, album: 'Single', art: `art${i}` }));
    const few = { ...none, music, everyVersion: music };
    assert.deepEqual(GAMES.filter((key) => can(key, few)), ['daily', 'rapid', 'backwards', 'cover', 'ghost', 'match', 'pairs', 'party', 'glass']);
});

test('Daily Cup asks only the rounds it can, and is off with fewer than three', () => {
    const data = { ...full, mashups: [] };
    assert.ok(!cupKinds(data).includes('mashup') && can('cup', data));
    let seed = 1;
    const rng = () => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const versions = { ask: (song) => ({ part: 1, title: song.title, right: song.id, options: [{ id: song.id, label: song.title }, { id: 'other', label: 'Other' }] }) };
    for (const day of [1, 2]) {
        const rounds = makeCup(day, { ...data, secret: [data.music[0].id], kinds: cupKinds(data) }, versions, rng);
        assert.equal(rounds.length, 4);
        assert.ok(rounds.every((r) => r.right.length === 1));
    }
});

test('a site can do without a game', () => {
    assert.ok(can('ghost', full) && !can('ghost', { ...full, leaveOut: ['ghost'] }));
    assert.ok(!cupKinds({ ...full, leaveOut: ['blip'] }).includes('blip'));
});

test('the newer games wait for enough material', () => {
    const songs = (n) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, title: `Song ${i}`, album: 'One' }));
    const data = (n, mashups = 0) => ({ ...none, music: songs(n), albums: [{ name: 'One', songs: songs(n).map((s) => s.id) }],
        sound: Object.fromEntries(songs(n).map((s) => [s.id, 'x'])), mashups: Array(mashups).fill({}) });
    for (const [key, least] of [['albumnight', 5], ['boss', 8], ['misses', 10]]) assert.deepEqual([can(key, data(least - 1)), can(key, data(least))], [false, true], key);
    for (const [key, least] of [['mixday', 7], ['mixduel', 12]]) assert.deepEqual([can(key, data(0, least - 1)), can(key, data(0, least))], [false, true], key);
});
