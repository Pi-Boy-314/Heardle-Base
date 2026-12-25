import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, answer, newRound } from '../src/round.js'
import { nextPart } from '../src/rapid.js'
import { exact, matches } from '../src/search.js'

test('a minute never stops or jumps, and a miss locks answers for three seconds of it', () => {
  const r = newRound(0)
  assert.equal(answer(r, false, 1000), true)
  assert.equal(r.left, 59)
  assert.equal(answer(r, true, 2000), false) // locked
  assert.equal(advance(r, 3900), null)
  assert.equal(advance(r, 4100), 'next')
  assert.ok(Math.abs(r.left - 55.9) < 1e-9)
})

test('the next question comes soon after a right answer', () => {
  const r = newRound(0)
  answer(r, true, 500)
  assert.equal(r.score, 1)
  assert.equal(advance(r, 700), null)
  assert.equal(advance(r, 900), 'next')
})

test('a sleeping tab cannot cheat', () => {
  const r = newRound(0)
  assert.equal(advance(r, 120000), 'over')
  assert.equal(answer(r, true, 120001), false)
  assert.equal(r.score, 0)
})

test('the three parts of a song follow one another around', () => {
  assert.deepEqual([1, 2, 3].map(nextPart), [2, 3, 1])
})

test('searching and typing titles out in full', () => {
  const songs = [{ title: "(>_<) sad shade of blue ~ interlude", album: 'x' }, { title: "I Ain't Worried", album: 'Ghost' }, { title: 'Wisteria', album: 'Ghost' }, { title: 'Wisteria', album: 'Other' }]
  assert.equal(matches(songs, 'aint')[0].title, "I Ain't Worried")
  assert.equal(matches(songs, 'sad shade').length, 1)
  assert.equal(exact(songs, 'i ain’t worried'), songs[1])
  assert.equal(exact(songs, 'Wisteria'), undefined) // two of them: pick from the list
  assert.equal(exact(songs, 'Wisteria — Other'), songs[3])
  assert.equal(exact(songs, 'zzzz'), undefined)
})
