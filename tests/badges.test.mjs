import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'
import { badges, unseen } from '../src/badges.js'
import { pack, unpack } from '../src/prefs.js'
import { add, clean } from '../src/record.js'

const saved = new Map()
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)) }
const put = (key, value) => saved.set(key, JSON.stringify(value))
beforeEach(() => saved.clear())

const song = (id, album) => ({ id, album })
const music = [...Array.from({ length: 4 }, (_, i) => song(`a${i}`, 'A')), ...Array.from({ length: 3 }, (_, i) => song(`b${i}`, 'B')),
  ...Array.from({ length: 5 }, (_, i) => song(`c${i}`, 'C')), ...Array.from({ length: 48 }, (_, i) => song(`s${i}`, 'Single'))]
const games = ['daily', 'rapid', 'cover', 'connections', 'blip', 'mashup', 'ghost', 'glass']
const hider = { one: 'ghost', symbol: 'ghost' }
const named = (ids) => Object.fromEntries(ids.map((id) => [id, 1]))
const get = (more = {}) => Object.fromEntries(badges({ music, games, hider, record: clean(null), ...more }).map((b) => [b.key, b]))

test('nothing saved: nothing earned', () => {
  const b = get()
  assert.equal(Object.keys(b).length, 20)
  assert.equal(Object.values(b).filter((x) => x.earned).length, 0)
  assert.deepEqual([b.ten.have, b.ten.need, b.half.need, b.whole.need, b.explorer.need], [0, 10, 30, 60, 8])
})

test('stars and albums', () => {
  const b = get({ named: named(['a0', 'a1', 'b0', 'b1', 'b2', ...Array.from({ length: 6 }, (_, i) => `s${i}`), 'gone']) })
  assert.ok(b.light.earned && b.ten.earned && b.album.earned && !b.fifty.earned)
  assert.deepEqual([b.fifty.have, b.albums.have, b.albums.need], [11, 1, 3])
  const near = get({ named: named(['a0', 'a1', 'c0']) })
  assert.deepEqual([near.album.have, near.album.need], [2, 4])
})

test('daily puzzles', () => {
  const win = (first) => ({ isFinished: true, guessed: first ? [{ isCorrect: true }] : [{}, { isCorrect: true }] })
  assert.equal(get({ userStats: [win(false)] }).firsttry.earned, false)
  const b = get({ userStats: [win(true)], streak: 7 })
  assert.ok(b.firsttry.earned && b.roll.earned && b.week.earned && !b.month.earned)
})

test('games, from the record and from the games’ own bests', () => {
  put('rapidBest', 15); put('rapidHardBest', 7); put('mashupBest', 14); put('glassBest', { 9: 4, 16: 20 }); put('ghost', { total: 7 })
  const record = clean(null)
  add(record, 'blip', { score: 32 }, { day: 1 })
  add(record, 'cover', { won: true, tries: 1 }, { day: 1 })
  add(record, 'connections', { won: true, tries: 0 }, { week: 1, day: 1 })
  const b = get({ record, userStats: [{ isFinished: true, guessed: [] }] })
  for (const key of ['rapid', 'mashup', 'blip', 'eye', 'perfect', 'found', 'mender', 'explorer']) assert.ok(b[key].earned, key)
  assert.deepEqual([b.nohelp.have, b.nohelp.need], [7, 8])
})

test('a badge once had stays had, and only new ones are unseen', () => {
  const list = badges({ music, games, hider, record: clean(null), named: named(['a0']), seen: { whole: 3 } })
  assert.ok(list.find((b) => b.key === 'whole').earned)
  assert.deepEqual(unseen(list, { whole: 3 }), ['light'])
  assert.deepEqual(unseen(list, { whole: 3, light: 4 }), [])
})

test('a site leaves out what it cannot earn', () => {
  const list = badges({ music: music.slice(0, 7), games: ['daily'], hider, record: clean(null) }).map((b) => b.key)
  for (const key of ['ten', 'fifty', 'albums', 'rapid', 'blip', 'found', 'mender']) assert.ok(!list.includes(key), key)
})

test('badges travel with a copy of your progress', () => {
  const data = new Map([['badges', '{"light":3}']])
  const storage = { length: 1, key: () => 'badges', getItem: (k) => data.get(k) }
  assert.deepEqual(unpack(pack(storage, 'x'), 'x').data, { badges: { light: 3 } })
  data.set('badges', '[1]')
  assert.ok(unpack(pack(storage, 'x'), 'x').error)
})
