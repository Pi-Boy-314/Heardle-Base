import test from 'node:test';
import assert from 'node:assert/strict';
import { dateIn, onThisDay } from '../src/onthisday.js';

const music = [{ id: 'a', title: 'One', album: 'Long Player' }, { id: 'b', title: 'Two', album: 'Long Player' }, { id: 'c', title: 'Alone', album: 'Single' }, { id: 'd', title: 'New', album: 'Single' }];
const released = { a: '2022-03-04', b: '2022-03-04', c: '2020-03-04', d: '2026-03-05' };

test('an album is named once, and wins over a single', () => assert.deepEqual(onThisDay('2026-03-04', music, released), { name: 'Long Player', years: 4 }));
test('one song goes by its own title', () => assert.deepEqual(onThisDay('2027-03-05', music, released), { name: 'New', years: 1 }));
test('the day it comes out is not an anniversary, and most days have none', () => {
    assert.equal(onThisDay('2026-03-05', music, released), null);
    assert.equal(onThisDay('2026-07-01', music, released), null);
});
test('the date follows the game, not the phone', () => assert.equal(dateIn('America/Chicago', new Date('2026-12-23T04:00:00Z')), '2026-12-22'));
