// Finding each song's video with yt-dlp. Only titles and lengths are read here, never sound.
import { execFile } from 'node:child_process'
import { songKey } from './catalog.mjs'

const TOLERANCE = 12 // seconds: lyric videos add a short lead-in, a different mix differs more
const OTHER_TAKE = ['live', 'cover', 'karaoke', 'slowed', 'sped', 'reaction', 'instrumental', 'lofi', 'acoustic', 'remix', 'sessions']

const GUEST = /\b(feat|ft|featuring|with)\b/

const run = (args) => new Promise((resolve) =>
  execFile('yt-dlp', args, { maxBuffer: 1 << 26, timeout: 300000 }, (_, out) => resolve(String(out ?? ''))))

export async function videos(address) {
  const out = await run(['--flat-playlist', '--no-warnings', '--print', '%(id)s\t%(duration)s\t%(channel)s\t%(title)s', address])
  return out.split('\n').map((l) => l.split('\t')).filter((p) => p.length >= 4)
    .map(([id, duration, channel, ...title]) => ({ id, duration: Number(duration), channel, title: title.join(' ') }))
}

export const search = (words) => videos(`ytsearch10:${words}`)

/** The videos that can be this song, best first: right title, right length, the artist's own upload, no other take. */
export function rank(song, artist, list) {
  const names = [songKey(song.title), songKey(song.title.replace(/[([].*?[)\]]/g, ''))].filter(Boolean)
  const wanted = songKey(song.title), who = songKey(artist)
  return list.flatMap((video) => {
    const title = ` ${songKey(video.title)} `, off = song.duration ? Math.abs(video.duration - song.duration) : 0
    if (!(off <= TOLERANCE) || !names.some((name) => title.includes(` ${name} `))) return []
    // A live or lofi song needs that word in the video's title, and any other song must not have it.
    if (OTHER_TAKE.some((word) => title.includes(` ${word} `) !== ` ${wanted} `.includes(` ${word} `))) return []
    const channel = songKey(video.channel)
    const own = (channel.includes('topic') ? 3 : 0) + (channel.includes(who) ? 2 : 0)
    // A guest the song's own title doesn't name often means a second version, made with that guest.
    const guest = GUEST.test(title) && !GUEST.test(wanted) ? 4 : 0
    // A full name in the title beats a match on the part before the bracket.
    return [{ ...video, cost: off - own + guest + (title.includes(` ${wanted} `) ? 0 : 6) }]
  }).sort((a, b) => a.cost - b.cost)
}
