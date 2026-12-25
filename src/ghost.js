// Ghost Hunt's rules (the words are in hider.js): where it hides each day, the clues, and what is saved. No imports, so tests can load it.

/** Every hiding place. `game` places are a game's start card; a site without that game leaves it out. */
export const PLACES = [
    { key: 'rapid', game: true, clue: 'It likes a fast clock.' },
    { key: 'games', clue: 'It is loitering between all the games.', clearer: 'On the Games page, look by the words “By ear”.' },
    { key: 'versions', game: true, clue: 'It can’t tell a remix from the real thing.' },
    { key: 'help', clue: 'It is reading the rules.', clearer: 'Open Help from this page and read to the very end.' },
    { key: 'duel', game: true, clue: 'It can never remember who sings what.' },
    { key: 'songs', clue: 'It is napping among the songs you know.', clearer: 'On the Your Songs page, look right of the title.' },
    { key: 'speedrun', game: true, clue: 'It is about to run through a whole album.', clearer: 'Pick an album in Album Speedrun, and look before you press Start.' },
    { key: 'timeline', game: true, clue: 'It is sorting its memories, oldest first.' },
    { key: 'stats', clue: 'It is counting your wins.', clearer: 'Open Stats from this page and look along the top.' },
    { key: 'blip', game: true, clue: 'It only needs half a second.' },
    { key: 'oddone', game: true, clue: 'It doesn’t quite belong.' },
    { key: 'result', clue: 'It is hiding behind today’s answer.', clearer: 'Finish today’s song, then look above the cover.' },
    { key: 'mashup', game: true, clue: 'It likes two songs at once.' },
    { key: 'drop', game: true, clue: 'It is waiting for the drop.' },
    { key: 'match', game: true, clue: 'It heard that song before. Or did it?' },
    { key: 'glass', game: true, clue: 'It slipped in through a broken window.' },
    { key: 'pairs', game: true, clue: 'It forgets where everything is.' },
    { key: 'showdown', game: true, clue: 'It cannot pick a favorite.' },
];

/** The places this site has. `names` maps a game's key to its name. */
export const placesFor = (names) => PLACES.filter((p) => !p.game || names[p.key]);

/** The second, plainer clue. */
export const clearer = (place, names) => place.clearer ?? `Look above the card where ${names[place.key]} starts.`;

/** The second clue appears from noon, local time. */
export const afterNoon = (date) => date.getHours() >= 12;

/**
 * Day `day`'s item. Each run through the list is shuffled anew, and never starts with the one the last run ended on.
 * `random(seed)` returns a random number generator (seeded, from today.js).
 */
export function placeOn(day, list, random) {
    const size = list.length, round = Math.floor(day / size);
    const order = (r) => {
        const next = random(`ghost|${r}`), out = [...list];
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(next() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    };
    const now = order(round);
    // Swapping the first two never changes a run's last item (the list has more than two).
    if (now[0] === order(round - 1)[size - 1]) [now[0], now[1]] = [now[1], now[0]];
    return now[((day % size) + size) % size];
}

/** What was saved, as it stands on `day`. */
export const read = (saved, day) => ({ day, found: saved?.day === day && !!saved.found, total: saved?.total || 0 });

/** The save after finding the ghost. Finding it twice counts once. */
export function find(saved, day) {
    const state = read(saved, day);
    return state.found ? state : { day, found: true, total: state.total + 1 };
}
