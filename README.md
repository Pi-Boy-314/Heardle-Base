# Heardle Base

Make your own Heardle: a daily game where players name one artist's song from its first second, with a set of extra
music games around it. One command finds the artist's songs, and you check the list before any sound is fetched.

See it in action: [Sam Bowman Heardle](https://sam-bowman-heardle.vercel.app) and
[Matthew Parker Heardle](https://matthew-parker-heardle.vercel.app).

> Only use music you have the right to use. Ask the artist if you are not sure. This project includes no music,
> and gives you no rights to any.

## Start in 5 steps

You need [Node](https://nodejs.org) 22 or newer, [yt-dlp](https://github.com/yt-dlp/yt-dlp) and
[ffmpeg](https://ffmpeg.org). The extra sound games also need [uv](https://docs.astral.sh/uv/).

```sh
npm install                  # 1. get what the site is built from
npm run new-artist           # 2. answer a few questions, then read song-list.md
npm run songs:add            # 3. fetch and check the sound
npm run songs:games          # 4. optional: Stems, Call the Drop and Mashup
npm run dev                  # 5. play it at http://localhost:5173
```

New to all this? [The guide](docs/GUIDE.md) goes from nothing to a live site, one step at a time.

**With Claude Code:** open this folder in it and say "make a Heardle for" and the artist's name.

## On release day

When a song's date in `src/settings/extras.json` is today, the games page and the answer page show it, with a small
game, First Listen: put five pieces of the new song in order.

## More

- [How it works](docs/HOW-IT-WORKS.md): a short tour of the folders
- [Design notes](docs/DESIGN.md)

## Credit

Made by Pi Boy 314. It grew from [Heardle-Base](https://github.com/s4pph1r3-dev/Heardle-Base) by s4pph1r3-dev.
