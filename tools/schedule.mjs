#!/usr/bin/env node
/**
 * Give newly added songs a place in the daily calendar (src/settings/schedule.json).
 *
 *   node tools/schedule.mjs             # schedule any songs that aren't yet
 *   node tools/schedule.mjs --days 21   # leave the next 21 days alone (default 14)
 *
 * Today and the next couple of weeks never change, so it doesn't matter exactly
 * when you deploy, as long as it is before the date this prints.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { addToSchedule, dayNumber } from '../src/daily.js'

const settingsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'settings')
const read = (name) => JSON.parse(fs.readFileSync(path.join(settingsDir, name), 'utf8'))
const music = read('music.json'), schedule = read('schedule.json'), settings = read('settings.json')

const at = process.argv.indexOf('--days')
const buffer = at > 0 ? Number(process.argv[at + 1]) : 14
const known = new Set(schedule.order), ids = new Set(music.map((t) => t.id))
// Extra versions (live, lofi, ...) are never the song of the day.
const added = music.filter((t) => !t.extra && !known.has(t.id)), gone = schedule.order.filter((id) => !ids.has(id))

if (gone.length) {
  console.error(`❌ Scheduled songs missing from music.json: ${gone.join(', ')}`)
  console.error('   Put them back. Removing a song would shift every day after it.')
  process.exit(1)
}
if (!added.length) {
  console.log('✅ Every song is already on the calendar.')
  process.exit(0)
}
const next = addToSchedule(schedule, added.map((t) => t.id), dayNumber(settings['start-date'], settings.timezone), buffer)
fs.writeFileSync(path.join(settingsDir, 'schedule.json'), JSON.stringify(next, null, 2) + '\n')
const date = new Date(Date.now() + buffer * 86400000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
console.log(`✅ Added ${added.length} songs to the calendar. The order is unchanged through ${date}, so deploy by then.`)
