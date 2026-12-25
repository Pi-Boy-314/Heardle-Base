import { test } from 'node:test';
import assert from 'node:assert/strict';

function seeded(a) { return () => ((a = (a * 48271 + 11) % 2147483647) / 2147483647); }
import { deck, pick, fits, rightGap, newRun, place, isOver, monthYear, LIVES } from '../src/timeline.js';

const songs = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}` }));
const released = Object.fromEntries(songs.map((s, i) => [s.id, `${2019 + (i >> 3)}-0${1 + (i % 4) * 2}-01`]));
const sorted = (line) => line.every((s, i) => !i || line[i - 1].date <= s.date);

test('one version per title, only dated songs', () => {
    const d = deck([...songs, { id: 'x', title: 'Song 1 (Remix)' }, { id: 'y', title: 'Undated' }], { ...released, x: '2020-01-01' }, seeded(1));
    assert.equal(d.length, 40);
    assert.equal(d.filter((s) => /^Song 1( \(|$)/.test(s.title)).length, 1);
});

test('same day fits on either side', () => {
    const line = [{ date: '2020-01-01' }, { date: '2021-01-01' }];
    assert.ok(fits(line, '2021-01-01', 1) && fits(line, '2021-01-01', 2));
    assert.ok(!fits(line, '2021-01-01', 0));
    assert.equal(rightGap(line, '2019-05-05', 2), 0);
});

test('the first song offered is at least a year away', () => {
    for (let n = 0; n < 50; n++) {
        const { line, next } = newRun(songs, released, seeded(n));
        assert.ok(Math.abs(Date.parse(line[0].date) - Date.parse(next.date)) >= 365 * 864e5);
    }
});

test('early on a shared day is avoided', () => {
    const line = [{ date: '2020-01-01' }], pool = [{ date: '2020-01-01' }, { date: '2020-01-09' }];
    assert.equal(pick(pool, line, 0, () => 0).date, '2020-01-09');
});

test('a run ends at three misses, the line stays in order', () => {
    let state = newRun(songs, released, seeded(3));
    while (!isOver(state)) {
        const wrong = [0, state.line.length].find((i) => !fits(state.line, state.next.date, i));
        state = place(state, wrong ?? rightGap(state.line, state.next.date, 0), seeded(4)).state;
        assert.ok(sorted(state.line));
    }
    assert.equal(state.lives, 0);
    assert.equal(state.line.filter((s) => s.miss).length, LIVES);
});

test('a perfect run uses every song once', () => {
    let state = newRun(songs, released, seeded(5));
    while (!isOver(state)) state = place(state, rightGap(state.line, state.next.date, 0)).state;
    assert.equal(state.score, 39);
    assert.equal(new Set(state.line.map((s) => s.id)).size, 40);
});

test('dates read as month and year', () => assert.equal(monthYear('2021-03-05'), 'Mar 2021'));
