import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, answerPoints, double, give, newGame, partyDeck, player, playerName, round, setup, standings, stealPoints, turns } from '../src/party.js'
import { add, clean } from '../src/record.js'
import { mainSongs, baseTitle } from '../src/rapid.js'
import { demo } from './data.mjs'
const music = mainSongs(demo('music'));

test('names: filled in, twelve letters, remembered', () => {
  assert.equal(playerName('  ', 1), 'Player 2')
  assert.equal(playerName('Abcdefghijklmnop', 0), 'Abcdefghijkl')
  assert.deepEqual(setup(null), { names: ['Player 1', 'Player 2', 'Player 3', 'Player 4', 'Player 5', 'Player 6'], count: 2 })
  assert.equal(setup(['Ana', 'Ben', 'Cy']).count, 3)
  assert.equal(setup(['Ana', 'Ben', 'Cy']).names[0], 'Ana')
  assert.equal(setup({ a: 1 }).count, 2)
  assert.equal(setup(Array(20).fill('x')).count, 6)
})

test('points: 100 down to 40, double in the last round', () => {
  assert.deepEqual([answerPoints(0), answerPoints(7500), answerPoints(15000), answerPoints(99999), answerPoints(-5)], [100, 70, 40, 40, 100])
  assert.equal(answerPoints(0, 2), 200)
  const game = newGame(['Ana', 'Ben'], 3)
  assert.equal(stealPoints(game), 40)
  assert.equal(stealPoints({ ...game, turn: 4 }), 80)
  assert.equal(double({ ...game, turn: 3 }), 1)
})

test('turns go round, standings come between rounds, the podium at the end', () => {
  let game = newGame(['Ana', 'Ben', 'Cy'], 3)
  const seen = []
  for (;;) {
    seen.push(`${round(game)}${player(game)}`)
    game = give(game, player(game), 10)
    const next = advance(game)
    game = next.game
    if (next.then === 'standings') assert.deepEqual(game.before, game.points)
    seen.push(next.then[1])
    if (next.then === 'podium') break
  }
  assert.equal(turns(game), 9)
  assert.equal(seen.join(' '), '10 a 11 a 12 t 20 a 21 a 22 t 30 a 31 a 32 o')
  assert.deepEqual(game.points, [30, 30, 30])
})

test('standings: most first, level players share a place', () => {
  assert.deepEqual(standings([40, 100, 40, 0]).map((r) => [r.i, r.place]), [[1, 1], [0, 2], [2, 2], [3, 4]])
})

test('the deck: every title once first, last game’s songs at the back', () => {
  const deck = partyDeck(music)
  assert.equal(deck.length, music.length)
  const titles = new Set(music.map((s) => baseTitle(s.title))).size
  assert.equal(new Set(deck.slice(0, titles).map((s) => baseTitle(s.title))).size, titles)
  const heard = new Set(deck.slice(0, 30).map((s) => s.id))
  assert.ok(partyDeck(music, { heard }).slice(0, 10).every((s) => !heard.has(s.id)))
})

test('a party counts as played and sets no best', () => {
  const r = clean(null)
  add(r, 'party', {}, { day: 1 })
  add(r, 'party', {}, { day: 1 })
  assert.equal(r.games.party.n, 2)
  assert.equal(r.games.party.best, undefined)
})
