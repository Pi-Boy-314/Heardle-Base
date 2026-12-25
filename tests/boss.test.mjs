import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, bosses, choices, clipFor, HEARTS, keep, lost, newFight, shareText, won } from '../src/boss.js';
import { baseTitle } from '../src/rapid.js';

const songs = Array.from({ length: 14 }, (_, i) => ({ id: `s${i}`, title: i === 13 ? 'Song 1 (Remix)' : `Song ${i}` }));
const audio = Object.fromEntries(songs.map((s) => [s.id, 'x']));

test('only albums with eight different songs with sound are bosses', () => {
    const albums = [{ name: 'Long', songs: songs.map((s) => s.id) }, { name: 'Short', songs: ['s0', 's1'] }];
    assert.deepEqual(bosses(albums, songs, audio).map((a) => a.name), ['Long']);
    assert.equal(bosses(albums, songs, { s0: 'x' }).length, 0);
});

test('a fight has at most twelve tiles and ends in a win when all are turned', () => {
    let f = newFight(songs);
    assert.equal(f.panes, 12);
    while (!won(f)) f = answer(f, true);
    assert.equal(new Set(f.lit).size, 12);
    assert.equal(f.hearts, HEARTS);
});

test('a miss costs a heart and the song goes back into the pile', () => {
    let f = newFight(songs);
    const first = f.pile[0];
    f = answer(f, false);
    assert.equal(f.hearts, 2);
    assert.equal(f.pile.at(-1), first);
    assert.equal(f.pile.length, songs.length);
    f = answer(answer(f, false), false);
    assert.ok(lost(f));
    assert.equal(newFight(songs, { oneHeart: true }).hearts, 1);
});

test('clips get shorter, and the last is backwards or half a second', () => {
    let f = newFight(songs);
    const seconds = [];
    while (f.panes - f.lit.length > 1) { seconds.push(clipFor(f).seconds); f = answer(f, true); }
    assert.equal(seconds[0], 4);
    assert.equal(seconds.at(-1), .5);
    assert.deepEqual(seconds, [...seconds].sort((a, b) => b - a));
    assert.deepEqual(clipFor(f, () => 0), { seconds: 2, backwards: true });
    assert.deepEqual(clipFor(f, () => .9), { seconds: .5, backwards: false });
});

test('four choices with the answer, never two versions of one song', () => {
    for (let i = 0; i < 100; i++) {
        const list = choices('s1', songs);
        assert.equal(list.length, 4);
        assert.ok(list.some((o) => o.id === 's1'));
        assert.equal(new Set(list.map((o) => baseTitle(o.label))).size, 4);
    }
});

test('only wins go into the record, and each best is kept', () => {
    assert.equal(keep(undefined, { win: false }), null);
    const a = keep(null, { win: true, hearts: 1, seconds: 90, oneHeart: false });
    const b = keep(a, { win: true, hearts: 3, seconds: 120, oneHeart: false });
    assert.deepEqual(b, { beaten: true, one: false, hearts: 3, seconds: 90 });
    assert.equal(keep(b, { win: true, hearts: 1, seconds: 200, oneHeart: true }).one, true);
});

test('the share text has no titles', () => {
    let f = answer(newFight(songs), true);
    const text = shareText('Test', f, false, 'url');
    assert.match(text, /1\/12/);
    assert.doesNotMatch(text, /Song/);
});
