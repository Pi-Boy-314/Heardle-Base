import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import { choose, clean as cleanPrefs } from '../src/prefs.js'
import { add, clean, finish, load, running, sinceText, stats, totals } from '../src/record.js'

const saved = new Map()
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)) }
const put = (key, value) => saved.set(key, JSON.stringify(value))
beforeEach(() => saved.clear())

const now = (day, week = 50) => ({ day, week, date: '2026-12-23' })
const fresh = () => clean(null)

test('a daily game: numbers, bars and the streak', () => {
  const r = fresh()
  add(r, 'backwards', { won: true, tries: 2 }, now(10))
  add(r, 'backwards', { won: true, tries: 2 }, now(13)) // missed days do not end a streak
  let e = stats(r, 'backwards')
  assert.deepEqual([e.n, e.won, e.run, e.max, e.dist], [2, 2, 2, 2, [0, 2, 0, 0, 0]])
  add(r, 'backwards', { won: false, tries: 4 }, now(14))
  add(r, 'backwards', { won: true, tries: 1 }, now(15))
  e = stats(r, 'backwards')
  assert.deepEqual([e.n, e.won, e.run, e.max, e.dist], [4, 3, 1, 2, [1, 2, 0, 0, 1]])
})

test('the same day twice changes nothing, nor does an earlier one', () => {
  const r = fresh()
  add(r, 'cover', { won: true, tries: 3 }, now(10))
  const before = JSON.stringify(r)
  add(r, 'cover', { won: false, tries: 6 }, now(10))
  add(r, 'cover', { won: true, tries: 1 }, now(9))
  assert.equal(JSON.stringify(r), before)
})

test('the weekly game counts once a week, by its mistakes', () => {
  const r = fresh()
  add(r, 'connections', { won: true, tries: 0 }, now(10, 2))
  add(r, 'connections', { won: true, tries: 1 }, now(11, 2))
  add(r, 'connections', { won: false, tries: 4 }, now(20, 3))
  const e = stats(r, 'connections')
  assert.deepEqual([e.n, e.won, e.run, e.max, e.dist], [2, 1, 0, 1, [1, 0, 0, 0, 1]])
})

test('a score: best, average, the last 20, and rounds with the player’s own songs', () => {
  const r = fresh()
  for (let i = 1; i <= 25; i++) add(r, 'rapid', { score: i }, now(10))
  add(r, 'rapid', { score: 99, own: true }, now(10))
  const e = stats(r, 'rapid')
  assert.deepEqual([e.n, e.c, e.own, e.best, e.sum, e.last.length, e.last[0], e.last.at(-1)], [26, 25, 1, 25, 325, 20, 6, 25])
})

test('pairs keeps the fewest turns', () => {
  const r = fresh()
  add(r, 'pairs', { score: 12 }, now(1))
  add(r, 'pairs', { score: 9 }, now(1))
  add(r, 'pairs', { score: 15 }, now(1))
  assert.equal(stats(r, 'pairs').best, 9)
  put('pairsBest', 8)
  assert.equal(stats(r, 'pairs').best, 8)
})

test('times per album and swaps per size, with what was saved before', () => {
  put('albumBests', { Rain: 41000, 'Sun|A': 30000 })
  put('glassBest', { 9: 11 })
  put('glassDone', { a: 11, b: 20 })
  const r = fresh()
  add(r, 'speedrun', { album: 'Rain', seconds: 39.5 }, now(1))
  add(r, 'speedrun', { album: 'Sun', seconds: 50, own: true }, now(1))
  add(r, 'glass', { size: 16, score: 22, seconds: 90 }, now(1))
  add(r, 'glass', { size: 9, score: 14 }, now(1))
  const run = stats(r, 'speedrun'), glass = stats(r, 'glass')
  assert.deepEqual([run.n, run.items.Rain.best, run.items['Sun|A'].best, run.items.Sun.best], [2, 39500, 30000, undefined])
  assert.deepEqual([glass.items[9].best, glass.items[16].best, glass.mended], [11, 22, 2])
})

test('showdown winners and finds come from the games’ own counts', () => {
  put('showdownWins', { a: 1, b: 3 })
  put('showdownLast', { id: 'a', name: 'A' })
  put('ghost', { day: 1, found: false, total: 7 })
  const r = fresh()
  assert.equal(stats(r, 'showdown').n, 4)
  assert.deepEqual(stats(r, 'showdown').wins, [['b', 3], ['a', 1]])
  assert.equal(stats(r, 'ghost').total, 7)
  add(r, 'ghost', {}, now(2))
  add(r, 'ghost', {}, now(3))
  add(r, 'ghost', {}, now(5))
  const e = stats(r, 'ghost')
  assert.deepEqual([e.run, e.max, running(e, 6), running(e, 7)], [1, 2, 1, 0])
})

