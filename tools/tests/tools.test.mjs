import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { mistakes } from '../connections.mjs'
import { rank } from '../lib/youtube.mjs'

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))

test('the right video: title, length, the artist, no other take', () => {
  const video = (id, title, duration, channel = 'Someone') => ({ id, title, duration, channel })
  const list = [
    video('long', 'Rain', 400), video('lofi', 'Band - Rain (Lofi)', 200), video('fan', 'Band - Rain (Lyrics)', 201),
    video('own', 'Rain', 203, 'Band - Topic'), video('else', 'Brain', 200),
  ]
  assert.deepEqual(rank({ title: 'Rain', duration: 200 }, 'Band', list).map((v) => v.id), ['own', 'fan'])
  assert.deepEqual(rank({ title: 'Rain (Lofi)', duration: 200 }, 'Band', list).map((v) => v.id), ['lofi'])
})

test('Connections mistakes are spelled out', () => {
  const music = Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, album: i < 5 ? 'Home' : 'Single' }))
  const group = (name, from) => ({ name, songs: [0, 1, 2, 3].map((i) => `s${from + i}`) })
  const good = { groups: [group('a', 5), group('b', 9), group('c', 13), { name: 'd', songs: ['s0', 's1', 's17', 's18'] }] }
  assert.deepEqual(mistakes([good], music), [])
  const bad = { groups: [group('Home songs', 0), { name: 'b', songs: ['s4', 's5', 's6', 'nope'] }, group('c', 5)] }
  const said = mistakes([bad], music).join('\n')
  for (const part of ['3 groups', '"nope"', 'used twice', 'fits both']) assert.ok(said.includes(part), part)
})

const colors = read('palettes.json')
const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05)

test('every palette is readable and complete', () => {
  assert.equal(colors.length, 5)
  assert.equal(colors[0].name, 'classic')
  for (const p of colors) {
    assert.deepEqual(Object.keys(p), Object.keys(colors[0]), p.name)
    for (const [ink, ground] of [['text', 'page'], ['text', 'filled'], ['quiet', 'page'], ['quiet', 'filled'], ['accentInk', 'accent']]) {
      assert.ok(contrast(p[ink], p[ground]) >= 4.5, `${p.name}: ${ink} on ${ground} is ${contrast(p[ink], p[ground]).toFixed(1)}`)
    }
  }
})

test('the blank settings are valid and hold nobody', () => {
  const names = readdirSync(new URL('../blank/', import.meta.url))
  assert.ok(names.includes('settings.json') && names.includes('music.json'))
  for (const name of names) read(`blank/${name}`)
  assert.equal(read('blank/settings.json')['heardle-name'], '')
})

test('a version with a guest gives way to the song itself', () => {
  const song = { title: 'First Light', duration: 190 }
  const list = [{ id: 'guest', duration: 190, channel: 'Demo Singer', title: 'Demo Singer - First Light feat. Somebody (Official Audio)' },
    { id: 'own', duration: 191, channel: 'Demo Singer', title: 'Demo Singer - First Light (Official Lyric Video)' }]
  assert.deepEqual(rank(song, 'Demo Singer', list).map((v) => v.id), ['own', 'guest'])
})
