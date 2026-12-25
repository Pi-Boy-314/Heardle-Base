#!/usr/bin/env node
/**
 * Download, verify and cut the audio for every song in music.json.
 *
 *   node tools/build_audio.mjs                 # only songs that are new or changed
 *   node tools/build_audio.mjs --only ashes    # just these ids (comma separated)
 *   node tools/build_audio.mjs --force         # redo everything
 *   node tools/build_audio.mjs --keep <folder> # leave the full songs there, and use the ones already there
 *   node tools/build_audio.mjs --report        # print the last results, no downloads
 *
 * For each song it:
 *   1. downloads the full audio from the song's YouTube link to a temp folder
 *   2. compares that audio with Deezer's official 30-second preview of the song,
 *      which catches a wrong video, a remix standing in for the original, or a
 *      livestream. Lyrics cannot do this: a remix has the same words.
 *   3. finds the first audible moment, so the 1-second guess is never silence
 *   4. cuts the 32-second daily clip and three 10-second Rapid mode snippets
 *   5. deletes the full download, unless --keep <folder> says where to leave it, named by the song's id
 *
 * Output
 *   public/audio/<name>.m4a, <name>-1..3.m4a   the clips (not in git)
 *   src/settings/audio.json                    song id -> <name>, read by the game
 *   tools/audio-report.json                    what was checked, and the result
 *
 * <name> is a hash of the song id and its video, so it gives nothing away in the
 * browser's network tab, and changing a song's link automatically produces a new
 * file instead of silently keeping the old clip.
 *
 * Only use music you have the right to use.
 * Needs yt-dlp and ffmpeg on PATH. No npm packages.
 */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { deezer } from './lib/deezer.mjs'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = (...p) => path.join(ROOT, ...p)
const readJson = (p, fallback) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback)
const writeJson = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n')

const args = process.argv.slice(2)
const flag = (n) => args.includes(n)
const value = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)

const keep = value('--keep')
const RECIPE = 'v1' // bump when the cutting rules below change, to rebuild everything
const CLIP_SECONDS = 32
const SNIPPETS = 3
const SNIPPET_SECONDS = 10
const RATE = 8000 // analysis sample rate
const MATCH = 0.6 // at or above: same recording. Measured: right songs 0.83-0.97, wrong songs 0.07-0.19.

const artist = readJson(file('tools', 'artist.json'))
const listed = new Map(readJson(file('song-list.json'), { songs: [] }).songs.map((s) => [s.id, s]))
const music = readJson(file('src', 'settings', 'music.json'))
const reportPath = file('tools', 'audio-report.json')
const manifestPath = file('src', 'settings', 'audio.json')
const report = readJson(reportPath, {})
const manifest = readJson(manifestPath, {})
const audioDir = file('public', 'audio')

const run = (cmd, argv, opts = {}) =>
  new Promise((resolve, reject) =>
    execFile(cmd, argv, { maxBuffer: 1 << 29, ...opts }, (err, out, stderr) =>
      err ? reject(new Error(String(stderr || err).trim().split('\n').pop().slice(0, 200))) : resolve(out)))

export const videoId = (url) => url.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1]
const startParam = (url) => {
  const m = url.match(/[?&](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?/)
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0
}
const nameFor = (t) => createHash('sha1').update(`${t.id}|${videoId(t.url)}|${startParam(t.url)}|${RECIPE}`).digest('hex').slice(0, 12)
const filesFor = (name) => [`${name}.m4a`, ...Array.from({ length: SNIPPETS }, (_, i) => `${name}-${i + 1}.m4a`)]

// --- Sound comparison ---------------------------------------------------------

const N = 1024, HOP = 512, BANDS = 24
const COS = new Float32Array(N / 2), SIN = new Float32Array(N / 2), HANN = new Float32Array(N)
for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos((2 * Math.PI * i) / N); SIN[i] = -Math.sin((2 * Math.PI * i) / N) }
for (let i = 0; i < N; i++) HANN[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)
const EDGES = Array.from({ length: BANDS + 1 }, (_, b) => Math.round(6 * (460 / 6) ** (b / BANDS)))

const REV = Uint16Array.from({ length: N }, (_, i) => parseInt(i.toString(2).padStart(10, '0').split('').reverse().join(''), 2))
const re = new Float32Array(N), im = new Float32Array(N)

/** Power spectrum of one window, left in `re` (reuses buffers: this is the hot loop). */
function spectrum(x, o) {
  im.fill(0)
  for (let i = 0; i < N; i++) re[REV[i]] = x[o + i] * HANN[i]
  for (let s = 2, step = N / 2; s <= N; s *= 2, step >>= 1)
    for (let k = 0; k < N; k += s)
      for (let j = 0, w = 0; j < s / 2; j++, w += step) {
        const a = k + j, b = a + s / 2
        const tr = re[b] * COS[w] - im[b] * SIN[w], ti = re[b] * SIN[w] + im[b] * COS[w]
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti
      }
  for (let i = 0; i < N / 2; i++) re[i] = re[i] * re[i] + im[i] * im[i]
}

