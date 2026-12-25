import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MATCHES, begin, draw, pick, ratings, record, top, valid } from '../src/mixduel.js';

const songs = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}` }));
const mashups = Array.from({ length: 20 }, (_, i) => ({ ids: [`s${2 * i}`, `s${2 * i + 1}`], file: `m${i}` }));

test('eleven different mashups, and songs apart while there are enough', () => {
    const files = draw(mashups, songs);
    assert.equal(files.length, MATCHES + 1);
    assert.equal(new Set(files).size, files.length);
    const shared = mashups.map((m, i) => ({ ...m, ids: ['s0', `s${i + 1}`] })); // every one has the same song
    assert.equal(new Set(draw(shared, songs)).size, MATCHES + 1);
});

test('the winner keeps its side, and ten duels make a champion', () => {
    let duel = begin(draw(mashups, songs));
    const seen = [...duel.sides];
    for (let i = 0; i < MATCHES; i++) {
        assert.ok(!duel.champion);
        const won = duel.sides[1];
        duel = pick(duel, won);
        if (!duel.champion) {
            assert.equal(duel.sides[1], won);
            assert.ok(!seen.includes(duel.sides[0]));
            seen.push(duel.sides[0]);
        }
    }
    assert.equal(duel.champion, duel.sides[1]);
    assert.equal(seen.length, MATCHES + 1);
});

test('choices kept as pairs, rated, and a top list only after ten', () => {
    let list = [];
    for (let i = 0; i < 9; i++) list = record(list, ['a', `x${i}`], 'a', i);
    assert.deepEqual(list[0], { a: 'a', b: 'x0', won: 'a', at: 0 });
    assert.deepEqual(top(list, ['a']), []);
    list = record(list, ['b', 'c'], 'c', 9);
    assert.deepEqual(top(list, ['b', 'c', 'a', 'x1', 'never']), ['a', 'c']);
    assert.deepEqual(top(list, ['c']), ['c']); // one with today's song is simply not among them
    const rated = ratings(list);
    assert.ok(rated.get('a').rating > rated.get('c').rating);
    assert.equal(rated.get('a').duels, 9);
    assert.deepEqual(valid([null, { a: 'a', b: 'b', won: 'z' }, 'no']), []);
    assert.deepEqual(valid('damaged'), []);
});

test('with fewer mashups the champion comes sooner', () => {
    let duel = begin(draw(mashups.slice(0, 4), songs));
    for (let i = 0; i < 3; i++) duel = pick(duel, duel.sides[0]);
    assert.ok(duel.champion);
});
