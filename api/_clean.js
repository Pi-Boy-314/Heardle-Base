// Checks and tidies feedback before it is saved, for the published site and for `npm run playtest` alike.
// Swear words are masked here, so they are never stored or shown to whoever reads it.
import { RegExpMatcher, DataSet, englishDataset, englishRecommendedTransformers, pattern } from 'obscenity';

const words = new DataSet().addAll(englishDataset);
for (const word of [pattern`|crap`, pattern`|damn`]) words.addPhrase((phrase) => phrase.addPattern(word));
const matcher = new RegExpMatcher({ ...words.build(), ...englishRecommendedTransformers });

/** Swear words keep their first letter: "f...". */
export function mask(text) {
    const bad = matcher.getAllMatches(text);
    return text.replace(/\S+/g, (word, at) => bad.some((m) => m.startIndex < at + word.length && m.endIndex >= at) ? `${word[0]}...` : word);
}

// Hidden characters could disturb the screen of whoever reads this in a terminal.
const plain = (value, most) => typeof value !== 'string' ? '' : mask([...value.replace(/\r\n?/g, '\n').replace(/[^\P{C}\n]/gu, '')].slice(0, most).join('').trim());

/** The entries worth saving, with nothing in them but the fields we know. */
export function clean(body) {
    if (!Array.isArray(body?.entries)) return [];
    return body.entries.slice(0, 50).map((e) => ({
        id: plain(e?.id, 40), at: Number.isFinite(e?.at) ? e.at : 0, site: plain(body.site, 40), device: plain(body.device, 20),
        game: plain(e?.game, 40), felt: Array.isArray(e?.felt) ? e.felt.slice(0, 6).map((f) => plain(f, 20)).filter(Boolean) : [],
        text: plain(e?.text, 1000), score: plain(e?.score, 120),
    })).filter((e) => e.id && e.game && (e.felt.length || e.text));
}
