// The late hint of the daily games: where the song is from, without saying its name.
const plain = (text) => text.toLowerCase().replace(/\s*[([].*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** "It’s on <album>." An album named after the song would give it away, so then the year is told instead. */
export function fromWhere(song, released = {}) {
    if (song.album === 'Single') return 'It was a single.';
    const title = plain(song.title), album = plain(song.album);
    if (!title || !` ${album} `.includes(` ${title} `) && !` ${title} `.includes(` ${album} `)) return `It’s on ${song.album}.`;
    const year = released[song.id]?.slice(0, 4);
    return year ? `It came out in ${year}.` : 'The album is named after it.';
}
