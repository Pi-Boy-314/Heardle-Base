import assert from 'node:assert/strict'
import test from 'node:test'
import { albumsOf, choose, clean, forget, forSharing, MIN, ours, pack, prefs, rankWeights, restore, selection, setPrefs, titles, unpack, weighted, wipe } from '../src/prefs.js'
import { deal as blipDeal } from '../src/blip.js'
import { dealer } from '../src/challenge.js'
import { deal as mashDeal } from '../src/mashup.js'
import { deal as pairsDeal } from '../src/pairs.js'
import { mainSongs, versionGroups } from '../src/rapid.js'
import { deck as sameDeck } from '../src/samesong.js'
import { draw } from '../src/showdown.js'
import { pickCover } from '../src/brokenglass.js'
import { newRun, place, rightGap } from '../src/timeline.js'
import { demo } from './data.mjs'

/** A random source that is the same every run. */
function seeded(text) {
    let a = [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
    return () => {
        a = a + 0x6d2b79f5 | 0
        let t = Math.imul(a ^ a >>> 15, 1 | a)
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
        return ((t ^ t >>> 14) >>> 0) / 4294967296
    }
}
const read = demo;
const music = mainSongs(read('music')), { released, albums: listed } = read('extras'), audio = read('game-audio')
const album = listed[0].name
const only = (...albums) => clean({ only: true, albums })

/** A stand-in for localStorage. `full` makes every write of that key fail. */
function fake(start = {}, full) {
    const map = new Map(Object.entries(start))
    return {
        get length() { return map.size }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => map.get(k) ?? null,
        setItem(k, v) { if (k === full) throw new Error('full'); map.set(k, String(v)) }, removeItem: (k) => map.delete(k), map,
    }
}

/** How often each third of the songs (oldest, middle, newest) is picked. */
function thirds(picks) {
    const byDate = music.filter((s) => released[s.id]).sort((a, b) => released[a.id].localeCompare(released[b.id]))
    const third = new Map(byDate.map((s, i) => [s.id, Math.floor(i * 3 / byDate.length)]))
    const count = [0, 0, 0]
    for (const id of picks) if (third.has(id)) count[third.get(id)]++
    return count
}
const newerChoice = (seed) => choose('rapid', { music, released, p: clean({ newer: true }), random: seeded(seed) })

test('the newest third weighs about four times the oldest', () => {
    const w = rankWeights(music, released)
    const byDate = [...music].filter((s) => released[s.id]).sort((a, b) => released[a.id].localeCompare(released[b.id]))
    const n = Math.floor(byDate.length / 3), mean = (list) => list.reduce((sum, s) => sum + w.get(s.id), 0) / list.length
    const ratio = mean(byDate.slice(-n)) / mean(byDate.slice(0, n))
    assert.ok(ratio > 3.4 && ratio < 4.6, String(ratio))
})

test('favoring newer: one draw at a time, and every game’s own way of drawing', () => {
    const random = seeded('draws'), choice = choose('rapid', { music, released, p: clean({ newer: true }), random })
    const one = thirds(Array.from({ length: 6000 }, () => choice.first(music)[0].id))
    assert.ok(one[2] / one[0] > 3 && one[2] / one[0] < 5, `one draw ${one}`)
    // Taking several, as a round does: still clearly more often, and the old ones still come.
    const games = {
        rapid: (c, r) => { const next = dealer(() => c.last(r()), () => true); return Array.from({ length: 15 }, () => next().song.id) },
        blip: (c, r) => c.first(blipDeal(music, r)).slice(0, 10).map((s) => s.id),
        match: (c, r) => sameDeck(music, r, c.first).map((s) => s.id),
        pairs: (c, r) => pairsDeal(music, r, c.first).map((card) => card.song.id),
        showdown: (c, r) => draw(music, r, c.first),
    }
    for (const [name, play] of Object.entries(games)) {
        const c = choose('rapid', { music, released, p: clean({ newer: true }), random: seeded(name) })
        const rng = seeded(`${name}-deck`)
        const shuffle = () => { const out = [...music]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] } return out }
        const count = thirds(Array.from({ length: 400 }, () => play(c, name === 'rapid' ? shuffle : rng)).flat())
        const ratio = count[2] / count[0]
        assert.ok(ratio > 1.8 && ratio < 6, `${name} ${count}`)
        assert.ok(count[0] > 0, name)
    }
})

test('favoring newer in Timeline and Broken Glass', () => {
    const c = newerChoice('line'), random = seeded('line2')
    // Timeline keeps its songs far apart in time, which favors the old singles; over whole runs the lean still shows.
    const count = (weight) => thirds(Array.from({ length: 600 }, () => {
        let run = newRun(music, released, random, weight), seen = []
        for (let i = 0; i < 12 && run.next; i++) {
            seen.push(run.next.id)
            run = place(run, rightGap(run.line, run.next.date, 0), random).state
        }
        return seen
    }).flat())
    const plain = count(), leaning = count((song) => c.weight(song) ** 3)
    assert.ok(leaning[2] > plain[2] * 1.3 && leaning[0] < plain[0] * .85, `timeline ${plain} to ${leaning}`)
    const list = music.map((s) => ({ key: s.id, songs: [s] }))
    const covers = thirds(Array.from({ length: 3000 }, () => pickCover(list, {}, random, undefined, (x) => c.weight(x.songs[0])).key))
    assert.ok(covers[2] > covers[0] * 2.5, `glass ${covers}`)
})

