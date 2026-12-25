import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { clean } from '../api/_clean.js'

const read = (path) => readFileSync(new URL(`../src/components/${path}`, import.meta.url), 'utf8')
const games = readdirSync(new URL('../src/components/games', import.meta.url)).map((f) => `games/${f}`)

test('every reason to report a song arrives whole', () => {
  let seen = 0
  for (const file of [...games, 'ResultPage.vue']) {
    const text = read(file)
    if (!text.includes('<SongReport')) continue
    seen++
    for (const list of [...text.matchAll(/:reasons="(\[[^"]*\])"/g), ...text.matchAll(/const WRONG = (\[.*?\]);/g)].map((m) => Function(`return ${m[1]}`)())) {
      const [entry] = clean({ entries: [{ id: 'song-1', game: 'Mashup: a song', felt: list, text: '', score: 'A | b' }] })
      assert.deepEqual(entry.felt, list, file)
    }
  }
  assert.equal(seen, 8)
})
