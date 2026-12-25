import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endOrder, fresh, guess, mistakes, mixed, restore, squares, weekly } from '../src/connections.js';

const puzzle = { groups: ['a', 'b', 'c', 'd'].map((n) => ({ name: n, songs: [1, 2, 3, 4].map((i) => n + i) })) };
const ids = (s) => s.split(' ');
const run = (...guesses) => guesses.reduce((save, g) => guess(puzzle, save, ids(g)).save, fresh(5));
const wrong = ['a1 b1 c1 d1', 'a2 b2 c2 d2', 'a3 b3 c3 d3', 'a4 b4 c4 d4'];

test('right, wrong and one away', () => {
    const r = guess(puzzle, fresh(5), ids('b1 b2 b3 b4'));
    assert.deepEqual([r.kind, r.group, r.save.found], ['right', 1, [1]]);
    assert.equal(guess(puzzle, fresh(5), ids('a1 a2 a3 b1')).oneAway, true);
    assert.equal(guess(puzzle, fresh(5), ids('a1 a2 b1 b2')).oneAway, false);
});

test('a repeated guess costs nothing, in any order', () => {
    const save = run(wrong[0]);
    const r = guess(puzzle, save, ids('d1 c1 b1 a1'));
    assert.equal(r.kind, 'repeat');
    assert.equal(r.save, save);
});

test('guesses that cannot be made', () => {
    assert.equal(guess(puzzle, fresh(5), ids('a1 a1 a2 a3')).kind, 'no');
    assert.equal(guess(puzzle, run('a1 a2 a3 a4'), ids('a1 b2 b3 b4')).kind, 'no');
});

test('ending', () => {
    const won = run('a1 a2 a3 a4', 'b1 b2 b3 b4', 'c1 c2 c3 c4', 'd1 d2 d3 d4');
    assert.deepEqual([won.done, won.won], [true, true]);
    assert.equal(run(...wrong.slice(0, 3)).done, false);
    const lost = run('c1 c2 c3 c4', 'a1 b1 d1 a2', 'a2 b2 d2 a3', 'a3 b3 d3 a4', 'a4 b4 d4 a1');
    assert.deepEqual([lost.done, lost.won, mistakes(puzzle, lost)], [true, false, 4]);
    assert.equal(guess(puzzle, lost, ids('a1 a2 a3 a4')).kind, 'no');
    assert.deepEqual(endOrder(lost), [2, 0, 1, 3]);
});

test('resuming', () => {
    const save = run('a1 a2 a3 a4', 'b1 b2 b3 c1');
    assert.deepEqual(restore(puzzle, JSON.parse(JSON.stringify(save)), 5), save);
    assert.deepEqual(restore(puzzle, save, 6), fresh(6));
    assert.deepEqual(restore(puzzle, null, 5), fresh(5));
    assert.deepEqual(restore(puzzle, { week: 5, guesses: [['z', 'y', 'x', 'w']] }, 5), fresh(5));
});

test('week choice and starting order', () => {
    const list = [0, 1, 2];
    assert.deepEqual([0, 4, -1, -3].map((w) => weekly(list, w)), [0, 1, 2, 0]);
    let n = 0;
    const random = () => (n = (n + 0.37) % 1);
    const a = mixed(list, random);
    n = 0;
    assert.deepEqual(mixed(list, random), a);
    assert.deepEqual([...a].sort(), list);
});

test('share squares', () => assert.equal(squares(puzzle, run('a1 b1 c1 d1')), '🟨🟩🟦🟪'));
