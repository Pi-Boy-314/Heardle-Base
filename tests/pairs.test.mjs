import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, close, deal, shareText, tap, verdict } from '../src/pairs.js';

const songs = Array.from({ length: 20 }, (_, i) => ({ id: i, title: `Song ${i}`, album: `Album ${i % 8}` }));

test('deals six songs from different albums, two different parts each', () => {
    for (let n = 0; n < 50; n++) {
        const cards = deal(songs);
        assert.equal(cards.length, 12);
        const ids = [...new Set(cards.map((c) => c.song.id))];
        assert.equal(ids.length, 6);
        assert.equal(new Set(cards.map((c) => c.song.album)).size, 6);
        for (const id of ids) assert.equal(new Set(cards.filter((c) => c.song.id === id).map((c) => c.part)).size, 2);
    }
});

test('never two versions of one song, and few albums are no trouble', () => {
    const list = songs.map((s) => ({ ...s, album: 'One' })).concat({ id: 99, title: 'Song 1 (Remix)', album: 'One' });
    for (let n = 0; n < 50; n++) {
        const ids = new Set(deal(list).map((c) => c.song.id));
        assert.equal(ids.size, 6);
        assert.ok(!(ids.has(1) && ids.has(99)));
    }
});

test('turns, matches and misses', () => {
    const cards = [1, 2, 1, 2].map((id) => ({ song: { id }, part: 1 }));
    let s = begin(cards), what;
    [s, what] = tap(s, 0);
    assert.equal(what, 'first');
    [s, what] = tap(s, 0);
    assert.deepEqual([what, s.turns], ['replay', 0]);
    [s, what] = tap(s, 1);
    assert.deepEqual([what, s.turns, s.open], ['miss', 1, [0, 1]]);
    assert.deepEqual(close(s).open, []);
    [s, what] = tap(s, 0); // tapping on closes the two first
    assert.deepEqual([what, s.open], ['first', [0]]);
    [s, what] = tap(s, 2);
    assert.deepEqual([what, s.turns, s.done, s.open], ['match', 2, [0, 2], []]);
    [s, what] = tap(s, 2);
    assert.deepEqual([what, s.turns], ['replay', 2]);
});

test('verdict and share', () => {
    assert.deepEqual([8, 12, 13].map(verdict), ['Perfect memory', 'Sharp ears', 'All six pairs']);
    assert.equal(shareText('A', 9, 'u'), 'A Heardle: Pairs 🪟 9 turns\nu');
});
