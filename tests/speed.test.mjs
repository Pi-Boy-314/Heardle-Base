// A budget for the start page, checked from the source so that no build is needed. The settings are left
// out: their size depends on the artist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET = 85_400; // about 81,400 when set
/** Everything a file brings along at once: its `import` lines, followed to the end. `import()` is for later. */
function startsWith(entries) {
    const src = new URL('../src/', import.meta.url), files = new Map(), packages = new Set();
    const visit = (url) => {
        if (files.has(url.href)) return;
        const text = readFileSync(url, 'utf8');
        files.set(url.href, text);
        for (const [, name] of text.matchAll(/^import\s(?:[^'";]*?\sfrom\s)?\s*['"]([^'"]+)['"]/gm)) {
            if (name.startsWith('@/settings/')) continue;
            if (!name.startsWith('.') && !name.startsWith('@/')) { packages.add(name); continue; }
            const at = name.startsWith('@/') ? new URL(name.slice(2), src) : new URL(name, url);
            visit(['', '.js', '.ts', '.vue'].map((end) => new URL(at.href + end)).find((u) => /\.\w+$/.test(u.pathname) && existsSync(u)));
        }
    };
    entries.forEach((entry) => visit(new URL(entry, src)));
    return { files, packages };
}

test('the start page loads no more than it needs', () => {
    const { files, packages } = startsWith(['main.js', 'App.vue']);
    for (const later of ['ResultPage', 'SettingsPage', 'AboutPage', 'StatsBlock']) {
        assert.ok(![...files.keys()].some((f) => f.endsWith(`/${later}.vue`)), `${later} is fetched after the first screen`);
    }
    assert.ok(!packages.has('youtube-player'), 'the YouTube player belongs to the answer’s page');
    const size = [...files.values()].reduce((sum, text) => sum + gzipSync(text).length, 0);
    assert.ok(size < BUDGET, `${size} bytes of source (gzip) on the start page, over ${BUDGET}`);
});
