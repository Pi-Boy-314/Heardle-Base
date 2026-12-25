// Everything shared passes through here, so that a round with a choice of songs says so (`mark`, from
// pool.js: never given for daily games) and the link can be left out (Settings).
import settings from '@/settings/settings.json';
import { forSharing, prefs } from '@/prefs';

const tidy = (text, mark) => forSharing(text, mark, settings['site-url'], prefs().link);

/** Phones get their own share menu; computers copy. Resolves to true when the text was copied. */
export async function shareOrCopy(whole, mark) {
    const text = tidy(whole, mark);
    try {
        if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
            await navigator.share({ text });
            return false;
        }
    } catch {
        return false; // the menu was closed
    }
    return copyText(text);
}

/** Resolves to true when the text was copied. */
export async function copyText(whole) {
    const text = tidy(whole);
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // Browsers only offer the clipboard on https pages, so do it the old way.
        const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
        box.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
        document.body.append(box);
        box.select();
        box.setSelectionRange(0, text.length);
        const copied = document.execCommand('copy');
        box.remove();
        return copied;
    }
}
