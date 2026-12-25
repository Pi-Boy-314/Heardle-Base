import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countIn, cut, DROP, LEAD, PATIENCE, points, shareText, silence, TICK, verdict } from '../src/drop.js';
import { demo } from './data.mjs'
const audio = demo('game-audio');

test('the silence is counted in beats, and at least half the build is heard', () => {
    assert.equal(silence(0.5, 0, 8), 2);
    assert.equal(silence(0.5, 3, 8), 4);
    assert.equal(silence(0.75, 3, 12), 6);
    assert.equal(silence(0.75, 3, 9), 3);
});
test('every drop has whole bars of build and a steady tempo', () => {
    for (const d of audio.drops) {
        const bars = d.at / (4 * d.beat);
        assert.ok(Math.abs(bars - Math.round(bars)) * 4 * d.beat < 0.002, `${d.id}: ${bars} bars`);
        assert.ok(d.at > 5 && d.at < 13, d.id);
        assert.ok(Math.abs(d.bpm - 60 / d.beat) < 0.01, d.id);
        for (const n of [0, 4]) assert.ok(silence(d.beat, n, d.at) <= d.at / 2 + 0.01, d.id);
    }
});
test('points fall off evenly on both sides', () => {
    assert.equal(points(0), 100);
    assert.equal(points(-0.05), 100);
    assert.equal(points(0.35), points(-0.35));
    assert.equal(points(0.35), 50);
    assert.equal(points(2), 0);
});
test('what it says', () => {
    assert.equal(verdict(0.03), 'Perfect');
    assert.equal(verdict(-0.21), '0.21 seconds early');
    assert.equal(verdict(null), 'The drop didn’t wait for you');
});
test('build, silence, patience, drop', () => {
    const rate = 1000, one = (s) => new Float32Array(s * rate).fill(0.5), out = countIn(one(8), one(5), 2, rate);
    assert.equal(out.length, (8 + PATIENCE + 5) * rate);
    assert.equal(out[5000], 0.5);
    assert.ok(out.subarray(6000, 9500).every((v) => v === 0));
    assert.equal(out[9500], 0.5);
});
test('the tick finds the start, however much padding the decoder left', () => {
    const rate = 44100, at = 7.5;
    for (const padding of [0, 0.048, 0.093]) {
        const data = new Float32Array(Math.round((padding + LEAD + at + DROP + 0.05) * rate));
        const from = Math.round((padding + LEAD) * rate), middle = Math.round((padding + TICK) * rate), half = Math.round(0.003 * rate);
        for (let i = -half; i <= half; i++) data[middle + i] = 0.6 * Math.cos(Math.PI * i / (2 * half)) ** 2 * Math.cos(2 * Math.PI * 1500 * i / rate);
        data[from + Math.round(at * rate)] = 0.9; // the first kick
        const clip = cut(data, at, rate), where = clip.drop.indexOf(Math.fround(0.9));
        assert.ok(Math.abs(where) <= 2, `${padding}: ${where}`);
        assert.equal(clip.build.length, at * rate);
        assert.equal(clip.full.length, (at + DROP) * rate);
    }
    assert.throws(() => cut(new Float32Array(rate), at, rate));
});
test('share text', () => assert.equal(shareText('Demo Singer', [100, 55, 0, 90, 40], 'https://x'), 'Demo Singer Heardle: Call the Drop 285/500\n🟩🟨🟥🟩🟨\nhttps://x'));
