import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACES, afterNoon, clearer, find, placeOn, placesFor, read } from '../src/ghost.js';

const names = Object.fromEntries(PLACES.filter((p) => p.game).map((p) => [p.key, p.key]));
// A small stand-in for today.js's seeded().
const random = (seed) => {
    let h = [...seed].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
    return () => ((h = (Math.imul(h, 48271) + 12345) >>> 0) / 4294967296);
};

test('at least 12 places, each with both clues', () => {
    const list = placesFor(names);
    assert.ok(list.length >= 12);
    assert.equal(new Set(list.map((p) => p.key)).size, list.length);
    for (const p of list) assert.ok(p.clue && clearer(p, names));
});

test('a site without a game never hides it there', () => {
    const { duel, ...rest } = names;
    assert.ok(!placesFor(rest).some((p) => p.key === 'duel'));
});

test('one place a day: never twice running, every place each run', () => {
    const list = placesFor(names);
    let last;
    for (let day = 0; day < 3000; day++) {
        const place = placeOn(day, list, random);
        assert.notEqual(place, last);
        assert.equal(placeOn(day, list, random), place);
        last = place;
    }
    assert.equal(new Set(list.map((_, i) => placeOn(list.length * 7 + i, list, random))).size, list.length);
});

test('finding counts once a day and carries over', () => {
    const one = find(null, 5);
    assert.deepEqual(one, { day: 5, found: true, total: 1 });
    assert.deepEqual(find(one, 5), one);
    assert.deepEqual(read(one, 6), { day: 6, found: false, total: 1 });
    assert.equal(find(one, 9).total, 2);
});

test('the clearer clue waits for noon', () => {
    assert.equal(afterNoon(new Date(2026, 0, 1, 11, 59)), false);
    assert.equal(afterNoon(new Date(2026, 0, 1, 12, 0)), true);
});
