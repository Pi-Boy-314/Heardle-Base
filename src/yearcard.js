// "Your Year" as a tall picture to keep or post: the year, a few numbers and the albums the player
// knows best. All drawn here in code; only the covers are pictures.
// No Vue and no "@/", so tests can load it.
import { albumArt } from './cover.js';

export const SIZE = { width: 1080, height: 1920 };
const DAY = 86400000;

/** Days of `year` with anything finished: daily puzzles, and the days the record noted for other games. */
export function daysPlayed(year, { dayOne, userStats, ranges }) {
    const days = new Set();
    for (const g of Array.isArray(userStats) ? userStats : []) if (g?.isFinished && Number.isInteger(g.id) && g.id >= 0) days.add(g.id);
    for (const [from, to] of Array.isArray(ranges) ? ranges : []) for (let d = from; d <= to && d - from < 4000; d++) days.add(d);
    const start = Date.parse(dayOne);
    return [...days].filter((d) => new Date(start + d * DAY).getUTCFullYear() === year).length;
}

/** The albums with a named song, best known first: the most named, then the nearest to whole. */
export function topAlbums(music, named) {
    const albums = new Map();
    for (const song of music) if (song.album !== 'Single') albums.set(song.album, [...(albums.get(song.album) ?? []), song]);
    return [...albums].map(([name, songs]) => ({ name, songs, got: songs.filter((s) => s.id in named).length }))
        .filter((a) => a.got)
        .sort((a, b) => b.got - a.got || b.got / b.songs.length - a.got / a.songs.length || a.name.localeCompare(b.name));
}

/** The numbers worth showing: nothing that is zero, and no streak of one. */
export const numbers = ({ days, streak, named }) => [
    days && [days, days === 1 ? 'day played' : 'days played'],
    streak > 1 && [streak, 'best streak'],
    named && [named, named === 1 ? 'song named' : 'songs named'],
].filter(Boolean);

/* ---------- drawing ---------- */

const FONT = '"Libre Franklin", system-ui, sans-serif';

/** Resolves to the image, or null if it cannot be had (offline, blocked, or too slow). */
function load(url) {
    return new Promise((done) => {
        const image = new Image(), late = setTimeout(() => done(null), 6000);
        const end = (value) => { clearTimeout(late); done(value); };
        image.crossOrigin = 'anonymous'; // without it the canvas could not be saved
        image.onload = () => end(image);
        image.onerror = () => end(null);
        image.src = url;
    });
}

function words(x, text, left, y, size, color, { weight = 700, max = 960 } = {}) {
    x.font = `${weight} ${size}px ${FONT}`;
    // Long names shrink a little, then are cut with an ellipsis.
    let s = size, t = text;
    while (s > size * .66 && x.measureText(t).width > max) x.font = `${weight} ${--s}px ${FONT}`;
    while (t.length > 1 && x.measureText(t).width > max) t = t.replace(/.…?$/, '…');
    x.fillStyle = color;
    x.fillText(t, left, y);
}

const rect = (x, color, left, top, width, height) => { x.fillStyle = color; x.fillRect(left, top, width, height); };

/**
 * Draws the picture onto `canvas`.
 * card: { theme (theme.json), title, year, address, days, streak, music, named }
 */
export async function paint(canvas, card) {
    const { page, filled, line, text, quiet, accent } = card.theme;
    const named = card.music.filter((s) => s.id in card.named);
    const facts = numbers({ days: card.days, streak: card.streak, named: named.length });
    const top = topAlbums(card.music, card.named).slice(0, 4);
    const art = (album) => albumArt(album.songs).replace(/\/\d+x\d+-/, '/400x400-'); // a size of its own: never cached without permission
    await Promise.allSettled([400, 700, 800].map((w) => document.fonts?.load(`${w} 40px "Libre Franklin"`)));
    const images = await Promise.all(top.map((a) => (art(a) ? load(art(a)) : null)));

    canvas.width = SIZE.width;
    canvas.height = SIZE.height;
    const x = canvas.getContext('2d'), left = 90, wide = SIZE.width - 2 * left;
    rect(x, page, 0, 0, SIZE.width, SIZE.height);

    words(x, `My year with ${card.title}`, left, 150, 46, quiet, { max: wide });
    words(x, String(card.year), left - 12, 400, 270, text, { weight: 800 });
    rect(x, accent, left, 450, 200, 14);

    // One line each, so that a card with little to show still looks meant.
    let y = 540;
    for (const [n, label] of facts) {
        rect(x, line, left, y, wide, 2);
        words(x, String(n), left, y + 112, 96, text, { weight: 800 });
        x.textAlign = 'right';
        words(x, label, left + wide, y + 100, 44, quiet, { weight: 600, max: 480 });
        x.textAlign = 'left';
        y += 150;
    }
    rect(x, line, left, y, wide, 2);

    y += 90;
    words(x, top.length > 1 ? 'The albums I know best' : top.length ? 'The album I know best' : 'No songs named yet', left, y, 40, text, { weight: 800 });
    y += 40;
    top.forEach((album, i) => {
        const size = 160;
        if (images[i]) x.drawImage(images[i], left, y, size, size);
        else rect(x, filled, left, y, size, size);
        const at = left + size + 36, room = wide - size - 36;
        words(x, album.name, at, y + 56, 40, text, { max: room });
        rect(x, filled, at, y + 82, room, 20);
        rect(x, accent, at, y + 82, room * album.got / album.songs.length, 20);
        words(x, `${album.got} of ${album.songs.length} songs named`, at, y + 146, 30, quiet, { weight: 400, max: room });
        y += size + 30;
    });

    words(x, card.address.replace(/^https?:\/\/|\/$/g, ''), left, SIZE.height - 70, 34, quiet, { weight: 600, max: wide });
}
