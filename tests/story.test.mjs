import test from 'node:test';
import assert from 'node:assert/strict';
import { longDate, story } from '../src/story.js';
import { demo } from './data.mjs';

const song = (id, title, album = 'A') => ({ id, title, album });
const songs = [song('one', 'Dawn'), song('two', 'Dusk'), song('remix', 'Dawn (Remix)', 'Single'), song('lone', 'Lone', 'Single')];
const data = {
    songs, released: { one: '2021-03-05' }, albums: [{ name: 'A', songs: ['one', 'two'] }],
    mashups: [{ ids: ['one', 'two'], file: 'x' }, { ids: ['lone', 'one'], file: 'y' }, { ids: ['one', 'remix'], file: 'z' }],
};

test('tells date, track, versions and two mixes', () => {
    assert.deepEqual(story('one', data), {
        released: 'March 5, 2021', album: 'A', track: 1, of: 2, versions: ['Dawn (Remix)'],
        mixes: [{ title: 'Dusk', file: 'x' }, { title: 'Lone', file: 'y' }],
    });
});

test("never tells or names today's unsolved song", () => {
    assert.equal(story('one', { ...data, secret: 'one' }), null);
    const told = story('one', { ...data, secret: 'remix' });
    assert.deepEqual(told.versions, []);
    assert.ok(!story('one', { ...data, secret: 'two' }).mixes.some((m) => m.title === 'Dusk'));
});

test('says nothing when nothing is known, and no track number for a list with gaps', () => {
    assert.equal(story('lone', { songs, released: {} }), null);
    assert.equal(story('missing', data), null);
    assert.equal(story('one', { ...data, albums: [{ name: 'A', songs: ['one'] }] }).track, 0);
    assert.equal(longDate('soon'), '');
});

test('a whole list can be told', () => {
    const music = demo('music'), extras = demo('extras');
    const real = { songs: music, released: extras.released, albums: extras.albums, mashups: demo('game-audio').mashups };
    // A single with no date, mix or second version has no story: that is allowed, but it is the exception.
    const told = music.filter((s) => story(s.id, real));
    assert.ok(told.length > music.length * .9, `${told.length} of ${music.length}`);
});
