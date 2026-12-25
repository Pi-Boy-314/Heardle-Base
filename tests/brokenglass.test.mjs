import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock, covers, distinct, pickCover, placed, shuffle, swap, wakes } from '../src/brokenglass.js';

const song = (id, art, album = 'A') => ({ id, title: id, album, art: `https://x/${art}/250x250-0.jpg` });

test('one cover per picture, named for the album or the lone song', () => {
    const list = covers([song('a', 1), song('b', 1), song('c', 2, 'C')]);
    assert.deepEqual(list.map((c) => c.name), ['A', 'c']);
    assert.match(list[0].key, /500x500/);
});

test('mended covers wait until all are done', () => {
    const list = [{ key: 'a' }, { key: 'b' }];
    assert.equal(pickCover(list, { a: 3 }).key, 'b');
    assert.equal(pickCover(list, { a: 3, b: 4 }, Math.random, 'a').key, 'b');
});

test('a shuffle has no piece in place', () => {
    for (let i = 0; i < 200; i++) assert.equal(placed(shuffle(i % 2 ? 9 : 16)), 0);
});

test('pieces in place stay, and any start can be finished', () => {
    assert.equal(swap([0, 2, 1], 0, 1), null);
    assert.equal(swap([0, 2, 1], 1, 1), null);
    let order = shuffle(16), swaps = 0;
    for (let slot = 0; slot < 16; slot++) {
        if (order[slot] === slot) continue;
        order = swap(order, slot, order.indexOf(slot));
        swaps++;
    }
    assert.equal(placed(order), 16);
    assert.ok(swaps < 16);
});

test('covers with pieces that look alike are turned away', () => {
    const flat = new Uint8ClampedArray(12 * 12 * 4).fill(90);
    assert.equal(distinct(flat, 12, 3), false);
    const busy = flat.map((v, i) => (i * 7919) % 256);
    assert.equal(distinct(busy, 12, 3), true);
});

test('time and waking', () => {
    assert.equal(clock(65), '1:05');
    assert.deepEqual([wakes(9), wakes(16)], [3, 6]);
});
