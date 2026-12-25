import assert from 'node:assert/strict'
import test from 'node:test'
import { often, praise, review, reviewYear, shareText } from '../src/year.js'

const songs = ['a', 'b', 'c', 'd'].map((id) => ({ id, title: id.toUpperCase() }))
const game = { year: 2026, songs, dayOne: '2026-01-14', tries: 6 }
/** A finished day: won on try n, or all six missed when n is 0. */
const day = (id, song, n) => ({ id, song, isFinished: true, guess: n ? n - 1 : 6, guessed: Array.from({ length: n || 6 }, (_, i) => ({ isCorrect: i === n - 1 })) })

test('shown from December 15 to January 31, local time', () => {
  const at = (y, m, d, h = 12) => reviewYear(new Date(y, m, d, h))
  assert.equal(at(2026, 11, 14, 23), null)
  assert.equal(at(2026, 11, 15, 0), 2026)
  assert.equal(at(2026, 11, 31, 23), 2026)
  assert.equal(at(2027, 0, 1, 0), 2026)
  assert.equal(at(2027, 0, 31, 23), 2026)
  assert.equal(at(2027, 1, 1, 0), null)
  assert.equal(at(2026, 6, 1), null)
})

test('empty data', () => {
  for (const saved of [{}, null, undefined, { userStats: null, named: null }]) {
    const f = review(saved, game)
    assert.deepEqual([f.played, f.solved, f.streak, f.named, f.bests, f.firsts, f.beat, f.month, f.common], [0, 0, 0, 0, [], [], null, null, []])
    assert.match(praise(f), /No finished puzzles/)
  }
})

test('three puzzles', () => {
  const f = review({ userStats: [day(0, 'a', 1), day(1, 'b', 3), day(2, 'c', 0)] }, game)
  assert.deepEqual([f.played, f.solved, f.streak, f.named], [3, 2, 2, 2])
  assert.deepEqual(f.firsts.map((s) => s.id), ['a'])
  assert.equal(f.beat.id, 'c')
  assert.equal(f.month, null) // one month only
  assert.equal(often(f.common), 'Most often it took you 1 or 3 tries.')
})

test('a full year', () => {
  // Every day from January 14: every tenth missed, the rest on try 1, 2 or (mostly) 3.
  const userStats = Array.from({ length: 340 }, (_, i) => day(i, songs[i % 4].id, i % 10 === 9 ? 0 : i % 10 === 0 ? 1 : i % 10 === 1 ? 2 : 3))
  const f = review({
    userStats, named: { d: 3, zzz: 4 }, rapidBest: 14, blipBest: 1, duelBest: 6,
    albumBests: { x: 9000, y: 8000 }, ghost: { day: 339, found: true, total: 8 },
  }, { ...game, duel: 'Demo or Friend?' })
  assert.deepEqual([f.played, f.solved, f.streak], [340, 306, 9])
  assert.deepEqual(f.common, [3])
  assert.equal(f.spread.reduce((a, b) => a + b), 340)
  assert.deepEqual(f.firsts.map((s) => s.id), ['c', 'a']) // each song once, latest first
  assert.equal(f.month.name, 'October')
  assert.equal(f.beat.id, 'd') // day 339
  assert.equal(f.named, 4)
  assert.deepEqual(f.bests.map((b) => `${b.name}: ${b.value}`), ['Rapid: 14 right', 'Demo or Friend?: 6 in a row', 'Blip: 1 point', 'Album Speedrun: 2 records', 'Ghosts found: 8'])
  assert.equal(praise(f), 'You were here more days than not.')
  assert.equal(shareText(f, 'X', 'u'), 'My 2026 with X Heardle: 340 puzzles, best streak 9, 4 of 4 songs named\nu')
})

test('damaged entries are left out', () => {
  const userStats = [null, 7, 'x', {}, { id: 'a', isFinished: true, guessed: [] }, { id: 1, isFinished: true }, { id: 2, isFinished: true, guessed: 'no' },
    { id: 3, isFinished: true, guessed: [null] }, { id: 4, isFinished: true, guessed: [] }, { id: 1e12, isFinished: true, guessed: [{ isCorrect: true }] },
    { id: 5, isFinished: false, guessed: [{}] }, day(6, 'a', 2), day(6, 'a', 2), { ...day(7, 'gone', 1) }]
  const f = review({ userStats, named: ['a'], rapidBest: 'lots', blipBest: -1, albumBests: 5, ghost: 'boo' }, game)
  assert.deepEqual([f.played, f.solved, f.firsts, f.bests, f.named], [2, 2, [], [], 1])
  for (const bad of ['nonsense', 5, { 0: 'x' }]) assert.equal(review({ userStats: bad }, game).played, 0)
})

test('an old entry without its song uses the right guess', () => {
  const old = { id: 0, isFinished: true, guessed: [{ isCorrect: true, 'equal-to': { id: 'b' } }] }
  assert.deepEqual(review({ userStats: [old] }, game).firsts.map((s) => s.id), ['b'])
})

test('only the year asked for, across the boundary and in January', () => {
  // Day 351 is December 31, 2026; day 352 is January 1, 2027.
  const userStats = [day(351, 'a', 1), day(352, 'b', 1), day(353, 'c', 0)]
  const then = review({ userStats }, { ...game, year: reviewYear(new Date(2027, 0, 10)) })
  assert.deepEqual([then.year, then.played, then.solved, then.beat], [2026, 1, 1, null])
  assert.equal(then.named, 2) // named is everything so far
  assert.equal(review({ userStats }, { ...game, year: 2027 }).played, 2)
})

test("today's unfinished song is never shown", () => {
  const userStats = [day(0, 'b', 0), day(1, 'a', 0), day(2, 'a', 1)]
  const f = review({ userStats }, { ...game, secret: 'a' })
  assert.equal(f.beat.id, 'b')
  assert.deepEqual(f.firsts, [])
})
