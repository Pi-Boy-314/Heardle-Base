#!/usr/bin/env node
/**
 * The sounds for Stems, Call the Drop and Mashup, made from the full songs `npm run songs:add` left in songs-full/.
 *
 *   npm run songs:games
 *   npm run songs:games -- --from <folder of full songs> --stems <folder with htdemucs/ in it>
 *
 * Safe to run again: what was worked out before is kept (songs-parts/). Songs already split in
 * songs-stems/ are not split again. The first run downloads the sound models and takes a long time.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { file, missing, ROOT } from './lib/files.mjs'

const { values: options } = parseArgs({ options: { from: { type: 'string', default: 'songs-full' }, stems: { type: 'string', default: 'songs-stems' } } })
const stop = (message) => { console.error(message); process.exit(1) }

const absent = missing(['uv', 'ffmpeg'])
if (absent.length) stop(absent.join('\n'))
const full = path.resolve(ROOT, options.from), stems = path.resolve(ROOT, options.stems), work = file('songs-parts')
if (!fs.existsSync(full)) stop(`There are no full songs in ${full}. Run npm run songs:add first.`)

const DROPS = ['beat-this', 'soundfile', 'scipy', 'einops', 'rotary-embedding-torch', 'torchaudio']
const steps = [
  ['build_game_audio.py', ['demucs', 'soundfile', 'numpy'], ['--stems', stems]],
  ['build_drops.py', DROPS, []],
  ['build_mashups.py', ['demucs', 'python-stretch', ...DROPS], ['--stems', stems]],
]
for (const [script, needs, extra] of steps) {
  console.log(`\n${script}`)
  const args = ['run', '--python', '3.12', ...needs.flatMap((n) => ['--with', n]), 'python', file('tools', script), full, '--work', work, ...extra]
  if (spawnSync('uv', args, { stdio: 'inherit' }).status !== 0) stop(`${script} stopped with an error. Running npm run songs:games again continues where it was.`)
}
console.log('\nDone. A game with too few sounds stays hidden. Try them with: npm run dev')
