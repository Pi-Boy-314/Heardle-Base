#!/usr/bin/env node
/**
 * The second step, once somebody has read the song list and said yes.
 *
 *   npm run songs:add                      asks before it starts
 *   npm run songs:add -- --yes             the person has already said yes
 *   npm run songs:add -- --from <folder>   full songs you already have, named <id>.m4a (default: songs-full)
 *
 * For every song with "use": true it finds the video, gets the sound if the folder lacks it, checks it
 * against the official 30-second preview, cuts the clips, and puts the song on the calendar.
 * Safe to run again: only what is missing or changed is done.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { dayNumber } from '../src/daily.js'
import { canAsk, file, missing, readJson, ROOT, settings, writeJson, yes } from './lib/files.mjs'
import { rank, search, videos } from './lib/youtube.mjs'

const { values: options } = parseArgs({ options: { from: { type: 'string' }, yes: { type: 'boolean' } } })
const stop = (message) => { console.error(`\n${message}`); process.exit(1) }

const list = readJson(file('song-list.json')) ?? stop('There is no song list yet. Run npm run new-artist first.')
const artist = readJson(file('tools', 'artist.json'))
const wanted = list.songs.filter((song) => song.use)
if (!wanted.length) stop('No song in song-list.json has "use": true.')
const doubled = wanted.map((s) => s.id).filter((id, i, all) => all.indexOf(id) !== i)
if (doubled.length) stop(`Two songs share an id, change one in song-list.json: ${doubled.join(', ')}`)
const absent = missing(['yt-dlp', 'ffmpeg'])
if (absent.length) stop(absent.join('\n'))

if (!options.yes) {
  console.log(`This gets the sound of ${wanted.length} songs by ${artist.name}. Only go on if you may use this music.`)
  if (!canAsk) stop('Show song-list.md to the person first. After their yes, run: npm run songs:add -- --yes')
  if (!(await yes('Have you read song-list.md, and do you want to go on?'))) process.exit(0)
}

const folder = path.resolve(ROOT, options.from ?? 'songs-full')
fs.mkdirSync(folder, { recursive: true })
const kept = (id) => fs.readdirSync(folder).find((name) => path.parse(name).name === id)

const before = new Map(readJson(settings('music.json')).map((song) => [song.id, song]))
const link = (id) => `https://www.youtube.com/watch?v=${id}`
const spares = new Map()

console.log('Finding the videos...')
const channel = artist.youtube ? await videos(artist.youtube) : []
const songs = []
for (const song of wanted) {
  let url = song.url || before.get(song.id)?.url
  // A corrected link means the sound we have is the wrong one.
  if (song.url && before.has(song.id) && before.get(song.id).url !== song.url && kept(song.id)) fs.rmSync(path.join(folder, kept(song.id)))
  if (!url) {
    let found = rank(song, artist.name, channel)
    if (!found.length) found = rank(song, artist.name, await search(`${artist.name} ${song.title}`))
    else spares.set(song.id, null) // search later only if the channel's video turns out wrong
    if (found.length) url = link(found[0].id)
    if (found.length > 1) spares.set(song.id, found.slice(1, 4))
  }
  if (url) songs.push({ id: song.id, title: song.title, url, art: song.art, album: song.album, ...(song.extra && { extra: true }) })
  else console.log(`  No video found for "${song.title}". Add its "url" in song-list.json and run this again.`)
}

// A song that is already on the calendar can only go before the first day: later, removing it would move every day after it.
const schedule = readJson(settings('schedule.json'))
const site = readJson(settings('settings.json'))
const dropped = schedule.order.filter((id) => !songs.some((s) => s.id === id))
if (dropped.length) {
  if (dayNumber(site['start-date'], site.timezone) > 0) {
    for (const id of dropped) if (before.has(id)) songs.push(before.get(id))
    console.log(`  Kept, because the game has started and these are on the calendar: ${dropped.join(', ')}`)
  } else writeJson(settings('schedule.json'), { ...schedule, order: schedule.order.filter((id) => !dropped.includes(id)) })
}
if (!artist.smallClips && songs.length > 200) writeJson(file('tools', 'artist.json'), { ...artist, smallClips: true }) // stay under the free upload limit

const node = (script, ...args) => {
  if (spawnSync(process.execPath, [file('tools', script), ...args], { stdio: 'inherit' }).status !== 0) stop(`${script} stopped with an error.`)
}
const save = () => writeJson(settings('music.json'), songs)
const had = new Set(songs.filter((s) => kept(s.id)).map((s) => s.id))
save()
node('build_audio.mjs', '--keep', folder)

// A video that does not match the preview: try the next one. Files you brought yourself are left alone.
for (let round = 0; round < 3; round++) {
  const report = readJson(file('tools', 'audio-report.json'))
  const again = []
  for (const song of songs) {
    if (report[song.id]?.result === 'ok' || had.has(song.id) || !spares.has(song.id)) continue
    const listed = wanted.find((s) => s.id === song.id)
    const next = spares.get(song.id) ?? rank(listed, artist.name, await search(`${artist.name} ${song.title}`)).filter((v) => link(v.id) !== song.url)
    const video = next.shift()
    spares.set(song.id, next)
    if (!video) continue
    song.url = link(video.id)
    if (kept(song.id)) fs.rmSync(path.join(folder, kept(song.id)))
    again.push(song.id)
  }
  if (!again.length) break
  console.log(`Trying another video for ${again.length} songs...`)
  save()
  node('build_audio.mjs', '--keep', folder, '--only', again.join(','))
}

// A song without clips would break the site, so it waits until it can be had.
const clips = readJson(settings('audio.json'))
const failed = songs.filter((s) => !clips[s.id])
if (failed.length) {
  console.log(`Left out for now, no sound: ${failed.map((s) => s.title).join(', ')}. Run this again, or give another "url".`)
  writeJson(settings('music.json'), songs.filter((s) => clips[s.id]))
}
node('schedule.mjs')
node('extras.mjs')
console.log('\nDone. Look at the lines above that do not say "ok" and listen to those songs.')
console.log('Next: npm run songs:games (more games), npm run pictures, then npm run dev to try it.')
