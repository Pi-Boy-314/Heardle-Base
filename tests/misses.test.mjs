import test from 'node:test';
import assert from 'node:assert/strict';
import { add, choices, deal, missed, NEEDED, ROUND } from '../src/misses.js';
import { baseTitle, mainSongs } from '../src/rapid.js';
import { demo } from './data.mjs';

const music = mainSongs(demo('music'));
const listOf = (songs) => Object.fromEntries(songs.map((s, i) => [s.id, { missed: i + 1, right: 0 }]));

test('a miss lists a song, two right in a row learn it, and a miss between starts again', () => {
    let { list } = add({}, 'a', false);
    assert.deepEqual(list, { a: { missed: 1, right: 0 } });
    ({ list } = add(list, 'a', true));
    ({ list } = add(list, 'a', false));
    assert.deepEqual(list, { a: { missed: 2, right: 0 } });
    ({ list } = add(list, 'a', true));
    const last = add(list, 'a', true);
    assert.equal(last.learned, true);
    assert.deepEqual(last.list, {});
});

test('a right answer for a song never missed is not kept', () => {
    assert.deepEqual(add({}, 'a', true), { list: {}, learned: false });
    assert.deepEqual(add('damaged', 'a', true).list, {});
    assert.deepEqual(add({ a: 'damaged' }, 'a', false).list, { a: { missed: 1, right: 0 } });
});

test('a round waits for enough songs, then takes the most missed', () => {
    assert.deepEqual(deal(listOf(music.slice(0, NEEDED - 1)), music), []);
    const songs = music.slice(0, 14), round = deal(listOf(songs), music);
    assert.equal(round.length, ROUND);
    assert.deepEqual(new Set(round.map((s) => s.id)), new Set(songs.slice(-ROUND).map((s) => s.id)));
    assert.equal(missed(listOf(songs), music)[0].id, songs.at(-1).id);
    // A song that may not be asked (today's) is simply not in the list of songs given.
    assert.ok(!deal(listOf(songs), music.filter((s) => s.id !== songs.at(-1).id)).some((s) => s.id === songs.at(-1).id));
});

test('four titles with the answer among them, and no two versions of a song', () => {
    for (const answer of music) {
        const options = choices(answer, music);
        assert.equal(options.length, 4);
        assert.ok(options.some((o) => o.id === answer.id));
        assert.equal(new Set(options.map((o) => baseTitle(o.label))).size, 4);
    }
});
