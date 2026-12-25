import assert from 'node:assert/strict'
import test from 'node:test'
import { addToSchedule, dayNumber, secondsToNextDay, songIdForDay } from '../src/daily.js'
import { albumRuns, baseTitle, makeQuestion, mainSongs, versionGroups, versionName } from '../src/rapid.js'
import { demo } from './data.mjs'

const read = (file) => demo(file.replace('.json', ''))
const settings = read('settings.json'), music = read('music.json'), schedule = read('schedule.json'), extras = read('extras.json')
const start = settings['start-date'], CT = 'America/Chicago'

test('a new day starts exactly at local midnight', () => {
  const before = dayNumber(start, CT, new Date('2026-12-23T05:59:59Z')), after = dayNumber(start, CT, new Date('2026-12-23T06:00:00Z'))
  assert.equal(after, before + 1)
})

test('every day for three years is one more than the last, clock changes included', () => {
  for (let i = 0, last = null; i < 1100; i++) {
    const day = dayNumber(start, CT, new Date(Date.UTC(2026, 11, 1 + i, 18)))
    if (last !== null) assert.equal(day, last + 1)
    last = day
  }
})

test('countdown is right on normal and clock-change days', () => {
  const hours = (iso) => secondsToNextDay(CT, new Date(iso)) / 3600
  assert.equal(hours('2026-12-23T06:00:00Z'), 24)
  assert.equal(hours('2026-12-23T06:30:00Z'), 23.5)
  assert.equal(hours('2027-03-14T06:30:00Z'), 22.5) // spring forward: a 23-hour day
  assert.equal(hours('2027-11-07T06:30:00Z'), 23.5) // fall back: a 25-hour day, 1:30 am
  assert.equal(secondsToNextDay(CT, new Date('2026-12-23T05:59:59Z')), 1)
})

test('adding songs leaves today and the next two weeks alone', () => {
  const before = { firstDay: 100, order: Array.from({ length: 50 }, (_, i) => 's' + i) }
  for (const today of [100, 137, 149, 163, 420]) {
    const after = addToSchedule(before, ['new1', 'new2', 'new3'], today, 14)
    for (let d = today; d <= today + 14; d++) assert.equal(songIdForDay(after, d), songIdForDay(before, d))
    assert.deepEqual([...after.order].sort(), [...before.order, 'new1', 'new2', 'new3'].sort())
  }
})

test('the calendar holds every song exactly once, and no extra version', () => {
  assert.deepEqual([...schedule.order].sort(), mainSongs(music).map((t) => t.id).sort())
})

test('Rapid mode always offers six clearly different songs, one of them right', () => {
  for (const song of music) for (const near of [2, 4]) {
    const { answer, options, part } = makeQuestion(song, music, { near, released: extras.released })
    assert.equal(options.length, 6)
    assert.ok(options.includes(answer) && part >= 1 && part <= 3)
    assert.equal(new Set(options.map((o) => baseTitle(o.title))).size, 6)
    const albumMates = music.filter((o) => o.album === song.album && baseTitle(o.title) !== baseTitle(song.title))
    if (song.album !== 'Single' && new Set(albumMates.map((o) => baseTitle(o.title))).size >= near)
      assert.ok(options.filter((o) => o !== song && o.album === song.album).length >= near, `${song.title} has too few songs from ${song.album}`)
  }
})

test('every version in Original or Remix has its own name', () => {
  const groups = versionGroups(music)
  assert.ok(groups.length >= 4)
  for (const group of groups) assert.equal(new Set(group.map((s) => versionName(s.title))).size, group.length, group[0].title)
})

test('album runs cover every song once, in order', () => {
  assert.ok(extras.albums.length >= 4)
  for (const album of extras.albums) {
    assert.equal(new Set(album.songs).size, album.songs.length)
    assert.ok(album.songs.every((id) => music.some((song) => song.id === id)))
    const sides = albumRuns(album).filter((run) => run.side !== 'Full album')
    assert.deepEqual(sides.flatMap((run) => run.songs), album.songs)
  }
})

test('a brand-new calendar holds every song once, in mixed order', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `song-${i}`), { firstDay, order } = addToSchedule({ firstDay: 0, order: [] }, ids, 7, 14);
    assert.equal(firstDay, 7);
    assert.deepEqual([...order].sort(), [...ids].sort());
    assert.notDeepEqual(order, ids);
    assert.notDeepEqual(order, [...ids].reverse());
});

test('extra versions play in Original or Remix only', () => {
    const songs = [{ id: 'a', title: 'Far Shore' }, { id: 'b', title: 'Far Shore (Live)', extra: true }, { id: 'c', title: 'Moth' }];
    assert.deepEqual(mainSongs(songs).map((s) => s.id), ['a', 'c']);
    assert.deepEqual(versionGroups(songs).map((g) => g.map((s) => versionName(s.title))), [['Original', 'Live']]);
});
