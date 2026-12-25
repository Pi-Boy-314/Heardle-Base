// Players' feedback on its way out. It waits on the device until the site has it, so a train tunnel loses nothing.
import settings from '@/settings/settings.json';
import { readSaved, writeSaved } from '@/storage';
import { isLocal } from '@/playtest';

const waiting = () => readSaved('feedbackOutbox', []);
const device = /iPhone|iPad|Android/.exec(navigator.userAgent)?.[0] ?? (navigator.maxTouchPoints > 1 ? 'iPad' : 'Computer');

/** Put an entry { id, game, felt, text, score } in the outbox. The same id again replaces it. */
export function keep(entry) {
    writeSaved('feedbackOutbox', [...waiting().filter((e) => e.id !== entry.id), ...(entry.felt.length || entry.text ? [{ ...entry, at: Date.now() }] : [])].slice(-50));
}

/** Send what is waiting, one parcel at a time. True when it arrived. */
let last = Promise.resolve();
export const send = () => (last = last.then(post));
async function post() {
    // A page being closed may only send 64 KB.
    const entries = waiting().slice(0, 20), rounds = isLocal ? readSaved('playtestNotes', []).slice(0, 200) : [];
    if (!entries.length && !rounds.length) return true;
    try {
        const answer = await fetch('/api/feedback', {
            method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ site: settings['heardle-name'], device, entries, ...(rounds.length && { rounds }) }),
        });
        // 400 means it can never be saved; holding on to it would block everything after it.
        if (!answer.ok && answer.status !== 400) return false;
    } catch { return false; }
    // Something may have been added or changed meanwhile.
    writeSaved('feedbackOutbox', waiting().filter((e) => !entries.some((sent) => sent.id === e.id && sent.at === e.at)));
    if (rounds.length) writeSaved('playtestNotes', readSaved('playtestNotes', []).slice(rounds.length));
    return true;
}

/** Try whatever was left behind: now, when the page is put away, and when the connection returns. */
export function deliver() {
    send();
    addEventListener('online', () => send());
    document.addEventListener('visibilitychange', () => { if (document.hidden) send(); });
}