/**
 * Per-frame loudness change in each frequency band. Using the *change* rather
 * than the level is what separates recordings: two different songs share a
 * similar overall balance, but not the same moment-to-moment movement.
 */
export function fingerprint(x, offset = 0) {
  const frames = Math.max(0, Math.floor((x.length - offset - N) / HOP) + 1)
  const e = new Float32Array(frames * BANDS), d = new Float32Array(frames * BANDS)
  for (let f = 0; f < frames; f++) {
    spectrum(x, offset + f * HOP)
    for (let b = 0; b < BANDS; b++) {
      let s = 0
      for (let i = EDGES[b]; i < Math.max(EDGES[b + 1], EDGES[b] + 1); i++) s += re[i]
      e[f * BANDS + b] = Math.log(s + 1e-4)
      if (f) d[f * BANDS + b] = e[f * BANDS + b] - e[(f - 1) * BANDS + b]
    }
  }
  return { frames, d }
}

/**
 * Best match of a preview anywhere inside a song: {score 0..1, at seconds}.
 * Tries four sub-frame offsets, since a half-frame slip alone can halve the score.
 */
export function compare(preview, song) {
  const hay = fingerprint(song)
  return [0, 128, 256, 384].map((o) => findIn(fingerprint(preview, o), hay)).sort((a, b) => b.score - a.score)[0]
}

function findIn(needle, hay) {
  const L = Math.min(needle.frames, hay.frames), out = { score: 0, at: 0 }
  if (L < 60) return out
  let nn = 0
  for (let i = 0; i < L * BANDS; i++) nn += needle.d[i] ** 2
  const cum = new Float64Array(hay.frames + 1)
  for (let f = 0; f < hay.frames; f++) {
    let s = 0
    for (let b = 0; b < BANDS; b++) s += hay.d[f * BANDS + b] ** 2
    cum[f + 1] = cum[f] + s
  }
  for (let lag = 0; lag <= hay.frames - L; lag++) {
    let c = 0
    const o = lag * BANDS
    for (let i = 0; i < L * BANDS; i++) c += needle.d[i] * hay.d[o + i]
    const score = c / Math.sqrt(nn * (cum[lag + L] - cum[lag]) + 1e-9)
    if (score > out.score) { out.score = score; out.at = (lag * HOP) / RATE }
  }
  return out
}

export async function decode(p) {
  const raw = await run('ffmpeg', ['-v', 'error', '-i', p, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { encoding: 'buffer' })
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)))
}

const loudness = (x, from, len) => {
  let s = 0
  const a = Math.max(0, Math.round(from * RATE)), b = Math.min(x.length, a + Math.round(len * RATE))
  for (let i = a; i < b; i++) s += x[i] ** 2
  return 10 * Math.log10(s / Math.max(1, b - a) + 1e-12)
}

function firstSound(x, from) {
  for (let t = from; t < x.length / RATE; t += 0.05) if (loudness(x, t, 0.05) > -50) return Math.max(from, t - 0.05)
  return from
}

/** One snippet from each third of the song, chosen from its fuller moments. */
function pickSnippets(x, start, name, songSeconds) {
  // Some videos run on into another track; stay within the song's real length.
  const total = Math.min(x.length / RATE, start + (songSeconds ?? Infinity)), lo = start + 5, hi = total - SNIPPET_SECONDS - 5
  let seed = parseInt(name.slice(0, 8), 16)
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  return Array.from({ length: SNIPPETS }, (_, i) => {
    const w = Math.max(0, hi - lo) / SNIPPETS
    const tries = Array.from({ length: 8 }, () => lo + w * (i + rnd())).map((t) => ({ t, db: loudness(x, t, SNIPPET_SECONDS) }))
    const best = Math.max(...tries.map((c) => c.db))
    return Math.max(0, tries.find((c) => c.db >= best - 4).t)
  })
}

// --- The official preview -----------------------------------------------------

/** Where Deezer keeps the 30-second preview of a listed song. The address changes, so it is asked for each time. */
async function previewOf(id) {
  const reply = id ? await deezer(`track/${id}`) : null
  return reply?.preview ? { id, preview: reply.preview, duration: reply.duration } : null
}

// --- One song -----------------------------------------------------------------

