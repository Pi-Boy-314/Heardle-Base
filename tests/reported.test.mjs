import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'
import { registerHooks } from 'node:module'

registerHooks({ resolve: (what, context, next) => next(what.startsWith('@/') ? new URL(`../src/${what.slice(2)}.js`, import.meta.url).href : what, context) })
const saved = new Map()
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)) }
beforeEach(() => saved.clear())
const { forgive, report, reportedCount, without } = await import('../src/reported.js')
const list = ['a', 'b', 'c', 'd'], id = (x) => x

test('what was reported stays out of that game only', () => {
  report('drop', 'b'); report('drop', 'b')
  assert.deepEqual(without('drop', list, id, 3), ['a', 'c', 'd'])
  assert.deepEqual(without('blip', list, id, 3), list)
  assert.equal(reportedCount(), 1)
})
test('a game never runs out, and all can come back', () => {
  report('drop', 'a'); report('drop', 'b')
  assert.deepEqual(without('drop', list, id, 3), list)
  forgive()
  assert.equal(reportedCount(), 0)
  assert.deepEqual(without('drop', list, id, 1), list)
})
