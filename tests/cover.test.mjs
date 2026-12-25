import test from 'node:test';
import assert from 'node:assert/strict';
import { albumArt, blocksFor, covers, hint, isRight, options, squares } from '../src/cover.js';
import { demo } from './data.mjs'
import { mainSongs } from '../src/rapid.js'

const music = [
    { id: 'a', title: 'One', album: 'Big', art: 'x' },
    { id: 'b', title: 'Two', album: 'Big', art: 'x' },
    { id: 'c', title: 'Three', album: 'Big', art: 'y' },
    { id: 'd', title: 'Solo (Remix)', album: 'Single', art: 'z' },
    { id: 'e', title: 'Solo', album: 'Single', art: 'z' },
    { id: 'f', title: 'Bare', album: 'Single', art: '' },
];
const list = covers(music, { a: '2022-03-01', b: '2021-01-01' });
const opts = options(music);
const option = (title) => opts.find((o) => o.title === title);

test('one cover per picture', () => {
    assert.deepEqual(list.map((c) => [c.name, c.album, c.year]), [['Big', true, '2021'], ['Big', true, ''], ['Solo', false, '']]);
});

test('one choice per name, with a second line', () => {
    assert.deepEqual(opts.map((o) => [o.title, o.album]), [['Big', 'Album, 3 songs'], ['Solo (Remix)', 'Single'], ['Solo', 'Single'], ['Three', 'Single']]);
});

test('the album name counts for any of its pictures, and shared pictures take either title', () => {
    assert.ok(isRight(list[0], option('Big')));
    assert.ok(isRight(list[1], option('Big')));
    assert.ok(isRight(list[2], option('Solo (Remix)')));
    assert.ok(!isRight(list[2], option('Big')));
    assert.ok(!isRight(list[2], undefined));
});

test('sharper each try, whole at the end', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => blocksFor(n, false)), [6, 9, 14, 22, 36, 60]);
    assert.equal(blocksFor(2, true), 0);
});

test('hints and squares', () => {
    assert.ok(!hint(list[0], 2).includes('album'));
    assert.equal(hint(list[0], 3), 'It’s an album.');
    assert.equal(hint(list[0], 5), 'It’s an album, from 2021.');
    assert.equal(squares(['skip', 'wrong', 'right']), '⬛🟥🟩⬜⬜⬜');
});

test('a song with its own cover: the album and the song both count', () => {
    const own = list.find((c) => c.art === 'y');
    assert.equal(own.single, 'Three');
    assert.ok(isRight(own, { title: 'Big' }) && isRight(own, { title: 'Three' }) && !isRight(own, { title: 'One' }));
    assert.ok(options(music).some((o) => o.title === 'Three'));
    assert.equal(list.find((c) => c.art === 'x').single, '');
});

test('no picture belongs to two albums, or the answer would be a coin toss', () => {
    const real = mainSongs(demo('music'));
    for (const c of covers(real)) assert.ok(new Set(c.songs.map((s) => s.album)).size === 1, c.songs.map((s) => s.title).join(' / '));
});

test("an album wears the picture most of its songs share, not a single's", () => {
    assert.equal(albumArt([{ art: 'single' }, { art: 'album' }, { art: 'album' }, {}]), 'album');
    assert.equal(albumArt([]), '');
});
