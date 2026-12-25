#!/usr/bin/env node
/**
 * Start a Heardle: find the artist, list every song they released, and stop so that a person can read the list.
 * No sound is downloaded here. `npm run songs:add` does that, after a yes.
 *
 *   npm run new-artist                       asks questions
 *   npm run new-artist -- --name "Artist"    or give everything as options:
 *     --deezer <id>                 which artist, when several share the name
 *     --youtube <channel address>
 *     --colors <palette>            see tools/palettes.json
 *     --timezone <name>             where a new day begins, for example America/Chicago
 *     --start <2026-01-31>          day 1 of the daily game
 *     --leave-out-album "<title>"   may be given more than once
 *     --yes                         ask nothing
 *
 * Safe to run again: corrections made in song-list.json are kept.
 */
import fs from 'node:fs'
import { parseArgs } from 'node:util'
import { clearChoice, dateIn, keepCorrections, listAsText, sameName, songsFrom, startDate } from './lib/catalog.mjs'
import { deezer, deezerList, each } from './lib/deezer.mjs'
import { ask, canAsk, file, missing, readJson, settings, writeJson } from './lib/files.mjs'
import { videos } from './lib/youtube.mjs'

const { values: options } = parseArgs({
  options: {
    name: { type: 'string' }, deezer: { type: 'string' }, youtube: { type: 'string' }, colors: { type: 'string' },
    timezone: { type: 'string' }, start: { type: 'string' }, 'leave-out-album': { type: 'string', multiple: true }, yes: { type: 'boolean' },
  },
})
const stop = (message) => { console.error(`\n${message}`); process.exit(1) }
const interactive = canAsk && !options.yes
const answer = async (option, question, fallback) => options[option] ?? (interactive ? await ask(question, fallback) : fallback)

console.log('Before anything: make sure you may use this music. Ask the artist if you are not sure.')
console.log('This tool makes a fan game; it gives you no rights to any song or cover picture.\n')
for (const line of missing(['yt-dlp', 'ffmpeg'])) console.log(line)
for (const line of missing(['uv'])) console.log(`${line} (only needed for the extra games)`)

const site = readJson(settings('settings.json'))
const known = readJson(file('tools', 'artist.json'))
const list = readJson(file('song-list.json'), { songs: [] })
const palettes = readJson(file('tools', 'palettes.json'))

const name = await answer('name', 'Which artist is the game about?', known.name)
if (!name) stop('Give the artist: npm run new-artist -- --name "Artist Name"')

async function findArtist() {
  if (options.deezer) return (await deezer(`artist/${options.deezer}`)) ?? stop(`Deezer has no artist with id ${options.deezer}.`)
  if (known.deezerId && sameName(known.name, name)) return deezer(`artist/${known.deezerId}`)
  const results = await deezerList(`search/artist?q=${encodeURIComponent(name)}&limit=25`)
  const exact = results.slice(0, 50).filter((a) => sameName(a.name, name))
  const shown = exact.length ? exact : results.slice(0, 8)
  if (!shown.length) stop(`Deezer knows no artist called "${name}". Check the spelling.`)
  console.log(exact.length ? `\nArtists on Deezer called "${name}":` : `\nNo exact match for "${name}". Close ones:`)
  for (const a of shown) console.log(`  id ${a.id}  ${a.name}  (${a.nb_fan} fans, ${a.nb_album} releases)  https://www.deezer.com/artist/${a.id}`)
  const sure = exact.length ? clearChoice(exact) : null
  if (sure) return sure
  if (!interactive) stop('Look at the links, then run again with --deezer <id> for the right one.')
  return (await deezer(`artist/${await ask('Which id is the right one?')}`)) ?? stop('That is not an artist id.')
}

const artist = await findArtist()
if (list.artist && list.artist.deezerId !== artist.id) stop(`song-list.json is for ${list.artist.name}. Move it elsewhere to start over with ${artist.name}.`)
console.log(`\nArtist: ${artist.name} (Deezer id ${artist.id})`)

