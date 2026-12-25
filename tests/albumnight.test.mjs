import test from 'node:test';
import assert from 'node:assert/strict';
import { fits, known, nights, plan, rightAnswer, score, shareText, tries } from '../src/albumnight.js';
import { baseTitle } from '../src/rapid.js';

const songs = Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, title: i === 8 ? 'Song 1 (Remix)' : `Song ${i}` }));
const audio = Object.fromEntries(songs.map((s) => [s.id, 'x']));
const albums = [{ name: 'Long', songs: songs.map((s) => s.id) }, { name: 'Short', songs: ['s0', 's1', 's2', 's3'] }];

test('an album needs five songs with sound, kept in track order', () => {
    assert.deepEqual(nights(albums, songs, audio).map((a) => a.name), ['Long']);
    const [night] = nights(albums, songs.filter((s) => s.id !== 's3'), audio);
    assert.equal(night.tracks.length, 8);
    assert.ok(night.follows.has('s2'));
    assert.ok(!night.follows.has('s4'), 'the song after a left out one does not follow');
});

test('one round per track, never the same kind twice running, stems only with stems', () => {
    const [night] = nights(albums, songs, audio);
    for (let i = 0; i < 200; i++) {
        const rounds = plan(night, new Set(['s2', 's5']));
        assert.deepEqual(rounds.map((r) => r.id), night.tracks.map((s) => s.id));
        rounds.forEach((r, n) => {
            if (n) assert.notEqual(r.kind, rounds[n - 1].kind);
            if (r.kind === 'stems') assert.ok(['s2', 's5'].includes(r.id));
            if (r.kind === 'next') assert.ok(n > 0);
            if (r.options) {
                assert.ok(r.options.length <= 4 && r.options.includes(r.id));
                assert.equal(new Set(r.options.map((id) => baseTitle(songs.find((s) => s.id === id).title))).size, r.options.length);
            }
            if (r.kind === 'same' && r.other === r.id) assert.notEqual(...r.parts);
        });
    }
});

test('scores, tries and the right answer', () => {
    assert.equal(rightAnswer({ kind: 'same', id: 'a', other: 'a' }), 'same');
    assert.equal(rightAnswer({ kind: 'same', id: 'a', other: 'b' }), 'different');
    assert.equal(rightAnswer({ kind: 'blip', id: 'a' }), 'a');
    assert.equal(tries({ kind: 'same' }), 1);
    assert.deepEqual([score({}, 0, true), score({}, 1, true), score({}, 1, false)], [2, 1, 0]);
    assert.equal(known([2, 0, 1]), 2);
    assert.doesNotMatch(shareText('Test', [2, 0], 'url'), /Song/);
});

test('a saved night is dropped when one of its songs may not be played today', () => {
    const night = { rounds: [{ id: 's0', kind: 'blip', options: ['s0', 's1'] }], results: [] };
    assert.ok(fits(night, new Set(['s0', 's1'])));
    assert.ok(!fits(night, new Set(['s0'])));
    assert.ok(!fits(undefined, new Set()));
});
