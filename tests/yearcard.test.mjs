import test from 'node:test';
import assert from 'node:assert/strict';
import { daysPlayed, numbers, topAlbums } from '../src/yearcard.js';

const song = (id, album) => ({ id, album, title: id });
const music = [song('a', 'One'), song('b', 'One'), song('c', 'Two'), song('d', 'Two'), song('e', 'Two'), song('f', 'Single')];

test('days of the year, from puzzles and other games, each once', () => {
    const userStats = [{ isFinished: true, id: 0 }, { isFinished: true, id: 1 }, { isFinished: false, id: 2 }, { isFinished: true, id: 400 }, null];
    assert.equal(daysPlayed(2026, { dayOne: '2026-01-14', userStats, ranges: [[1, 3]] }), 4);
    assert.equal(daysPlayed(2026, { dayOne: '2026-01-14' }), 0);
    assert.equal(daysPlayed(2027, { dayOne: '2026-01-14', userStats }), 1);
});

test('albums with named songs, the best known first, singles left out', () => {
    const named = { a: 1, c: 1, d: 1, f: 1 };
    assert.deepEqual(topAlbums(music, named).map((a) => [a.name, a.got]), [['Two', 2], ['One', 1]]);
    assert.deepEqual(topAlbums(music, {}), []);
});

test('no zeros and no streak of one', () => {
    assert.deepEqual(numbers({ days: 1, streak: 1, named: 0 }), [[1, 'day played']]);
    assert.equal(numbers({ days: 3, streak: 3, named: 3 }).length, 3);
    assert.deepEqual(numbers({ days: 0, streak: 0, named: 0 }), []);
});