test('without the choice every draw is as it was', () => {
    const c = choose('rapid', { music, released, p: clean({}) })
    assert.equal(c.first(music), music)
    assert.equal(c.last(music), music)
    assert.equal(c.only(music), music)
    assert.deepEqual([c.newer, c.own, c.mark, c.note, c.key('rapidBest')], [false, false, '', '', 'rapidBest'])
})

test('albums: every song is in one, singles together', () => {
    const groups = albumsOf(music, released)
    assert.equal(groups.reduce((n, g) => n + g.songs.length, 0), music.length)
    assert.equal(groups.at(-1).name, 'Singles')
    assert.ok(groups.slice(0, -1).every((g) => g.songs.length > 1))
})

test('album filter', () => {
    const c = choose('blip', { music, released, p: only(album) })
    const songs = c.only(music)
    assert.ok(songs.length >= MIN && songs.every((s) => s.album === album))
    assert.equal(c.mark, `Songs: only ${album}`)
    assert.equal(c.note, `Songs: only ${album}`)
    assert.ok(c.own)
})

test('at least twelve songs, or all of them stay in', () => {
    const small = albumsOf(music).filter((a) => a.songs.length < MIN && a.name !== 'Singles')[0]
    const picked = selection(music, only(small.name))
    assert.equal(picked.short, MIN - small.songs.length)
    assert.equal(picked.active, false)
    const c = choose('rapid', { music, released, p: only(small.name) })
    assert.equal(c.only(music).length, music.length)
    assert.equal(c.mark, '')
    assert.equal(selection(music, only()).short, MIN)
})

test('a game that cannot be played with the choice takes every song and says so', () => {
    const c = choose('mashup', { music, released, p: only(album), fits: () => false })
    assert.equal(c.only(music).length, music.length)
    assert.match(c.note, /more than your albums have/)
    assert.equal(c.own, false)
    assert.equal(c.key('mashupBest'), 'mashupBest')
})

test('a song added later joins its album without a visit to settings', () => {
    const added = [...music, { id: 'new-one', title: 'New one', album, art: '' }, { id: 'new-single', title: 'New single', album: 'Single', art: '' }, { id: 'ep-1', title: 'a', album: 'A new EP' }, { id: 'ep-2', title: 'b', album: 'A new EP' }]
    const ids = (p) => selection(added, p).songs.map((s) => s.id)
    assert.ok(ids(only(album)).includes('new-one'))
    assert.ok(!ids(only(album)).includes('ep-1'))
    const not = clean({ albums: [album] }) // everything but
    assert.ok(!ids(not).includes('new-one'))
    assert.ok(ids(not).includes('new-single') && ids(not).includes('ep-1'))
})

test('a game switched off, and a daily game, keep every song', () => {
    for (const [game, p] of [['blip', clean({ only: true, albums: [album], off: ['blip'], newer: true })], ['backwards', only(album)], ['cover', clean({ newer: true })]]) {
        const c = choose(game, { music, released, p })
        assert.equal(c.only(music).length, music.length)
        assert.equal(c.mark, '')
    }
})

test('damaged saved choices fall back to everything', () => {
    for (const raw of [null, undefined, 'x', 3, [], { albums: 'x', off: {}, volume: 9, newer: 'yes', only: 1 }]) {
        const p = clean(raw)
        assert.deepEqual([p.newer, p.only, p.albums, p.off, p.volume, p.rate, p.link], [false, false, [], [], 1, true, true])
    }
    forget() // no localStorage here at all
    assert.equal(prefs().volume, 1)
    assert.equal(clean({ volume: .5, rate: true }).volume, 1, 'the old start, never chosen')
    assert.equal(setPrefs({ volume: .5 }).volume, .5, 'chosen now')
    assert.equal(setPrefs({ volume: .2 }).volume, .2)
    assert.equal(prefs().volume, .2)
    forget()
})

test('what is shared says which songs', () => {
    const url = 'https://site.example/', text = `A Heardle: Blip 30/40\n🟩🟩\n${url}`
    assert.equal(forSharing(text, 'Songs: newer favored', url), `A Heardle: Blip 30/40\n🟩🟩\nSongs: newer favored\n${url}`)
    assert.equal(forSharing(text, '', url), text)
    assert.equal(forSharing(text, 'Songs: 3 albums', url, false), 'A Heardle: Blip 30/40\n🟩🟩\nSongs: 3 albums')
    // A challenge link is the point of the message, so it stays.
    assert.equal(forSharing(`Your turn:\n${url}#rapid?c=1`, '', url, false), `Your turn:\n${url}#rapid?c=1`)
    const two = albumsOf(music).filter((a) => a.name !== 'Singles').slice(0, 3).map((a) => a.name)
    assert.equal(choose('rapid', { music, released, p: only(...two) }).mark, 'Songs: 3 albums')
    assert.equal(choose('rapid', { music, released, p: clean({ only: true, albums: [album], newer: true }) }).mark, `Songs: only ${album}, newer favored`)
})