test('the first look fills in bests and today’s finished games, once', () => {
  put('rapidBest', 17)
  put('backwards', { day: 30, tries: ['a', 'b'], won: true })
  put('cover', { day: 30, tries: ['a'], done: false, won: false })
  put('stems', { day: 29, tries: ['a'], done: true, won: true })
  put('connections', { week: 50, done: true, won: true, found: [0, 1, 2, 3], guesses: [1, 2, 3, 4, 5] })
  put('ghost', { day: 30, found: true, total: 3 })
  const r = load(now(30))
  assert.equal(r.since, '2026-12-23')
  assert.deepEqual(Object.keys(r.games).sort(), ['backwards', 'connections', 'ghost'])
  assert.deepEqual(r.games.connections.dist, [0, 1, 0, 0, 0])
  assert.equal(stats(r, 'rapid').best, 17)
  assert.equal(stats(r, 'rapid').n, 0)
  const again = load({ ...now(30), date: '2027-01-01' })
  assert.deepEqual(again, r)
  // The game's own call for the same round adds nothing.
  assert.equal(finish('backwards', { won: true, tries: 2 }, now(30)).games.backwards.n, 1)
})

test('rounds and days, without counting a day twice', () => {
  put('showdownWins', { a: 2 })
  finish('rapid', { score: 3 }, now(5))
  finish('blip', { score: 3 }, now(5))
  const r = finish('blip', { score: 3 }, now(6))
  finish('showdown', {}, now(9))
  assert.deepEqual(totals(load(now(9)), [1, 5]), { rounds: 2 + 3 + 2, days: 4 }) // days 1, 5, 6 and 9
  assert.deepEqual(r.days, [[5, 6]])
})

test('damaged data never breaks anything', () => {
  for (const bad of ['{', '"x"', '[1]', 'null', '7', '{"games":{"rapid":5,"speedrun":{"items":{"a":null}},"cover":{"dist":"no"}},"days":[1,["a",2]],"since":9}']) {
    saved.clear()
    saved.set('record', bad)
    for (const key of ['albumBests', 'glassBest', 'glassDone', 'showdownWins', 'showdownLast', 'ghost', 'connections', 'backwards', 'cover', 'rapidBest']) saved.set(key, bad)
    const r = load(now(3))
    finish('rapid', { score: 2 }, now(3))
    finish('cover', { won: true, tries: 1 }, now(4))
    finish('speedrun', { album: 'a', seconds: 1 }, now(4))
    for (const key of ['rapid', 'cover', 'speedrun', 'glass', 'showdown', 'ghost']) stats(r, key)
    assert.ok(totals(load(now(4)), []).rounds >= 3, bad)
  }
})

test('blocked storage and a game nobody listed', () => {
  const real = globalThis.localStorage
  globalThis.localStorage = { getItem() { throw new Error('no') }, setItem() { throw new Error('no') } }
  try {
    assert.equal(finish('newgame', { score: 4 }, now(1)).games.newgame.best, 4)
    finish('glass', {}, now(1))
  } finally { globalThis.localStorage = real }
})

test('the date words', () => {
  assert.equal(sinceText('2026-12-23', new Date(2026, 11, 30)), 'December 23')
  assert.equal(sinceText('2026-12-23', new Date(2027, 0, 2)), 'December 23, 2026')
})

test('a round with the player’s own songs keeps its best under another key', () => {
  const songs = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, title: `T${i}`, album: i < 15 ? 'One' : 'Two' }))
  const choice = choose('blip', { music: songs, p: cleanPrefs({ only: true, albums: ['One'] }) })
  assert.equal(choice.own, true)
  assert.notEqual(choice.key('blipBest'), 'blipBest')
  put(choice.key('blipBest'), 40)
  const r = finish('blip', { score: 40, own: choice.own }, now(1))
  assert.deepEqual([stats(r, 'blip').n, stats(r, 'blip').best], [1, undefined])
})

test('every game records its rounds', () => {
  const files = { TimedGame: 'record(', StreakGame: 'record(mode.key', Timeline: "record('timeline'", Blip: "record('blip'", OddOne: "record('oddone'", Mashup: "record('mashup'", SameSong: "finish('match'", Pairs: "finish('pairs'", AlbumRun: "record('speedrun'", BrokenGlass: "record('glass'", Showdown: "finish('showdown'", BackwardsGame: "finish('backwards'", BlurryCover: "finish('cover'", Stems: "finish('stems'", Connections: "record('connections'", CallDrop: "record('drop'" }
  for (const [name, call] of Object.entries(files)) {
    assert.ok(readFileSync(new URL(`../src/components/games/${name}.vue`, import.meta.url), 'utf8').includes(call), name)
  }
})
