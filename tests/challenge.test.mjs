import assert from 'node:assert/strict'
import test from 'node:test'
import { dealer, fingerprint, readCode, swapOut, writeCode } from '../src/challenge.js'
import { mainSongs, baseTitle, makeQuestion, shuffled } from '../src/rapid.js'
import { demo } from './data.mjs'

const read = (file) => demo(file.replace('.json', ''))
const music = mainSongs(read('music.json'))
const rng = (...label) => {
  let h = 2166136261
  for (const ch of label.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => ((h = Math.imul(h ^ (h >>> 13), 1540483477) + 1 | 0) >>> 0) / 4294967296
}

test('a challenge comes back out of its link, hard mode and days included', () => {
  const sent = { seed: 'k3j9q', score: 14, hard: true, print: fingerprint(['b', 'a']), days: [342, 343] }
  const code = writeCode(sent)
  assert.match(code, /^[0-9a-z.]+$/)
  assert.deepEqual(readCode(`#rapid?c=${code}`, 'rapid'), { code, ...sent })
  assert.equal(fingerprint(['a', 'b']), sent.print)
})

test('damaged and nonsense links are no challenge', () => {
  const code = writeCode({ seed: 'abc', score: 3, hard: false, print: 'zz', days: [1] })
  for (const address of ['', '#rapid', '#rapid?c=', '#rapid?c=hello', '#rapid?x=1', `#rapid?c=${code.slice(0, -1)}`,
    `#rapid?c=${code.replace('.3.', '.30.')}`, `#rapid?c=${code}x.`, `#versions?c=${code}`]) assert.equal(readCode(address, 'rapid'), null, address)
})

function run(seed, out, count = 40) {
  const draw = dealer((lap) => shuffled(music, rng(seed, 'deck', lap)), (song) => !out.has(song.id))
  return Array.from({ length: count }, () => {
    const { song, number } = draw()
    const { options } = makeQuestion(song, music, { random: rng(seed, number) })
    return { number, right: song.id, options: swapOut(options.map((s) => ({ id: s.id, label: s.title })), out, shuffled(music, rng(seed, number, 'spare'))) }
  })
}

test('leaving a song out changes nothing else', () => {
  const whole = run('s', new Set())
  const secret = whole[4].right
  const without = run('s', new Set([secret]), 39)
  for (const q of without) {
    const same = whole.find((w) => w.number === q.number)
    assert.equal(q.right, same.right)
    assert.notEqual(q.right, secret)
    q.options.forEach((o, i) => same.options[i].id === secret ? assert.notEqual(o.id, secret) : assert.equal(o.id, same.options[i].id))
    assert.equal(new Set(q.options.map((o) => baseTitle(o.label))).size, 6)
  }
  assert.deepEqual(without.map((q) => q.number), whole.map((q) => q.number).filter((n) => whole[n].right !== secret).slice(0, 39))
})
