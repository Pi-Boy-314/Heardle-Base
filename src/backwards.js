// Plays a song backwards without needing a second set of audio files: the clips
// are decoded, flipped and re-packed as a WAV in the browser. A WAV in a normal
// audio element (not Web Audio) still plays when an iPhone's silent switch is on.
const RATE = 22050;

async function samples(url) {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(String(reply.status));
    const Offline = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
    const decoded = await new Offline(1, 1, RATE).decodeAudioData(await reply.arrayBuffer());
    const mix = new Float32Array(decoded.length);
    for (let c = 0; c < decoded.numberOfChannels; c++) decoded.getChannelData(c).forEach((v, i) => { mix[i] += v / decoded.numberOfChannels; });
    return mix;
}

function wav(data) {
    const view = new DataView(new ArrayBuffer(44 + data.length * 2));
    const text = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
    text(0, 'RIFF'); view.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, 'data'); view.setUint32(40, data.length * 2, true);
    data.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
}

/** Each clip flipped, one after the other; and the same clips the right way round. */
export async function flipped(urls) {
    const parts = await Promise.all(urls.map(samples));
    const join = (list) => {
        const out = new Float32Array(list.reduce((n, p) => n + p.length, 0));
        let at = 0;
        for (const p of list) { out.set(p, at); at += p.length; }
        return out;
    };
    const forwards = wav(join(parts));
    return { backwards: wav(join(parts.map((p) => p.slice().reverse()))), forwards };
}
