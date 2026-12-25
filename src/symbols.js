// One small symbol per game and badge: white lines on a 24 by 24 grid, drawn in the color of the text around it.
const line = (d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2"/>`;
const fill = (d) => `<path d="${d}" fill="currentColor"/>`;
const ring = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="currentColor" stroke-width="2"/>`;
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`;
const note = line('M9 18V5l11-2v13') + dot(6.5, 18, 3) + dot(17.5, 16, 3);
const bars = (...heights) => line(heights.map((h, i) => `M${12 - (heights.length - 1) * 2 + i * 4} ${12 - h / 2}v${h}`).join(''));
const calendar = line('M4 5h16v15H4zM4 10h16M8 3v4M16 3v4');

const SYMBOLS = {
  daily: fill('M7 4l13 8-13 8z'),
  rapid: ring(12, 13, 8) + line('M12 8v5h4M9 2h6'),
  backwards: fill('M11 5v14l-9-7zM22 5v14l-9-7z'),
  versions: line('M4 4h11v11H4zM9 9h11v11H9z'),
  duel: line('M4 4h16v16H4zM4 20L20 4'),
  speedrun: line('M4 6h16M4 12h12M4 18h8'),
  timeline: line('M2 12h20') + dot(5, 12, 3) + dot(12, 12, 3) + dot(19, 12, 3),
  blip: bars(4, 16, 4),
  stems: bars(6, 14, 10, 18),
  oddone: line('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z') + fill('M13 13h8v8h-8z'),
  cover: line('M4 4h16v16H4z') + fill('M4 4h8v8H4zM12 12h8v8h-8z'),
  connections: line('M4 4h16v16H4zM12 4v16M4 12h16'),
  mashup: line('M12 5v14M5 12h14'),
  match: line('M3 6h7v12H3zM14 6h7v12h-7zM10 12h4'),
  drop: line('M12 3v13M6 11l6 6 6-6M4 21h16'),
  pairs: fill('M3 6h8v12H3z') + line('M14 7h6v10h-6z'),
  party: dot(12, 7, 3.5) + fill('M6 21v-4a6 5 0 0112 0v4z') + dot(4, 10, 2.2) + dot(20, 10, 2.2),
  glass: line('M4 4h16v16H4zM14 4l-4 7-6 2M10 11l5 4 5-2M15 15l-3 5'),
  boss: line('M4 4h16v16H4zM4 9.5h16M4 15h16M9.5 4v16M15 4v16') + fill('M4 4h5.5v5.5H4zM15 15h5v5h-5z'),
  albumnight: ring(12, 12, 9) + dot(12, 12, 2.5),
  mixduel: ring(7, 12, 5) + dot(17, 12, 6),
  shelfmix: line('M5 4v16M10 4v16M14 5l5 15M3 20h18'),
  showdown: line('M3 5h6v14H3M9 12h12'),
  cup: line('M7 4h10v6a5 5 0 01-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 15v5M8 21h8'),
  ghost: line('M5 21V11a7 7 0 0114 0v10l-3.5-3-3.5 3-3.5-3z') + dot(9.5, 11, 1.5) + dot(14.5, 11, 1.5),
  misses: line('M5 12a7 7 0 107-7H6M9 2L6 5l3 3'),
  year: calendar,
  songs: note,
  // Badges with no game of their own
  light: note,
  ten: note,
  fifty: note,
  half: ring(12, 12, 8) + fill('M12 4a8 8 0 010 16z'),
  all: line('M4 12.5l5 5L20 6.5'),
  album: ring(12, 12, 8) + dot(12, 12, 3),
  albums: line('M4 8h12v12H4zM8 8V4h12v12h-4'),
  firsttry: line('M8 7l4-3v16M8 20h8'),
  roll: line('M12 3c1 5 6 6 6 11a6 6 0 01-12 0c0-3 2-5 3-6 0 2 1 3 2 3-1-3 0-6 1-8z'),
  week: calendar + line('M8 15l3 3 5-5'),
  month: line('M4 18L3 7l5 4 4-7 4 7 5-4-1 11zM4 21h16'),
  nohelp: line('M3 6h18v12H3zM7 14h10M7 10h1M11 10h2M16 10h1'),
  explorer: ring(12, 12, 9) + fill('M16 8l-2.500 5.500L10.500 10.500z') + line('M8 16l2.500-5.500L13.500 13.500z'),
};

/** The symbol of a game or a badge, as a ready <svg> string. A new game with none yet gets a plain square. */
export const symbol = (key) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SYMBOLS[key] ?? line('M5 5h14v14H5z')}</svg>`;
