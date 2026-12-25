/** What came out on this day in an earlier year: { name, years } or null. `today` is YYYY-MM-DD; an album counts once, under its own name. */
export function onThisDay(today, music, released) {
    const found = new Map();
    for (const song of music) {
        const date = released[song.id];
        if (!date || date.slice(5) !== today.slice(5) || date >= today) continue;
        const key = date + (song.album === 'Single' ? song.title : song.album), group = found.get(key);
        if (group) group.songs++;
        else found.set(key, { name: song.album === 'Single' ? song.title : song.album, title: song.title, years: today.slice(0, 4) - date.slice(0, 4), songs: 1 });
    }
    // The biggest release wins; of two the same size, the older one.
    const [top] = [...found.values()].sort((a, b) => b.songs - a.songs || b.years - a.years);
    return top ? { name: top.songs > 1 ? top.name : top.title, years: top.years } : null;
}

/** Today's date as YYYY-MM-DD in the game's time zone. */
export const dateIn = (timeZone, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
