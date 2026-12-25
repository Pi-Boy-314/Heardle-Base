// A clip cut to the exact length, as its own WAV: half a second is then half a second on every phone,
// and a WAV in the shared <audio> element still plays with an iPhone's silent switch on.
const RATE = 22050;

/** The clip as one channel of samples. */
export async function load(url) {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(String(reply.status));
    const Offline = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
    const audio = await new Offline(1, 1, RATE).decodeAudioData(await reply.arrayBuffer());
    const data = new Float32Array(audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) audio.getChannelData(c).forEach((v, i) => { data[i] += v / audio.numberOfChannels; });
    return data;
}

export function wavUrl(data) {
    const view = new DataView(new ArrayBuffer(44 + data.length * 2));
    const text = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
    text(0, 'RIFF'); view.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, 'data'); view.setUint32(40, data.length * 2, true);
    data.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
}

/** A tiny silent clip, to claim the Start tap for the sound that comes after it. */
export const silence = () => wavUrl(new Float32Array(RATE / 20));
export { RATE };
