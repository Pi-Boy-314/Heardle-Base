// Clips as plain numbers, and numbers as something an <audio> can play. iPhones mute Web Audio with the
// ring switch but not <audio>, so joined sounds are made into small WAV files.
export const RATE = 44100;

/** One clip, decoded to one channel. */
export async function samples(url) {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(String(reply.status));
    const Offline = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
    const audio = await new Offline(1, 1, RATE).decodeAudioData(await reply.arrayBuffer());
    const data = new Float32Array(audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) audio.getChannelData(c).forEach((v, i) => { data[i] += v / audio.numberOfChannels; });
    return data;
}

/** The numbers as a WAV file. */
export function wavFile(data) {
    const view = new DataView(new ArrayBuffer(44 + data.length * 2));
    const text = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
    text(0, 'RIFF'); view.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, 'data'); view.setUint32(40, data.length * 2, true);
    data.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    return new Blob([view], { type: 'audio/wav' });
}
/** { url, seconds } to play. Give the url back with URL.revokeObjectURL when done. */
export const wav = (data) => ({ url: URL.createObjectURL(wavFile(data)), seconds: data.length / RATE });
