import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { badges } from '../src/badges.js'
import { BEST, begin, close, cupFor, makeCup, mark, points, read, shareText, status, total } from '../src/cup.js'
import { dayNumber, songIdForDay } from '../src/daily.js'
import { ours } from '../src/prefs.js'
import { mainSongs, baseTitle, shuffled, versionGroups, versionName } from '../src/rapid.js'
import { add, clean } from '../src/record.js'
import { demo } from './data.mjs'

const json = (file) => demo(file.replace('.json', ''))
const music = mainSongs(json('music.json')), extras = json('extras.json'), audio = json('game-audio.json'), schedule = json('schedule.json')
const settings = json('settings.json'), names = json('audio.json')

// Stands in for the mode in modes.js, which only loads inside the site's build.
const versions = {
  ask(song, score, pool, part) {
    const group = versionGroups(pool).find((g) => g.some((s) => s.id === song.id))
    return { title: group[0].title, part, options: group.map(({ id, title }) => ({ id, label: versionName(title) })), right: song.id }
  },
}
const seeded = (seed) => {
  let h = 2166136261
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6D2B79F5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const all = demo('music')
const data = { music, everyVersion: all, released: extras.released, together: extras.together, mashups: audio.mashups, friend: 'Another Singer' }
const today = dayNumber(settings['start-date'], settings.timezone, new Date('2026-12-23T18:00:00Z'))
const cup = (day, more = {}) => makeCup(day, { ...data, secret: [songIdForDay(schedule, day)], ...more }, versions, (label) => seeded(`cup|${day}|${label}`))

test('60 days: five playable rounds, never today’s song, no song twice', () => {
  const byId = new Map(all.map((s) => [s.id, s]))
  for (let day = today; day < today + 60; day++) {
    const rounds = cup(day), secret = byId.get(songIdForDay(schedule, day))
    assert.deepEqual(rounds.map((r) => r.kind), ['versions', day % 2 ? 'oddone' : 'match', 'cover', 'mashup', 'blip'])
    const seen = new Set()
    for (const r of rounds) {
      assert.ok(r.options.length >= (r.kind === 'versions' ? 2 : 4) && r.options.length <= 6, r.kind)
      assert.equal(new Set(r.options.map((o) => o.id)).size, r.options.length)
      assert.equal(r.right.length, r.kind === 'mashup' ? 2 : 1)
      assert.ok(r.right.every((id) => r.options.some((o) => o.id === id)), r.kind)
      // Every song heard or offered in this round. Versions of one song are one song.
      const ids = r.kind === 'cover' ? music.filter((s) => s.art === r.art).map((s) => s.id) : r.options.map((o) => o.id)
      const here = new Set(ids.map((id) => baseTitle(byId.get(id).title)))
      assert.ok(!here.has(baseTitle(secret.title)), `${day} ${r.kind} shows today’s song`)
      for (const title of here) assert.ok(!seen.has(title), `${day} ${r.kind} repeats ${title}`)
      here.forEach((title) => seen.add(title))
      if (r.kind === 'cover') assert.ok(r.art && !r.options.some((o) => baseTitle(o.label) === baseTitle(secret.title)))
      else if (r.kind === 'mashup') assert.ok(audio.mashups.some((m) => m.file === r.file))
      else assert.ok(names[r.song.id] && [1, 2, 3].includes(r.part), r.kind)
    }
  }
})

test('the same day is the same cup, and today’s Blurry Cover is left to that game', () => {
  assert.deepEqual(cup(today), cup(today))
  const art = cup(today)[2].art, first = music.find((s) => s.art === art).id
  assert.notEqual(cup(today, { avoid: first })[2].art, art)
})

test('points, cups and the shared squares', () => {
  assert.deepEqual([points(1, 1, 0), points(1, 1, 7500), points(1, 1, 60000), points(0, 1, 0)], [20, 16, 12, 0])
  assert.deepEqual([points(2, 2, 0), points(1, 2, 0), points(0, 2, 0)], [20, 6, 0])
  assert.deepEqual([39, 40, 65, 84, 85].map((score) => cupFor(score)), ['', 'bronze', 'silver', 'silver', 'gold'])
  const state = { rounds: [{ points: 20, got: 1, of: 1 }, { points: 0, got: 0, of: 1 }, { points: 6, got: 1, of: 2 }] }
  assert.deepEqual(state.rounds.map(mark), ['right', 'wrong', 'part'])
  assert.equal(shareText('Demo Singer', state, 'url'), `Demo Singer Heardle: Daily Cup 🏆 26 / ${BEST}\n🟩🟥🟨\nurl`)
})

test('leaving halfway keeps your place, and a round begun keeps its time', () => {
  let state = read(null, 5)
  assert.equal(status(state, 5), 'Ready today')
  state = begin(state, 1000)
  assert.equal(status(state, 5), 'In progress')
  state = begin(read(JSON.parse(JSON.stringify(state)), 5), 999999) // left and came back
  assert.equal(state.at, 1000)
  state = close(state, 1, 1, 61000)
  assert.deepEqual([state.rounds, state.at], [[{ points: 12, got: 1, of: 1 }], undefined])
  assert.equal(close(state, 1, 1, 0), state) // nothing open
  for (let i = 0; i < 4; i++) state = close(begin(state, 0), 1, 1, 0)
  assert.deepEqual([state.done, total(state), status(state, 5)], [true, 92, 'Got 92'])
  assert.equal(begin(state, 1), state)
  assert.equal(status(state, 6), 'Ready today')
})

test('a played cup counts for Explorer and travels with a copy of your progress', () => {
  const record = clean(null), explorer = () => badges({ music, record, games: ['cup'], hider: { one: 'x', symbol: 'ghost' } }).find((b) => b.key === 'explorer')
  assert.equal(explorer().earned, false)
  add(record, 'cup', { score: 63 }, { day: 5 })
  assert.equal(explorer().earned, true)
  assert.ok(ours('cup'))
})