async function build(track, encoder) {
  const name = nameFor(track), vid = videoId(track.url)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'heardle-'))
  const entry = { video: vid }
  try {
    const download = () => run('yt-dlp', ['-q', '--no-warnings', '--no-playlist', '--socket-timeout', '20', '--retries', '3', '--match-filter', 'duration<1200',
      '-f', 'bestaudio', '-o', path.join(tmp, 'full.%(ext)s'), `https://www.youtube.com/watch?v=${vid}`])
    // YouTube sometimes refuses a request that works a few seconds later.
    const kept = keep && fs.readdirSync(keep).find((f) => path.parse(f).name === track.id)
    if (kept) fs.copyFileSync(path.join(keep, kept), path.join(tmp, `full${path.extname(kept)}`))
    else await download().catch(() => new Promise((r) => setTimeout(r, 6000)).then(download))
    const full = fs.readdirSync(tmp).find((f) => f.startsWith('full.'))
    if (!full) return { ...entry, result: 'WRONG VIDEO', why: 'over 20 minutes long, so not a song' }
    const src = path.join(tmp, full), x = await decode(src)
    if (keep && !kept) fs.copyFileSync(src, path.join(keep, track.id + path.extname(full)))
    entry.seconds = Math.round(x.length / RATE)

    const dz = await previewOf(listed.get(track.id)?.deezer)
    if (dz) {
      const pv = path.join(tmp, 'preview.mp3')
      fs.writeFileSync(pv, Buffer.from(await (await fetch(dz.preview, { signal: AbortSignal.timeout(20000) })).arrayBuffer()))
      const { score, at } = compare(await decode(pv), x)
      Object.assign(entry, { deezer: dz.id, score: +score.toFixed(2), result: score >= MATCH ? 'ok' : 'SOUNDS DIFFERENT' })
      if (score >= MATCH) entry.previewAt = Math.round(at)
    } else entry.result = 'not on Deezer, check by ear'

    const start = firstSound(x, startParam(track.url))
    entry.start = +start.toFixed(2)
    fs.mkdirSync(audioDir, { recursive: true })
    const cut = (from, len, out, extra) =>
      run('ffmpeg', ['-v', 'error', '-y', '-ss', from.toFixed(3), '-t', String(len), '-i', src, '-vn', '-map_metadata', '-1',
        '-c:a', encoder, ...extra, '-movflags', '+faststart', path.join(audioDir, out)])
    const [clip, ...snips] = filesFor(name)
    // Vercel takes 100 MB of files, so an artist with many songs ("smallClips" in artist.json) gets a leaner encoding.
    await cut(start, CLIP_SECONDS, clip, ['-ac', '2', '-ar', '44100', ...(artist.smallClips && encoder === 'aac_at' ? ['-profile:a', '4', '-b:a', '56k'] : ['-b:a', '80k'])])
    const spots = pickSnippets(x, start, name, dz?.duration)
    await Promise.all(snips.map((f, i) => cut(spots[i], SNIPPET_SECONDS, f,
      ['-ac', '1', '-ar', '44100', ...(encoder === 'aac_at' ? ['-profile:a', '4', '-b:a', '32k'] : ['-b:a', '48k']), '-af', `afade=t=in:d=0.04,afade=t=out:st=${SNIPPET_SECONDS - 0.15}:d=0.15`])))
    entry.name = name
  } catch (e) {
    entry.result = 'FAILED'
    entry.why = e.message
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  return entry
}

function save() {
  const inOrder = (o) => Object.fromEntries(music.filter((t) => o[t.id]).map((t) => [t.id, o[t.id]]))
  writeJson(manifestPath, inOrder(manifest))
  writeJson(reportPath, inOrder(report))
}

function summary() {
  const checked = music.filter((t) => report[t.id]), odd = checked.filter((t) => report[t.id].result !== 'ok')
  console.log(`\n${checked.length - odd.length} of ${music.length} songs confirmed against Deezer's own audio, ${music.length - checked.length} not checked yet.`)
  for (const t of odd) {
    const r = report[t.id]
    console.log(`  ${r.result}${r.score != null ? ` (${r.score})` : ''}: ${t.title} [${t.album}]  ${t.url}${r.why ? `  ${r.why}` : ''}`)
  }
}

async function main() {
  if (flag('--report')) return summary()
  const only = value('--only')?.split(',')
  const todo = music.filter((t) => {
    if (only && !only.includes(t.id)) return false
    const name = nameFor(t)
    return flag('--force') || only || manifest[t.id] !== name || !filesFor(name).every((f) => fs.existsSync(path.join(audioDir, f)))
  })
  console.log(`${todo.length} of ${music.length} songs need audio.`)
  if (todo.length) {
    const encoder = String(await run('ffmpeg', ['-hide_banner', '-encoders'])).includes('aac_at') ? 'aac_at' : 'aac'
    const jobs = Math.min(todo.length, Number(value('--jobs', Math.max(2, Math.min(4, os.cpus().length - 4)))))
    const queue = [...todo]
    let done = 0
    await Promise.all(Array.from({ length: jobs }, () => new Promise((resolve, reject) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { argv: args })
      const next = () => (queue.length ? worker.postMessage({ track: queue.shift(), encoder }) : worker.terminate().then(resolve))
      worker.on('error', reject)
      worker.on('message', ({ track, entry }) => {
        const { name, ...rest } = entry
        report[track.id] = rest
        if (name) manifest[track.id] = name
        else delete manifest[track.id]
        if (rest.result !== 'ok') console.log(`  ${track.title}: ${rest.result} ${rest.score ?? rest.why ?? ''}`)
        if (++done % 20 === 0) { save(); console.log(`  ... ${done}/${todo.length}`) }
        next()
      })
      next()
    })))
    save()
  }
  summary()
}

if (!isMainThread) {
  parentPort.on('message', async ({ track, encoder }) =>
    parentPort.postMessage({ track, entry: await build(track, encoder) }))
} else if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
