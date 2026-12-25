import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseTitle, draw, ordinal, pair, place, result, usable } from '../src/showdown.js';
import { demo } from './data.mjs'
import { mainSongs } from '../src/rapid.js'

const songs = mainSongs(demo('music'));
const byId = new Map(songs.map((s) => [s.id, s]));

test('versions share a title', () => {
    assert.equal(baseTitle('Waiting Room (surfer boi Remix)'), 'waiting room');
    assert.equal(baseTitle('EMPTY CHAIR V2'), 'empty chair');
    assert.equal(baseTitle('(Green)'), 'green');
});

test('a draw is sixteen different songs from many albums', () => {
    for (let i = 0; i < 50; i++) {
        const picked = draw(songs).map((id) => byId.get(id));
        assert.equal(new Set(picked.map((s) => baseTitle(s.title))).size, 16);
        const from = picked.filter((s) => s.album !== 'Single').map((s) => s.album);
        assert.ok(from.length - new Set(from).size <= 4);
    }
});

test('winners meet, and the rounds add up', () => {
    const bracket = { ids: Array.from({ length: 16 }, (_, i) => `s${i}`), wins: [] };
    for (let k = 0; k < 15; k++) bracket.wins.push(pair(bracket)[1]);
    assert.deepEqual(pair(bracket, 8), ['s1', 's3']);
    assert.deepEqual(result(bracket, 14), { winner: 's15', loser: 's7' });
    assert.deepEqual([0, 7, 8, 12, 14].map((k) => { const p = place(k); return `${p.n}/${p.of}`; }), ['1/8', '8/8', '1/4', '1/2', '1/1']);
});

test('only a half-played bracket of allowed songs resumes', () => {
    const ids = draw(songs), allowed = new Set(ids);
    assert.ok(usable({ ids, wins: [ids[0]] }, allowed));
    assert.ok(!usable({ ids, wins: [] }, allowed));
    assert.ok(!usable({ ids, wins: [ids[5]] }, allowed));
    assert.ok(!usable({ ids, wins: [ids[0]] }, new Set(ids.slice(1))));
    assert.ok(!usable(null, allowed));
    assert.deepEqual([1, 2, 3, 11, 22].map(ordinal), ['1st', '2nd', '3rd', '11th', '22nd']);
});
