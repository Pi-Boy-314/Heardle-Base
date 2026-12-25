import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { about, extraFiles, themeCss } from '../site-files.js';
import { demo } from './data.mjs';

const settings = demo('settings'), theme = demo('theme');

test('the page is known by the artist’s name', () => {
    assert.equal(about(settings).title, 'Demo Singer Heardle');
    assert.equal(about({ 'heardle-name': '', 'site-url': '' }).title, 'Heardle');
});

test('the theme becomes CSS variables, light or dark', () => {
    const css = themeCss(theme, 'Demo Singer');
    for (const part of [`--page:${theme.page}`, `--border:${theme.line}`, `--main:${theme.accent}`, 'color-scheme:dark']) assert.ok(css.includes(part), part);
    assert.ok(themeCss({ ...theme, page: '#ffffff', text: '#121212' }, 'A').includes('color-scheme:light'));
});

test('every ready theme is readable, dark and light', () => {
    const bright = (hex) => [1, 3, 5].reduce((sum, i, n) => sum + ((parseInt(hex.slice(i, i + 2), 16) / 255 + .055) / 1.055) ** 2.4 * [.2126, .7152, .0722][n], 0);
    const contrast = (a, b) => { const [x, y] = [bright(a), bright(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    const palettes = JSON.parse(fs.readFileSync(new URL('../tools/palettes.json', import.meta.url)));
    for (const dark of palettes) for (const t of [dark, { ...dark, ...dark.light }]) {
        for (const [a, b] of [['text', 'page'], ['text', 'filled'], ['quiet', 'page'], ['quiet', 'filled'], ['accentInk', 'accent']]) assert.ok(contrast(t[a], t[b]) >= 4.5, `${dark.name}: ${a} on ${b} is ${contrast(t[a], t[b])}`);
    }
    assert.ok(themeCss(theme, 'A').includes(`:root.light{--page:${theme.light.page}`));
    assert.ok(!themeCss({ ...theme, light: undefined }, 'A').includes(':root.light'));
});

test('the small files beside the page follow the settings', () => {
    const files = extraFiles(settings, theme);
    assert.equal(JSON.parse(files['site.webmanifest']).name, 'Demo Singer Heardle');
    assert.match(files['sitemap.xml'], /demo\.example/);
    const blank = extraFiles({ 'heardle-name': '', 'site-url': '' }, theme);
    assert.ok(!('sitemap.xml' in blank) && !blank['robots.txt'].includes('Sitemap'));
});
