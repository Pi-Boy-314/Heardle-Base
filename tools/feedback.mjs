// Reads players' feedback, one game after another.
//   npm run feedback            what came in while testing at home, and from the published site if this computer may read it
//   npm run feedback -- --days 7   only the last week
// For the published site, run `vercel env pull .env.local --environment production` first. That access lasts about 12 hours.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const count = (list) => Object.entries(list.reduce((all, x) => ({ ...all, [x]: (all[x] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

/** Plain text: per game the ratings, how its rounds went, and every note. */
export function report(entries, since = 0) {
    const latest = new Map(); // a rating sent first and words sent later share an id
    for (const e of entries.filter((e) => !e.round).sort((a, b) => a.at - b.at)) latest.set(e.id, e);
    const said = [...latest.values()].filter((e) => e.at >= since), rounds = entries.filter((e) => e.round), lines = [];
    for (const game of [...new Set([...said, ...rounds].map((e) => e.game))].sort()) {
        const mine = said.filter((e) => e.game === game), played = rounds.filter((e) => e.game === game);
        const felt = count(mine.flatMap((e) => e.felt)), answers = played.filter((e) => e.ms), right = answers.filter((e) => e.right);
        lines.push('', `${game}`);
        if (felt.length) lines.push(`  ${felt.map(([name, n]) => `${name} ${n}`).join(', ')}`);
        if (answers.length) lines.push(`  ${right.length} of ${answers.length} answers right, typically in ${((right.map((e) => e.ms).sort((a, b) => a - b)[right.length >> 1] ?? 0) / 1000).toFixed(1)} s`);
        for (const e of played.filter((e) => e.result)) lines.push(`  round: ${e.result}`);
        for (const e of mine.filter((e) => e.text)) lines.push(`  "${e.text.replace(/\n+/g, ' / ')}"`, `     ${[e.site, new Date(e.at).toISOString().slice(0, 10), e.device, e.felt.join(' + '), e.score].filter(Boolean).join(', ')}`);
    }
    return lines.join('\n').trim() || 'No feedback yet.';
}

async function published() {
    const { get, list } = await import('@vercel/blob');
    const all = [];
    let cursor;
    do {
        const page = await list({ prefix: 'feedback/', cursor });
        for (let i = 0; i < page.blobs.length; i += 10) {
            all.push(...(await Promise.all(page.blobs.slice(i, i + 10).map(async (blob) =>
                JSON.parse(await new Response((await get(blob.pathname, { access: 'private' })).stream).text())))).flat());
        }
        cursor = page.hasMore ? page.cursor : null;
    } while (cursor);
    return all;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const days = Number(process.argv[process.argv.indexOf('--days') + 1]);
    const since = process.argv.includes('--days') ? Date.now() - days * 864e5 : 0;
    const home = fs.existsSync('feedback/notes.jsonl') ? fs.readFileSync('feedback/notes.jsonl', 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
    if (home.length) console.log(`TESTING AT HOME\n\n${report(home, since)}\n`);
    if (fs.existsSync('.env.local')) process.loadEnvFile('.env.local');
    if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) console.log(`PUBLISHED SITE\n\n${report(await published(), since)}`);
    else console.log('Published site: not connected here. See "Feedback" in docs/GUIDE.md.');
}