test('each choice keeps its own best', () => {
    const key = (p) => choose('rapid', { music, released, p }).key('rapidBest')
    const all = key(clean({})), a = key(only(album)), n = key(clean({ newer: true })), both = key(clean({ only: true, albums: [album], newer: true }))
    assert.equal(all, 'rapidBest')
    assert.equal(new Set([all, a, n, both]).size, 4)
    assert.equal(a, key(only(album)))
    assert.ok([a, n, both].every((k) => ours(k)))
})

test('the games can be played with what they accept', () => {
    // The checks the components use, against the real lists.
    for (const a of albumsOf(music)) {
        const songs = a.songs
        if (titles(songs) >= 10) assert.ok(blipDeal(songs).length >= 10)
        if (versionGroups(songs).length >= 4) assert.ok(versionGroups(songs).flat().length >= 8)
    }
    const fits = (songs) => Array.from({ length: 20 }, (_, i) => i).every((i) => mashDeal(audio.mashups, songs, seeded(`fits${i}`)).length >= 8)
    if (fits(music)) for (let i = 0; i < 500; i++) assert.ok(mashDeal(audio.mashups, music, seeded(`m${i}`)).length >= 8)
})

const ME = 'A Heardle'
const saved = {
    userStats: JSON.stringify([{ id: 1, isFinished: true }]), named: JSON.stringify({ ashes: 1 }), rapidBest: '12', 'rapidBest~1abc': '4',
    prefs: JSON.stringify({ newer: true }), stems: JSON.stringify({ day: 1, tries: [] }), feedbackOutbox: '[{"text":"private"}]', playtestNotes: '[]', other: '1',
}

test('a copy of your progress goes there and back', () => {
    const text = pack(fake(saved), ME)
    assert.ok(!/feedbackOutbox|playtestNotes|other|private/.test(text))
    const { data, error } = unpack(text, ME)
    assert.equal(error, undefined)
    assert.deepEqual(Object.keys(data).sort(), ['named', 'prefs', 'rapidBest', 'rapidBest~1abc', 'stems', 'userStats'])
    const other = fake({ blipBest: '3', feedbackOutbox: '[]' })
    assert.ok(restore(other, data))
    assert.equal(other.getItem('rapidBest'), '12')
    assert.equal(other.getItem('blipBest'), null) // replaced, not mixed
    assert.equal(other.getItem('feedbackOutbox'), '[]')
})

test('a copy that is rubbish, or somebody else’s, is refused', () => {
    for (const text of ['', 'hello', '{}', '[1]', 'null', '{"kind":"heardle-progress"}', JSON.stringify({ kind: 'heardle-progress', app: ME, v: 1, data: {} }),
        JSON.stringify({ kind: 'heardle-progress', app: ME, v: 9, data: { rapidBest: 1 } }), 'x'.repeat(3e6)]) assert.ok(unpack(text, ME).error, text.slice(0, 60))
    assert.match(unpack(pack(fake(saved), 'Another Heardle'), ME).error, /Another Heardle/)
    const odd = JSON.stringify({ kind: 'heardle-progress', app: ME, v: 1, data: { rapidBest: 'lots', userStats: {}, stems: {}, feedbackOutbox: [], __proto__x: 1, blipBest: 7 } })
    assert.deepEqual(unpack(odd, ME).data, { blipBest: 7 })
})

test('a full device leaves progress as it was, and starting over keeps unsent notes', () => {
    const store = fake({ rapidBest: '12', blipBest: '3' }, 'glassSize')
    assert.equal(restore(store, { rapidBest: 1, named: {}, glassSize: 9 }), false)
    assert.deepEqual([...store.map], [['rapidBest', '12'], ['blipBest', '3']])
    const mine = fake({ ...saved, 'userStats-damaged': 'x' })
    assert.ok(wipe(mine))
    assert.deepEqual([...mine.map.keys()].sort(), ['feedbackOutbox', 'other', 'playtestNotes'])
})

test('hearted mashups travel with the copy', () => {
    const { data } = unpack(pack(fake({ mashupHearts: '["ab12","cd34"]' }), ME), ME)
    assert.deepEqual(data, { mashupHearts: ['ab12', 'cd34'] })
    assert.ok(unpack(JSON.stringify({ kind: 'heardle-progress', app: ME, v: 1, data: { mashupHearts: [1] } }), ME).error)
})

test('the colors follow the device until the player picks', () => {
    for (const [saved, look] of [[null, 'auto'], [{ look: 'blue' }, 'auto'], [{ look: 'light' }, 'light'], [{ look: 'dark' }, 'dark']]) assert.equal(clean(saved).look, look);
});
