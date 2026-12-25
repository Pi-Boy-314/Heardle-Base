import assert from 'node:assert/strict'
import test from 'node:test'
import { nextUp } from '../src/nextup.js'

const done = () => true, open = () => false
const day = (key, finished = open) => ({ key, daily: true, finished }), free = (key) => ({ key, group: 'ear' })
const keys = (...args) => nextUp(...args).map((g) => g.key)
const site = [day('daily', done), day('cup'), free('rapid'), day('backwards'), { key: 'connections', weekly: true, finished: open }, day('ghost'), free('blip'), free('party'), free('misses'), { key: 'sky', keepsake: true }]

test('today’s open games come first, from the one just played on, then the others', () => {
    assert.deepEqual(keys(site, 'daily', undefined, ['misses']), ['cup', 'backwards', 'connections', 'rapid', 'blip', 'ghost', 'party'])
    assert.deepEqual(keys(site, 'backwards').slice(0, 2), ['connections', 'cup'])
    assert.deepEqual(keys(site, 'blip').slice(0, 4), ['cup', 'backwards', 'connections', 'misses']) // from the top after a game that is not today’s
})

test('never the game just played, a finished one, or a page that is not a game', () => {
    for (const here of site) {
        const list = keys(site, here.key)
        assert.ok(!list.includes(here.key) && !list.includes('sky') && !list.includes('daily'), here.key)
        assert.equal(new Set(list).size, list.length)
    }
})

test('with today’s done: first what was never played, then what was played longest ago', () => {
    const all = site.map((g) => (g.finished ? { ...g, finished: done } : g)), last = { rapid: 10, misses: 4 }
    assert.deepEqual(keys(all, 'cup', (key) => last[key]), ['blip', 'misses', 'rapid', 'party'])
    assert.deepEqual(keys(all, 'blip', (key) => last[key], ['misses']), ['rapid', 'party'])
})

test('the hunt and the party game wait at the end', () => {
    assert.deepEqual(keys(site, 'rapid').slice(-2), ['ghost', 'party'])
    assert.deepEqual(keys([day('ghost'), day('cup', done)], 'cup'), ['ghost'])
})
