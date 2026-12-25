// The song list: which releases are the same song, what to leave out, and keeping the person's corrections.
// No network and no files here, so tools/tests can check all of it.

const bare = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

/** Loose key for one recording: ignores case, punctuation and guest credits, keeps "(Lofi)" and friends. */
export const songKey = (title) => bare(title)
  .replace(/[([]\s*(feat|ft|from|with)\b\.?[^)\]]*[)\]]/g, ' ')
  .replace(/&/g, ' and ')
  .replace(/['’]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim()

/** The id names the song's files, so it is made once and then kept. */
export const songId = (title) => songKey(title).replace(/ /g, '-') || `song-${[...title].map((c) => c.codePointAt(0).toString(36)).join('')}`

const EXTRA = /\b(live|acoustic|lo-?fi|sessions?|unplugged|stripped|piano version)\b/i
/** Another take of a song: only a bracket or " - " ending counts, so a song called "Live" stays a song. */
export const isExtra = (title) => (title.match(/[([][^)\]]*[)\]]| - .*$/g) ?? []).some((part) => EXTRA.test(part))

const NO_VOICE = /[([-]\s*(instrumental|acapella|a cappella|karaoke)/i

export const sameName = (a, b) => songKey(a) === songKey(b)

/** One artist only if the name leaves no doubt; otherwise null, and the person picks by id. */
export function clearChoice(artists) {
  const [first, second] = [...artists].sort((a, b) => b.nb_fan - a.nb_fan)
  return !second || first.nb_fan >= 5 * Math.max(1, second.nb_fan) ? first ?? null : null
}

const RANK = (release) => (release.type === 'album' ? (/deluxe|edition/i.test(release.title) ? 1 : 0) : release.type === 'single' ? 3 : 2)

/**
 * One entry per recording.
 * releases: [{ title, type, date, art, tracks: [{ id, title, duration, artist, credited }] }]
 * `credited` is false for a track that is not by this artist at all.
 */
export function songsFrom(releases, leftOutAlbums = []) {
  const leftOut = (release) => leftOutAlbums.some((name) => sameName(name, release.title))
  const found = new Map()
  for (const release of releases) {
    for (const track of release.tracks) {
      const key = songKey(track.title)
      found.set(key, [...(found.get(key) ?? []), { track, release }])
    }
  }
  const songs = [...found].map(([key, copies]) => {
    const own = copies.filter((c) => c.track.credited)
    const kept = own.filter((c) => !leftOut(c.release))
    // Its own album before a single, the earliest of equals.
    const [home] = [...(kept.length ? kept : own.length ? own : copies)]
      .sort((a, b) => RANK(a.release) - RANK(b.release) || a.release.date.localeCompare(b.release.date))
    const { track, release } = home
    const why = !own.length ? `by ${track.artist}, not this artist`
      : !kept.length ? `only on "${release.title}", which you left out`
        : NO_VOICE.test(track.title) ? 'no voice, so it sounds like the song itself' : ''
    return {
      use: !why,
      title: track.title,
      album: release.type === 'single' ? 'Single' : release.title,
      extra: isExtra(track.title),
      date: copies.map((c) => c.release.date).filter(Boolean).sort()[0] ?? '',
      id: songId(track.title),
      deezer: track.id,
      duration: track.duration,
      art: release.art,
      url: '',
      ...(why && { why }),
      ...(track.with && { with: track.with }),
      key,
    }
  })
  return songs.sort((a, b) => a.extra - b.extra || a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
}

const YOURS = ['use', 'title', 'album', 'extra', 'url', 'art', 'id', 'deezer', 'duration', 'date']

/**
 * A new look at Deezer must not undo corrections: a song already on the list keeps everything it says,
 * songs added by hand stay, and only new songs are added. `leftOutAlbums` still turns songs off.
 */
export function keepCorrections(before, found, leftOutAlbums = []) {
  const earlier = new Map(before.map((song) => [song.key ?? songKey(song.title), song]))
  const merged = found.map((song) => {
    const mine = earlier.get(song.key)
    if (!mine) return song
    earlier.delete(song.key)
    const turnedOff = leftOutAlbums.length > 0 && !song.use && song.why?.includes('left out')
    const kept = Object.fromEntries(YOURS.filter((name) => name in mine).map((name) => [name, mine[name]]))
    return { ...song, ...kept, ...(turnedOff && { use: false }) }
  })
  return [...merged, ...earlier.values()]
}

const line = (song) => `| ${song.title.replaceAll('|', '/')} | ${song.album.replaceAll('|', '/')} | ${song.date} | ${song.with ? `with ${song.with}` : ''} |`
const table = (songs) => ['| Song | Album | Released | |', '| --- | --- | --- | --- |', ...songs.map(line), ''].join('\n')

export function listAsText(name, songs, today) {
  const main = songs.filter((s) => s.use && !s.extra), extra = songs.filter((s) => s.use && s.extra), out = songs.filter((s) => !s.use)
  return [
    `# Songs by ${name}`,
    '',
    `Made ${today}. To correct something, edit song-list.json (set "use" to true or false, fix a title or album),`,
    'or tell Claude. Running new-artist again keeps your changes.',
    '',
    `## In the game (${main.length})`,
    '',
    table(main),
    `## Extra versions, only for "Original or Remix?" (${extra.length})`,
    '',
    table(extra),
    `## Left out (${out.length})`,
    '',
    ...out.map((s) => `- ${s.title} (${s.album}): ${s.why ?? 'turned off by hand'}`),
    '',
  ].join('\n')
}

/** The calendar date in a time zone, as 2026-01-31. */
export const dateIn = (timezone, when = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(when)

/** A moment that falls on `date` in that time zone: noon UTC, moved for the far side of the world. */
export function startDate(date, timezone) {
  const noon = new Date(`${date}T12:00:00.000Z`)
  if (Number.isNaN(noon.getTime())) throw new Error(`"${date}" is not a date like 2026-01-31.`)
  const there = dateIn(timezone, noon)
  return new Date(noon.getTime() + (there > date ? -12 : there < date ? 12 : 0) * 3600000).toISOString()
}
