import assert from 'node:assert/strict';
import test from 'node:test';
import { clean, mask } from '../api/_clean.js';
import { POST } from '../api/feedback.js';
import { report } from '../tools/feedback.mjs';

const entry = { id: 'a1', at: 5, game: 'Rapid', felt: ['Fun'], text: 'More please', score: '7 of 9' };
const post = (body, origin = 'https://heardle.test') => POST(new Request('https://heardle.test/api/feedback', { method: 'POST', headers: { origin, host: 'heardle.test' }, body }));

test('swear words are masked whole, and look-alikes are left alone', () => {
    const rude = ['s', 'hit'].join(''), said = mask(`this is ${rude}, the bull${rude} of games`);
    assert.equal(said, 'this is s... the b... of games');
    for (const fine of ['The bass drop is classic', 'a glass castle', 'I assume so', 'hello from Scunthorpe', 'the scrapbook']) assert.equal(mask(fine), fine);
});

test('only known fields survive, at a sensible length', () => {
    const [saved] = clean({ site: 'Demo', device: 'iPhone', entries: [{ ...entry, text: 'x'.repeat(5000), extra: 1, felt: ['Fun', 3, {}] }] });
    assert.equal(saved.text.length, 1000);
    assert.deepEqual(saved.felt, ['Fun']);
    assert.ok(!('extra' in saved));
    assert.deepEqual(clean({ entries: [{ id: 'b', game: 'Rapid', felt: [], text: '  ' }, null, 'x', { text: 'no game' }] }), []);
    for (const odd of [null, 3, [], {}, { entries: 'x' }]) assert.deepEqual(clean(odd), []);
});

test('hidden control characters are removed; new lines, accents and emoji stay', () => {
    const [saved] = clean({ entries: [{ ...entry, text: 'red\u001b[31m Drû ✨\nnext' }] });
    assert.equal(saved.text, 'red[31m Drû ✨\nnext');
});

test('the mailbox turns away other sites, nonsense and floods', async () => {
    assert.equal((await post(JSON.stringify({ entries: [entry] }), 'https://elsewhere.test')).status, 403);
    assert.equal((await post('not json')).status, 400);
    assert.equal((await post('{"entries":[]}')).status, 400);
    assert.equal((await post('x'.repeat(70_000))).status, 413);
});

test('the report counts a rating once when words follow it', () => {
    const text = report([{ ...entry, text: '' }, { ...entry, at: 9, felt: ['Fun', 'Too easy'], site: 'Demo' }]);
    assert.match(text, /Fun 1, Too easy 1/);
    assert.match(text, /"More please"/);
    assert.equal(report([]), 'No feedback yet.');
});
