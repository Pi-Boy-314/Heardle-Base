// The published site's mailbox: keeps players' feedback in the project's private Vercel Blob store.
// Set up once, see "Feedback" in docs/GUIDE.md. Until then it answers 503 and phones keep their feedback to try again later.
import { put } from '@vercel/blob';
import { clean } from './_clean.js';

const answer = (status) => new Response(null, { status });

export async function POST(request) {
    // Only our own pages may post here.
    const from = request.headers.get('origin');
    if (!URL.canParse(from) || new URL(from).host !== request.headers.get('host')) return answer(403);
    const text = await request.text();
    if (text.length > 60_000) return answer(413);
    let entries;
    try { entries = clean(JSON.parse(text)); } catch { return answer(400); }
    if (!entries.length) return answer(400);
    try {
        await put(`feedback/${new Date().toISOString()}.json`, JSON.stringify(entries), { access: 'private', addRandomSuffix: true, contentType: 'application/json' });
        return answer(204);
    } catch (error) {
        console.error('Feedback was not saved:', error.message);
        return answer(503);
    }
}
