import test from 'node:test';
import assert from 'node:assert/strict';
import { BEST, LENGTHS, ROUND, cut, deal, loudest, near, points, shareText } from '../src/blip.js';

test('less heard scores more; wrong scores nothing', () => {
    assert.deepEqual(LENGTHS.map((_, step) => points(step, true)), [4, 3, 2, 1]);
    assert.equal(points(0, false), 0);
    assert.equal(BEST, 40);
});

test('a round never repeats a base title', () => {
    const songs = ['a', 'a (Remix)', 'b', 'c [Live]', 'c'].map((title, id) => ({ id, title }));
    assert.equal(deal(songs).length, 3);
});

test('lookalikes grow from 2 to 4', () => {
    const list = Array.from({ length: ROUND }, (_, i) => near(i));
    assert.equal(list[0], 2);
    assert.equal(list.at(-1), 4);
});

test('the loudest half second is chosen, 2 seconds in if all is silent', () => {
    const rate = 100, data = new Float32Array(1000);
    assert.equal(loudest(data, rate), 2);
    data.fill(1, 350, 400);
    assert.equal(loudest(data, rate), 3.5);
    assert.equal(loudest(new Float32Array(10), rate), 2);
});

test('a listen is exactly as long as asked and fades at both ends', () => {
    const out = cut(new Float32Array(1000).fill(1), 100, 2, 0.5);
    assert.equal(out.length, 50);
    assert.equal(out[0], 0);
    assert.equal(out.at(-1), 0);
    assert.equal(out[25], 1);
});

test('sharing shows ten squares and no titles', () => {
    const text = shareText('Someone', [4, 4, 3, 0, 1, 4, 2, 0, 4, 4], 'https://example.test');
    assert.match(text, /Blip 26\/40\n(?:🟩|🟨|🟥){10}\n/u);
});
