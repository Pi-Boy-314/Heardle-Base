// Runs at the start of every `vite build` (including on Vercel) and stops the
// build if the result would be broken. Before this, building without the clips
// succeeded and produced a site where every song was silent.
import fs from 'node:fs'
import { read } from './site-files.js'
import { mainSongs } from './src/rapid.js'

export function findProblems() {
  const music = read('music.json'), names = read('audio.json'), { order } = read('schedule.json')
  const audio = new URL('./public/audio/', import.meta.url)
  const problems = [], ids = music.map((t) => t.id)
  // Extra versions (live, acoustic ...) are never the song of a day.
  const daily = mainSongs(music).map((t) => t.id)
  // A made-up data folder has no sound files to look for.
  const silent = !!process.env.HEARDLE_DATA
  const list = (what, items) => items.length && problems.push(`${what}: ${items.slice(0, 8).join(', ')}${items.length > 8 ? ` and ${items.length - 8} more` : ''}`)

  list('Songs sharing an id', ids.filter((id, i) => ids.indexOf(id) !== i))
  list('Songs with something missing (title, url, art or album)', music.filter((t) => !(t.title && t.url && t.art && t.album)).map((t) => t.id))
  list('Songs with no clip (run: node tools/build_audio.mjs)', ids.filter((id) => !names[id]
    || (!silent && !['', '-1', '-2', '-3'].every((part) => fs.existsSync(new URL(`${names[id]}${part}.m4a`, audio))))))
  list('Songs not on the calendar (run: node tools/schedule.mjs)', daily.filter((id) => !order.includes(id)))
  list('Calendar entries that are not songs (or are extra versions)', order.filter((id) => !daily.includes(id)))
  list('Album songs that are not in the game (run: node tools/extras.mjs)', read('extras.json').albums.flatMap((a) => a.songs).filter((id) => !ids.includes(id)))
  list('Songs on the calendar twice', order.filter((id, i) => order.indexOf(id) !== i))
  return problems
}

export const buildChecks = () => ({
  name: 'heardle-build-checks',
  apply: 'build',
  buildStart() {
    const problems = findProblems()
    if (problems.length) this.error('This build would not work:\n  - ' + problems.join('\n  - '))
  },
})

/** /songs.json: what the friend's Heardle needs to use this game's clips in "Whose song?". */
export const songsFeed = () => {
  const { together } = read('extras.json'), names = read('audio.json')
  const feed = JSON.stringify(mainSongs(read('music.json')).map(({ id, title, url }) =>
    ({ title, url, audio: names[id], ...(together.includes(id) && { together: true }) })))
  return {
    name: 'heardle-songs-feed',
    configureServer: (server) => { server.middlewares.use('/songs.json', (_, res) => res.setHeader('Content-Type', 'application/json').setHeader('Access-Control-Allow-Origin', '*').end(feed)) },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'songs.json', source: feed }) },
  }
}
