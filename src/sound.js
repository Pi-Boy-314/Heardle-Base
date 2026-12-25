// One <audio> element for the games. iPhones only allow sound from an element that a tap
// has started, so call play() or unlock() straight from the Start tap.
import { volume } from '@/prefs';

const audio = new Audio();
let playing = false;

/** Plays `url(part)`. `next(part)`, if given, says which part follows when one ends; without it, onEnd() is told. onError(e) if it cannot play. */
export function play(url, { part, next, onStart, onEnd, onError } = {}) {
    stop();
    playing = true;
    const begin = (p) => {
        audio.volume = volume(); // Settings (iPhones keep to their own buttons)
        audio.src = typeof url === 'function' ? url(p) : url;
        audio.onended = next ? () => begin(next(p)) : onEnd ?? null;
        audio.onerror = () => onError?.();
        audio.onplaying = () => onStart?.();
        audio.play().catch((e) => { if (e?.name !== 'AbortError') onError?.(e); });
    };
    begin(part);
}

/** Seconds into what is playing, by the sound's own clock. */
export const time = () => audio.currentTime;

export function stop() {
    playing = false;
    audio.onended = audio.onerror = audio.onplaying = null;
    audio.pause();
}

/** Claims the tap for sound that starts later. */
export function unlock(url) {
    stop();
    audio.src = url;
    audio.play().then(() => { if (!playing) audio.pause(); }, () => {});
}

document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.pause();
    else if (playing) audio.play().catch(() => {});
});
