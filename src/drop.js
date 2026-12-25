// Call the Drop: the rules. A build plays, goes silent, and the tap should land where the drop belongs.
// Also how the two clips are cut and joined. Pure, so tests can run it.
export const ROUND = 5, DROP = 5;
/** Seconds after the right moment until the drop comes by itself. */
export const PATIENCE = 1.5;

/** How long the silence before the drop is: 4 beats at first, then 8, as long as half of the `build` seconds can still be heard. */
export function silence(beat, n, build) {
    const long = 8 * beat;
    return n > 1 && long <= build / 2 + 0.01 ? long : 4 * beat;
}

/** Points for a tap `off` seconds from the drop (negative: early). Within 0.05 s is perfect; 0.65 s and more is nothing. */
export const points = (off) => Math.round(100 * Math.max(0, 1 - Math.max(0, Math.abs(off) - 0.05) / 0.6));

/** "Perfect", or how far off in plain words. */
export function verdict(off) {
    if (off === null) return 'The drop didn’t wait for you';
    const by = Math.abs(off).toFixed(2);
    return Math.abs(off) <= 0.05 ? 'Perfect' : `${by} seconds ${off < 0 ? 'early' : 'late'}`;
}

/** What is played to count along: the build, `quiet` seconds of nothing up to the drop, a little patience, then the drop. */
export function countIn(build, drop, quiet, rate) {
    const heard = build.length - Math.round(quiet * rate), out = new Float32Array(build.length + Math.round(PATIENCE * rate) + drop.length);
    out.set(build.subarray(0, heard));
    const fade = Math.min(heard, Math.round(rate * 0.02));
    for (let i = 0; i < fade; i++) out[heard - 1 - i] *= i / fade;
    out.set(drop, out.length - drop.length);
    return out;
}

// A clip is a tick, the build and the drop (tools/build_drops.py). AAC decoders leave different amounts of silence in
// front, so the tick says where the sound really starts: it sits LEAD - TICK seconds before it.
export const LEAD = 0.1, TICK = 0.02;
function start(data, rate) {
    const most = Math.min(data.length, Math.round(rate * 0.3));
    let i = 0;
    while (i < most && Math.abs(data[i]) <= 0.15) i++;
    if (i === most) throw new Error('No tick in this clip');
    let sum = 0, weighed = 0;
    for (let j = Math.max(0, i - Math.round(rate * 0.004)), end = j + Math.round(rate * 0.014); j < end; j++) {
        sum += data[j] ** 2;
        weighed += data[j] ** 2 * j;
    }
    return Math.round(weighed / sum + (LEAD - TICK) * rate);
}

/** One clip cut apart: the build (exactly `at` seconds), the drop after it, and the two as they are in the song. */
export function cut(data, at, rate) {
    const from = start(data, rate), mid = from + Math.round(at * rate);
    const full = data.slice(from, mid + DROP * rate);
    return { build: full.subarray(0, mid - from), drop: full.subarray(mid - from), full };
}

export function shareText(name, scores, url) {
    const squares = scores.map((n) => (n >= 90 ? '🟩' : n >= 40 ? '🟨' : '🟥')).join('');
    return `${name} Heardle: Call the Drop ${scores.reduce((a, b) => a + b, 0)}/${ROUND * 100}\n${squares}\n${url}`;
}
