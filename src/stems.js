// Stems: one song a day, taken apart. Each try adds a layer. Pure rules: data is passed in.
export const LAYERS = ['Drums', 'Bass', 'Melody', 'Voice'];
export const ROW_TEXT = ['Drums', 'Bass joins', 'Melody joins', 'Everything'];
export const TRIES = LAYERS.length;

/** The songs in play on a day. Newly added ones carry the day they join (`from`), so adding some never changes a puzzle people already have. */
export const inPlay = (list, day) => list.filter((x) => !(x.from > day));

/** `pick`, unless it is a song to stay away from: then the next one in the list that isn't. */
export function clearOf(list, pick, avoid) {
    const from = list.indexOf(pick);
    return [...list.slice(from), ...list.slice(0, from)].find((x) => !avoid.includes(x.id)) ?? pick;
}

/** The fullest mix unlocked (0 drums only ... 3 everything). A finished game has them all. */
export const unlocked = (tries, done) => done ? TRIES - 1 : Math.min(tries.length, TRIES - 1);

/** "drums", "drums and bass", ... "everything". */
export const mixName = (i) => i === TRIES - 1 ? 'everything'
    : i === 0 ? 'drums only' : `${LAYERS.slice(0, i).join(', ')} and ${LAYERS[i]}`.toLowerCase();

export const skipLabel = (n) => n >= TRIES - 1 ? 'Skip to answer' : `Skip (add ${LAYERS[n + 1].toLowerCase()})`;

export const squares = (tries, answer) => LAYERS.map((_, i) =>
    tries[i] === undefined ? '⬜' : tries[i] === answer ? '🟩' : tries[i] ? '🟥' : '⬛').join('');
