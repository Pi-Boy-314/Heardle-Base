#!/usr/bin/env node
/**
 * Facts about the songs that the bonus games need, looked up on Deezer:
 *
 *   albums    each album's songs in track order (albums with 5 or more songs in the game)
 *   released  song id -> release date, so Rapid mode can offer songs from the same time
 *   together  songs credited to both this artist and their friend's Heardle
 *
 * Deezer sometimes drops an old cover picture, which leaves a grey square in the
 * game. This also replaces those in src/settings/music.json, from Deezer or, if
 * it has none, from Apple Music.
 *
 *   node tools/extras.mjs      # rewrites the two files; no downloads
 *
 * Runs as part of `npm run songs:add`. Uses the Deezer ids in song-list.json.
 */
import { deezer, each } from './lib/deezer.mjs'
import { file, readJson, settings, writeJson } from './lib/files.mjs'

const music = readJson(settings('music.json')), artist = readJson(file('tools', 'artist.json'))
const listed = new Map(readJson(file('song-list.json'), { songs: [] }).songs.map((s) => [s.id, s]))
const MIN_SONGS = 5

const plain = (text) => text.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const tracks = new Map((await each(music, async (song) => {
  const id = listed.get(song.id)?.deezer
  return [song.id, id ? await deezer(`track/${id}`) : null]
})))

const released = {}, together = []
for (const song of music) {
  const track = tracks.get(song.id)
  const date = listed.get(song.id)?.date || track?.release_date // the list has the first release
  if (date) released[song.id] = date
  const credits = [...(track?.contributors ?? []).map((c) => c.name), song.title].join('|')
  if (artist.friend && plain(credits).includes(plain(artist.friend))) together.push(song.id)
}

const releases = (await deezer(`artist/${artist.deezerId}/albums?limit=200`))?.data ?? []

const cover = (hash) => hash && `https://cdn-images.dzcdn.net/images/cover/${hash}/250x250-000000-80-0-0.jpg`
// A dropped cover redirects to a placeholder instead of answering 200.
const works = async (art) => Boolean(art) && (await fetch(art, { redirect: 'manual' }).catch(() => null))?.status === 200
const dropped = (await each([...new Set(music.map((s) => s.art))], async (art) => (await works(art)) ? null : art)).filter((art) => art !== null)
let mended = 0
for (const art of dropped) {
  const songs = music.filter((s) => s.art === art), { title, album } = songs[0], name = album === 'Single' ? title : album
  const choices = [...songs.map((s) => tracks.get(s.id)?.album?.md5_image), releases.find((r) => plain(r.title) === plain(name))?.md5_image].map(cover)
  const apple = await fetch(`https://itunes.apple.com/search?entity=${album === 'Single' ? 'song' : 'album'}&limit=25&term=${encodeURIComponent(`${artist.name} ${name}`)}`).then((r) => r.json()).catch(() => null)
  const match = apple?.results.find((r) => plain(r.artistName + r.trackName).includes(plain(artist.name)) && plain((album === 'Single' ? r.trackName : r.collectionName).replace(/ - (Single|EP)$/, '')) === plain(name))
  choices.push(match?.artworkUrl100?.replace('100x100', '500x500'))
  let found
  for (const choice of choices) if (!found && await works(choice)) found = choice
  if (found) { for (const song of songs) song.art = found; mended += songs.length }
  else console.log(`  No cover found for ${name}`)
}
if (mended) writeJson(settings('music.json'), music)
console.log(`  Covers: ${dropped.length ? `${mended} songs had a missing cover replaced` : 'all fine'}`)

const main = music.filter((s) => !s.extra)
const names = [...new Set(main.map((s) => s.album))].filter((name) => name !== 'Single' && main.filter((s) => s.album === name).length >= MIN_SONGS)
const albums = (await each(names, async (name) => {
  const songs = main.filter((s) => s.album === name)
  const id = songs.map((s) => tracks.get(s.id)?.album).find((a) => a && plain(a.title) === plain(name))?.id
    ?? releases.find((a) => plain(a.title) === plain(name))?.id
  const list = id ? (await deezer(`album/${id}/tracks?limit=200`))?.data ?? [] : []
  const place = (song) => {
    const same = (t) => t.id === listed.get(song.id)?.deezer
    const titled = (t) => plain(t.title) === plain(song.title) || plain(t.title_short) === plain(song.title)
    const at = list.findIndex(same)
    return at >= 0 ? at : list.findIndex(titled)
  }
  const placed = songs.map((song) => ({ id: song.id, at: place(song) }))
  const lost = placed.filter((p) => p.at < 0), clash = new Set(placed.map((p) => p.at)).size !== placed.length
  if (lost.length || clash) {
    console.log(`  Skipping "${name}": could not place ${lost.map((p) => p.id).join(', ') || 'two songs with the same position'}`)
    return null
  }
  console.log(`  ${name}: ${songs.length} of ${list.length} tracks are in the game`)
  return { name, songs: placed.sort((a, b) => a.at - b.at).map((p) => p.id) }
})).filter(Boolean)

writeJson(settings('extras.json'), { albums, together, released })
console.log(`✅ ${albums.length} albums, ${together.length} songs with a friend, ${Object.keys(released).length} of ${music.length} release dates.`)
