import test from 'node:test';
import assert from 'node:assert/strict';
import { fromWhere } from '../src/hint.js';
import { demo } from './data.mjs'
import { mainSongs } from '../src/rapid.js'

const read = demo;

test('the hint tells the album, or the year when the album is named after the song', () => {
    const song = (title, album) => ({ id: 'x', title, album }), released = { x: '2019-05-03' };
    assert.equal(fromWhere(song('Smoke', 'Single'), released), 'It was a single.');
    assert.equal(fromWhere(song('Smoke', 'Fire'), released), 'It’s on Fire.');
    assert.equal(fromWhere(song('Smoke', 'Smoke (Remix EP)'), released), 'It came out in 2019.');
    assert.equal(fromWhere(song('Smoke (Remix)', 'Smoke'), released), 'It came out in 2019.');
    assert.equal(fromWhere(song('Art', 'Smart'), released), 'It’s on Smart.');
});

test('no hint in the real list says the title', () => {
    const { released } = read('extras');
    for (const song of mainSongs(read('music'))) {
        const name = song.title.toLowerCase().replace(/\s*[([].*$/, '');
        if (name) assert.ok(!` ${fromWhere(song, released).toLowerCase().replace(/[.,:!?]/g, '')} `.includes(` ${name} `), song.id);
    }
});
