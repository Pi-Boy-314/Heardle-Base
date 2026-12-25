import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mixOfDay } from '../src/mixday.js';

const deal = (list, salt, day) => list[day % list.length];
const mashups = [{ ids: ['a', 'b'], file: '1' }, { ids: ['c', 'd'], file: '2' }, { ids: ['a', 'd'], file: '3' }];

test('one a day, never with the daily song', () => {
    assert.equal(mixOfDay(mashups, deal, 1, 'zz').file, '2');
    for (let day = 0; day < 9; day++) assert.ok(!mixOfDay(mashups, deal, day, 'a').ids.includes('a'));
    assert.equal(mixOfDay([], deal, 0, 'a'), null);
    assert.equal(mixOfDay([mashups[0]], deal, 0, 'a'), null);
});
