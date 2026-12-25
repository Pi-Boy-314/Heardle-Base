import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, mixed, move, outToday, PIECES, shareText } from '../src/releaseday.js';

const music = [{ id: 'a', title: 'A', album: 'X' }, { id: 'b', title: 'B', album: 'X' }, { id: 'c', title: 'C', album: 'Single' }];
const released = { a: '2030-01-02', b: '2030-01-02', c: '2030-03-04' };

test('nothing on an ordinary day', () => assert.equal(outToday({ music, released, day: '2030-01-01' }), null));
test('one song is named by its title', () => assert.equal(outToday({ music, released, day: '2030-03-04' }).title, 'C'));
test('several songs make an album day', () => {
    const out = outToday({ music, released, day: '2030-01-02' });
    assert.equal(out.album, 'X');
    assert.equal(out.songs.length, 2);
});
test('nothing shows while the daily song is among them', () => {
    assert.equal(outToday({ music, released, day: '2030-01-02', secret: music[1] }), null);
    assert.ok(outToday({ music, released, day: '2030-01-02', secret: music[2] }));
});
test('the test site can ask for a song', () => assert.equal(outToday({ music, released, day: '2000-01-01', asked: ['c'] }).title, 'C'));
test('the pieces are never dealt solved, and moving keeps them all', () => {
    let seed = 1;
    for (let i = 0; i < 200; i++) {
        const order = mixed(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
        assert.ok(check(order).includes(false));
        assert.deepEqual([...move(order, 0, 3)].sort(), [...Array(PIECES).keys()]);
    }
    assert.deepEqual(move([0, 1, 2], 0, 9), [1, 2, 0]);
});
test('the share text counts the checks', () => {
    assert.match(shareText({ name: 'N', title: 'T', checks: [[true, false], [true, true]], address: 'u' }), /T 2\/4\n🟩🟥\n🟩🟩\nu$/);
    assert.match(shareText({ name: 'N', title: 'T', checks: [[false]], address: 'u' }), /X\/4/);
});
