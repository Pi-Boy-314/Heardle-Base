// "Challenge a friend" in the games without a one-minute clock: the same seed gives the same run.
import assert from 'node:assert/strict'
import test from 'node:test'
import { choices, deal as blipDeal, ROUND as BLIP } from '../src/blip.js'
import { dealer, readCode, writeCode } from '../src/challenge.js'
import { deal as mashupDeal, offered, ROUND as MIXES } from '../src/mashup.js'
import { sequence } from '../src/oddone.js'
import { mainSongs, duelDeck, shuffled } from '../src/rapid.js'
import { deck, makeQuestion, ROUND as PAIRS, swapped } from '../src/samesong.js'
import { isOver, newRun, place, rightGap } from '../src/timeline.js'
import { demo } from './data.mjs'

const read = (file) => demo(file.replace('.json', ''))
const music = mainSongs(read('music.json')), extras = read('extras.json'), audio = read('game-audio.json')
const { released } = extras
const rng = (seed) => (...label) => {
  let h = 2166136261
  for (const ch of [seed, ...label].join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6D2B79F5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const take = (count, next) => Array.from({ length: count }, next)
const drawn = (list, out, ids, count) => take(count, dealer(list, (item) => !ids(item).some((id) => out.has(id))))

// Each game as friend.js runs it: the questions, by number, as { number, right (ids asked about), options (ids shown) }.
const games = {
  blip: (seed, out) => drawn((lap) => blipDeal(music, rng(seed)('deck', lap)), out, (s) => [s.id], BLIP)
    .map(({ song, number }) => ({ number, right: [song.id], options: choices(song, music, number, { released, out, rng: rng(seed) }).map((o) => o.id) })),
  mashup: (seed, out) => drawn((lap) => mashupDeal(audio.mashups, music, rng(seed)('deck', lap)).reverse(), out, (m) => m.ids, MIXES)
    .map(({ song, number }) => ({ number, right: song.ids, options: offered(song.ids, music, number, { released, out, rng: rng(seed) }).map((o) => o.id) })),
  match: (seed, out) => drawn((lap) => deck(music, rng(seed)('deck', lap), undefined, Infinity).reverse(), out, (s) => [s.id], PAIRS)
    .map(({ song, number }) => {
      const q = swapped(makeQuestion(song, music, number, released, rng(seed)(number, 'question')), out, shuffled(music, rng(seed)(number, 'spare')))
      return { number, right: [song.id], options: q.options.map((o) => o.song.id), parts: [q.part, ...q.options.map((o) => o.part)] }
    }),
  duel: (seed, out) => {
    const pool = [...music.map((s) => ({ id: s.id, by: 'me', same: s.id })), ...Array.from({ length: 30 }, (_, i) => ({ id: `theirs${i}`, by: 'friend' }))]
    return drawn((lap) => duelDeck(pool, undefined, rng(seed)('deck', lap)), out, (s) => [s.same], 20)
      .map(({ song, number }) => ({ number, right: [song.id], options: [] }))
  },
  oddone: (seed, out) => take(12, sequence(music, { released, together: extras.together }, out, rng(seed)))
    .map((q) => ({ number: q.number, right: [q.odd.id], options: q.songs.map((s) => s.id) })),
  timeline: (seed, out) => {
    const run = newRun(music, released, rng(seed)('line'), undefined, out)
    return [run.line[0], run.next, run.after, ...run.rest].map((s) => ({ right: [s.id], options: [] }))
  },
  drop: (seed, out) => drawn((lap) => shuffled(audio.drops, rng(seed)('deck', lap)), out, (d) => [d.id], 5)
    .map(({ song, number }) => ({ number, right: [song.id], options: [] })),
  speedrun: (seed) => shuffled(extras.albums[0].songs, rng(seed)('tiles')).map((id) => ({ right: [id], options: [] })),
}

for (const [name, run] of Object.entries(games)) {
  test(`${name}: the same code gives the same questions`, () => {
    const code = writeCode({ seed: 'k3j9q', score: 3, print: 'zz', days: [1] })
    const { seed } = readCode(`#blip?c=${code}`, 'blip')
    assert.deepEqual(run(seed, new Set()), run(seed, new Set()))
    assert.notDeepEqual(run(seed, new Set()), run('other', new Set()))
  })
  if (name === 'speedrun') continue // the whole album is on the screen: nothing to give away
  test(`${name}: the daily song never appears, and the other questions stay`, () => {
    for (const seed of ['a', 'b', 'c']) {
      const whole = run(seed, new Set())
      const secret = whole.slice(2).map((q) => q.right[0]).find((id) => music.some((s) => s.id === id)) // one of ours
      const without = run(seed, new Set([secret]))
      for (const q of without) {
        assert.ok(!q.right.includes(secret) && !q.options.includes(secret))
        const same = q.number !== undefined && whole.find((w) => w.number === q.number)
        if (!same) continue // one more at the end, in place of the one left out
        assert.deepEqual(q.right, same.right)
        if (q.parts) assert.deepEqual(q.parts, same.parts)
        same.options.forEach((id, i) => id !== secret && assert.equal(q.options[i], id))
      }
      if (name === 'timeline') assert.deepEqual(without.map((q) => q.right[0]), whole.map((q) => q.right[0]).filter((id) => id !== secret))
      else assert.deepEqual(without.map((q) => q.number).slice(0, 3), whole.filter((q) => !q.right.includes(secret)).map((q) => q.number).slice(0, 3))
    }
  })
}

test('timeline: what comes next does not hang on the answers', () => {
  const songsSeen = (right) => {
    let state = newRun(music, released, rng('t')('line'))
    const seen = []
    while (!isOver(state) && seen.length < 12) {
      seen.push(state.next.id)
      const good = rightGap(state.line, state.next.date, 0)
      state = place(state, right || seen.length > 2 ? good : [0, state.line.length].find((i) => i !== good)).state
    }
    return seen
  }
  assert.deepEqual(songsSeen(true), songsSeen(false))
})

test('a time to beat, in tenths, comes out of its link', () => {
  const sent = { seed: 'k3j9q', score: 6123, print: 'abc', album: 'def' }
  const code = writeCode(sent)
  assert.deepEqual(readCode(`#speedrun?c=${code}`, 'speedrun'), { code, ...sent })
  for (const address of [`#speedrun?c=${code.slice(0, -1)}`, `#speedrun?c=${code.replace('.6123.', '.6000.')}`, `#blip?c=${code}`,
    `#speedrun?c=${writeCode({ seed: 'a', score: 1, print: 'b', days: [1] })}`]) assert.equal(readCode(address, address.split('?')[0].slice(1)), null, address)
})

test('an old Rapid link still reads', () => {
  const code = 'k3j9q.14.habc.9i.9j.pe7twj'
  assert.deepEqual(readCode(`#rapid?c=${code}`, 'rapid'), { code, seed: 'k3j9q', score: 14, hard: true, print: 'abc', days: [342, 343] })
})

test('a damaged link is refused in every game', () => {
  for (const key of ['blip', 'mashup', 'match', 'duel', 'oddone', 'timeline', 'drop']) {
    const code = writeCode({ seed: 'abc', score: 3, print: 'zz', days: [1] })
    assert.ok(readCode(`#${key}?c=${code}`, key))
    for (const bad of [code.slice(0, -1), code.replace('.3.', '.30.'), `${code}x`, 'hello', '']) assert.equal(readCode(`#${key}?c=${bad}`, key), null)
  }
})
