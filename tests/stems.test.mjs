import test from 'node:test';
import assert from 'node:assert/strict';
import { clearOf, inPlay, mixName, skipLabel, squares, unlocked } from '../src/stems.js';

const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

test('avoided songs are passed over', () => {
    assert.equal(clearOf(list, list[0], ['x']).id, 'a');
    assert.equal(clearOf(list, list[2], ['c', 'a']).id, 'b');
});

test('each try adds a layer, and the end opens them all', () => {
    assert.deepEqual([[], [''], ['', ''], ['', '', ''], ['', '', '', '']].map((t) => unlocked(t, false)), [0, 1, 2, 3, 3]);
    assert.equal(unlocked(['a'], true), 3);
    assert.deepEqual([0, 1, 2, 3].map(mixName), ['drums only', 'drums and bass', 'drums, bass and melody', 'everything']);
    assert.equal(skipLabel(0), 'Skip (add bass)');
    assert.equal(skipLabel(3), 'Skip to answer');
});

test('squares', () => {
    assert.equal(squares(['', 'b', 'a'], 'a'), '⬛🟥🟩⬜');
});

test('new songs wait for their day', () => {
    const list = [{ id: 'a' }, { id: 'b', from: 5 }];
    assert.deepEqual(inPlay(list, 4).map((x) => x.id), ['a']);
    assert.deepEqual(inPlay(list, 5).map((x) => x.id), ['a', 'b']);
});
