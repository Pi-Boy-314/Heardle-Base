// Draws public/share.png (the picture under a shared link) and the icons, in the theme's colors.
//   node tools/pictures.mjs            needs Playwright: npx playwright install webkit
import { createRequire } from 'node:module';
import { about, read, themeCss } from '../site-files.js';
import { albumArt } from '../src/cover.js';

const { webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright-core');
const settings = read('settings.json'), theme = read('theme.json'), { title } = about(settings);
const escape = (text) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
// One cover per album, up to five. A site with no songs yet gets plain squares.
const albums = new Map();
for (const s of read('music.json')) albums.set(s.album, [...(albums.get(s.album) ?? []), s]);
const covers = [...albums.values()].map((songs) => albumArt(songs)).filter(Boolean).slice(0, 5);
const browser = await webkit.launch();

async function picture(width, height, path, body) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<!doctype html><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Franklin:wght@600;800&display=block">
<style>${themeCss(theme, settings['heardle-name'])}body{margin:0;overflow:hidden;background:var(--page);color:var(--text);font-family:"Libre Franklin",system-ui}</style>${body}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path });
  await page.close();
}

// The squares are a solved game: two misses, then the song.
const square = (color) => `<i style="width:74px;height:74px;border-radius:3px;${color}"></i>`;
const row = [square('background:var(--wrong)'), square('background:var(--wrong)'), square('background:var(--main)'),
  ...Array(3).fill(square('box-shadow:inset 0 0 0 3px var(--border)'))].join('');
const shelf = covers.map((src) => `<img src="${src}" style="width:180px;height:180px;object-fit:cover;border-radius:3px">`).join('');
await picture(1200, 630, 'public/share.png', `<div style="display:flex;flex-direction:column;justify-content:center;gap:40px;height:100vh;padding:0 90px">
  <div><div style="font-size:84px;font-weight:800;line-height:1.05">${escape(title)}</div>
  <div style="margin-top:18px;font-size:36px;font-weight:600;color:var(--quiet)">Name the song from its first second.</div></div>
  <div style="display:flex;gap:14px">${row}</div>
  ${shelf && `<div style="display:flex;gap:20px">${shelf}</div>`}
</div>`);

const icon = `<svg viewBox="0 0 100 100" width="100%" height="100%" style="display:block">
  <rect width="100" height="100" fill="${theme.page}"/>
  <rect x="16" y="16" width="68" height="68" rx="3" fill="${theme.accent}"/>
  <path d="M40 32L70 50L40 68Z" fill="${theme.accentInk}"/>
</svg>`;
for (const size of [512, 180]) await picture(size, size, `public/icon-${size}.png`, icon);
await browser.close();
