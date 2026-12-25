import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearChoice, dateIn, isExtra, keepCorrections, listAsText, songId, songKey, songsFrom, startDate } from '../lib/catalog.mjs'

const track = (title, more = {}) => ({ id: title.length, title, duration: 200, artist: 'Band', credited: true, ...more })
const release = (title, type, date, ...tracks) => ({ title, type, date, art: `${title}.jpg`, tracks })
const releases = [
  release('Rain', 'single', '2024-01-01', track('Rain')),
  release('Home', 'album', '2024-06-01', track('Rain'), track('Stay'), track('Stay (Lofi)'), track('Stay - Instrumental')),
  release('Home (Deluxe Edition)', 'album', '2024-09-01', track('Rain'), track('More')),
  release('Odd', 'album', '2025-01-01', track('Not Ours', { credited: false, artist: 'Someone' })),
]
const byTitle = (songs) => Object.fromEntries(songs.map((s) => [s.title, s]))

test('keys and ids', () => {
  assert.equal(songKey("Can't Stop (feat. A Friend)"), 'cant stop')
  assert.equal(songId('Mt. Zion (Live)'), 'mt-zion-live')
  assert.equal(songId('Adonai (Lord Of My Life)'), 'adonai-lord-of-my-life')
  assert.ok(songId('?!').startsWith('song-')) // a title of only signs still needs a file name
})

test('only a bracket or dash ending makes an extra version', () => {
  assert.ok(['Stay (Lofi)', 'Stay (Acoustic Version)', 'Stay - Live at Home', 'Stay (Coffee Sessions)'].every(isExtra))
  assert.ok(!['Live Forever', 'Sessions', 'Stay (Remix)', 'Stay (Mountain Version)'].some(isExtra))
})

test('one entry per song, from its own album, dated by its first release', () => {
  const songs = byTitle(songsFrom(releases))
  assert.equal(Object.keys(songs).length, 6)
  assert.deepEqual([songs.Rain.album, songs.Rain.date, songs.Rain.use], ['Home', '2024-01-01', true])
  assert.equal(songs.More.album, 'Home (Deluxe Edition)')
  assert.deepEqual([songs['Stay (Lofi)'].extra, songs['Stay (Lofi)'].use], [true, true])
  assert.equal(songs['Stay - Instrumental'].use, false)
  assert.equal(songs['Not Ours'].why, 'by Someone, not this artist')
})

test('leaving out an album keeps the songs that are also elsewhere', () => {
  const songs = byTitle(songsFrom(releases, ['home']))
  assert.equal(songs.Stay.use, false)
  assert.deepEqual([songs.Rain.use, songs.Rain.album], [true, 'Home (Deluxe Edition)'])
})

test('a second run keeps the corrections', () => {
  const first = songsFrom(releases)
  Object.assign(first.find((s) => s.title === 'Rain'), { title: 'Rain!', url: 'https://example.com/v' })
  first.find((s) => s.title === 'Not Ours').use = true
  first.push({ use: true, title: 'By Hand', id: 'by-hand', album: 'Single', key: 'by hand' })
  const later = [...releases, release('New', 'single', '2025-05-05', track('New'))]
  const songs = byTitle(keepCorrections(first, songsFrom(later)))
  assert.equal(songs['Rain!'].url, 'https://example.com/v')
  assert.equal(songs['Rain!'].id, 'rain')
  assert.equal(songs['Not Ours'].use, true)
  assert.ok(songs['By Hand'] && songs.New.use)
  assert.equal(byTitle(keepCorrections(first, songsFrom(later, ['Home']), ['Home'])).Stay.use, false)
})

test('the list as text names what was left out', () => {
  assert.match(listAsText('Band', songsFrom(releases), '2025-01-01'), /Left out \(2\)[\s\S]*Not Ours/)
})

test('never guesses between two artists of the same name', () => {
  assert.equal(clearChoice([{ id: 1, nb_fan: 900 }, { id: 2, nb_fan: 500 }]), null)
  assert.equal(clearChoice([{ id: 2, nb_fan: 3 }, { id: 1, nb_fan: 9000 }]).id, 1)
})

test('day 1 is the same date in every time zone', () => {
  for (const zone of ['America/Chicago', 'UTC', 'Pacific/Auckland', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
    assert.equal(dateIn(zone, new Date(startDate('2026-03-01', zone))), '2026-03-01')
  }
  assert.throws(() => startDate('soon', 'UTC'))
})
