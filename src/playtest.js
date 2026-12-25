// What differs between testing at home and the published site, and notes on how each round went.
import { readSaved, writeSaved } from '@/storage';

// True for `npm run dev` and `npm run playtest`, never for the published site.
export const isLocal = import.meta.env.MODE !== 'production';
/** The other Heardle's address. Locally the two games sit on neighbouring ports: 5173 and 5174, or 4173 and 4174. */
export function siteUrl(published) {
    const port = Number(location.port);
    return isLocal ? `http://${location.hostname}:${port % 2 ? port + 1 : port - 1}/` : published;
}

const results = new Map();
/** Remember what happened in a round. The result goes along with feedback; the rest is only kept while testing at home. */
export function note(game, entry) {
    if (entry.result) results.set(game, entry.result);
    if (isLocal) writeSaved('playtestNotes', [...readSaved('playtestNotes', []), { game, ...entry }].slice(-600));
}
export const lastResult = (game) => results.get(game) ?? '';