const youtube = await answer('youtube', "Address of the artist's YouTube channel (empty to skip):", known.youtube)
if (youtube && !missing(['yt-dlp']).length && !(await videos(youtube)).length) {
  console.log(`No videos found at ${youtube}. Check the address; songs will be searched for one by one without it.`)
}
const timezone = await answer('timezone', 'Time zone where a new day begins:', (site['heardle-name'] && site.timezone) || Intl.DateTimeFormat().resolvedOptions().timeZone)
try { dateIn(timezone) } catch { stop(`"${timezone}" is not a time zone. Use a name like Europe/London.`) }
const colors = await answer('colors', `Colors (${palettes.map((p) => p.name).join(', ')}):`, readJson(settings('theme.json')).name)
const theme = palettes.find((p) => p.name === colors) ?? stop(`No colors called "${colors}". Pick one of: ${palettes.map((p) => p.name).join(', ')}`)

// Day 1 is set once: moving it after launch would change which song each day had.
const launched = readJson(settings('schedule.json')).order.length > 0
let start = site['start-date']
if (!launched && (options.start || !site['heardle-name'])) start = startDate(await answer('start', 'First day of the daily game (year-month-day):', dateIn(timezone)), timezone)
else if (options.start) console.log('The calendar already exists, so the first day stays as it was.')

console.log('\nReading every release from Deezer...')
const releases = await each(await deezerList(`artist/${artist.id}/albums?limit=100`), async (album) => ({
  title: album.title,
  type: album.record_type,
  date: album.release_date ?? '',
  art: album.cover_medium,
  tracks: (await deezerList(`album/${album.id}/tracks?limit=100`))
    .map((t) => ({ id: t.id, title: t.title, duration: t.duration, artist: t.artist.name, artistId: t.artist.id, credited: true })),
}))
releases.sort((a, b) => a.date.localeCompare(b.date))

// A track filed under another name is either a team-up (the artist is credited) or somebody else's, filed wrongly.
const others = releases.flatMap((r) => r.tracks).filter((t) => t.artistId !== artist.id)
await each(others, async (track) => {
  const credits = (await deezer(`track/${track.id}`))?.contributors ?? []
  track.credited = credits.some((c) => c.id === artist.id)
  if (track.credited) track.with = track.artist
})

const leaveOut = options['leave-out-album'] ?? []
for (const title of leaveOut) if (!releases.some((r) => sameName(r.title, title))) console.log(`No release is called "${title}".`)
const songs = keepCorrections(list.songs, songsFrom(releases, leaveOut), leaveOut)

for (const r of releases) console.log(`  ${r.date}  ${r.type.padEnd(7)} ${r.title} (${r.tracks.length})`)
const strangers = releases.filter((r) => r.tracks.length && r.tracks.every((t) => !t.credited))
if (strangers.length) console.log(`\nWARNING: these look like somebody else's releases and are left out: ${strangers.map((r) => `"${r.title}"`).join(', ')}`)
const stray = songs.filter((s) => !s.use && s.why?.startsWith('by '))
if (stray.length) console.log(`WARNING: ${stray.length} songs are not by ${artist.name} and are left out. They are listed at the end of song-list.md.`)

writeJson(file('tools', 'artist.json'), { ...known, name: artist.name, deezerId: artist.id, youtube })
writeJson(file('song-list.json'), { artist: { name: artist.name, deezerId: artist.id }, songs })
fs.writeFileSync(file('song-list.md'), listAsText(artist.name, songs, dateIn(timezone)))
writeJson(settings('settings.json'), {
  ...site,
  'heardle-name': site['heardle-name'] || artist.name,
  'start-date': start,
  timezone,
  links: site.links.length ? site.links : [
    ...(youtube ? [{ name: 'YouTube', url: youtube, detail: 'Videos' }] : []),
    { name: 'Deezer', url: artist.link, detail: 'Artist page' },
  ],
})
writeJson(settings('theme.json'), theme)

const used = songs.filter((s) => s.use)
console.log(`\n${used.filter((s) => !s.extra).length} songs for the game, ${used.filter((s) => s.extra).length} extra versions, ${songs.length - used.length} left out.`)
console.log('\nStop here. Read song-list.md: is every song really theirs, and is anything missing?')
console.log('When the list is right: npm run songs:add')
