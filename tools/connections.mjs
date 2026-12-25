#!/usr/bin/env node
/**
 * Checks the Weekly Connections puzzles in src/settings/connections.json: npm run connections
 *
 *   [ { "groups": [ { "name": "Songs about water", "songs": ["id", "id", "id", "id"] }, ... 4 groups ] }, ... ]
 *
 * Groups go from easiest to hardest. Song ids are the "id" values in music.json.
 */
import { pathToFileURL } from 'node:url'
import { readJson, settings } from './lib/files.mjs'

/** Every mistake in the puzzles, in words. */
export function mistakes(puzzles, music) {
  const songs = new Map(music.filter((s) => !s.extra).map((s) => [s.id, s]))
  const found = []
  puzzles.forEach((puzzle, p) => {
    const say = (text) => found.push(`Puzzle ${p + 1}: ${text}`)
    const groups = puzzle.groups ?? []
    if (groups.length !== 4) say(`it has ${groups.length} groups, it needs 4.`)
    const seen = new Set()
    for (const group of groups) {
      const ids = group.songs ?? []
      if (!group.name) say('a group has no name.')
      if (ids.length !== 4) say(`"${group.name}" has ${ids.length} songs, it needs 4.`)
      for (const id of ids) {
        if (!songs.has(id)) say(`"${id}" in "${group.name}" is not a song in the game.`)
        if (seen.has(id)) say(`"${id}" is used twice.`)
        seen.add(id)
      }
    }
    // Four songs from one album read as "that album", so no other song from it may be on the board.
    for (const group of groups) {
      const albums = new Set((group.songs ?? []).map((id) => songs.get(id)?.album))
      const [album] = albums
      if (albums.size !== 1 || !album || album === 'Single') continue
      for (const other of groups.filter((g) => g !== group)) {
        for (const id of (other.songs ?? []).filter((id) => songs.get(id)?.album === album)) {
          say(`"${group.name}" is all from "${album}", and so is "${id}" in "${other.name}", so it fits both.`)
        }
      }
    }
  })
  return found
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const puzzles = readJson(settings('connections.json'))
  const found = mistakes(puzzles, readJson(settings('music.json')))
  console.log(found.length ? found.join('\n') : puzzles.length ? `${puzzles.length} puzzles, no mistakes.` : 'No puzzles yet, so the game is hidden.')
  process.exit(found.length ? 1 : 0)
}
