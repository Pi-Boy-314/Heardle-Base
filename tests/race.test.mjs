import test from 'node:test'
import assert from 'node:assert/strict'
import { paceOf, passed, placeOn, standing } from '../src/race.js'
import { ours, pack, unpack } from '../src/prefs.js'

const pace = [2, 6, 10, 20]

test('a pace counts only if it matches its best', () => {
    assert.equal(paceOf(pace, 4), pace)
    assert.equal(paceOf(pace, 4, 20.4), pace)
    for (const [saved, n, end] of [[pace, 5], [null, 4], [[], 0], [[2, 1], 2], [[-1, 2], 2], [[1, 'x'], 2], [pace, 4, 30]]) {
        assert.equal(paceOf(saved, n, end), null)
    }
})

test('ahead, behind or level at a moment', () => {
    assert.deepEqual([0, 2, 9.9, 10, 99].map((at) => passed(pace, at)), [0, 1, 2, 3, 4])
    assert.equal(standing(3, passed(pace, 6)), '1 ahead')
    assert.equal(standing(0, passed(pace, 7)), '2 behind')
    assert.equal(standing(0, passed(pace, 1)), 'Level')
})

test('the place on the line runs from the right end to the left, gliding or in steps', () => {
    assert.equal(placeOn(pace, 0), 1)
    assert.equal(placeOn(pace, 4), 1 - 1.5 / 4)
    assert.equal(placeOn(pace, 4, true), .75)
    assert.equal(placeOn(pace, 20), 0)
    assert.equal(placeOn(pace, 60), 0)
    assert.equal(placeOn([0, 0], 0), 0)
})

test('paces travel with a copy of your progress', () => {
    const keys = ['rapidPace', 'rapidHardPace', 'versionsPace', 'rapidPace~1a2b', 'albumPaces']
    assert.ok(keys.every(ours))
    const data = { rapidPace: [1, 2], albumPaces: { a: [1] }, versionsPace: 'broken' }
    const storage = { length: 3, key: (i) => Object.keys(data)[i], getItem: (k) => JSON.stringify(data[k]) }
    assert.deepEqual(Object.keys(unpack(pack(storage, 'x'), 'x').data).sort(), ['albumPaces', 'rapidPace'])
})
