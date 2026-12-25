---
name: new-heardle
description: Make a Heardle (music guessing site) for an artist with this repository. Use when someone says "make a Heardle for <artist>", wants to add new songs to their Heardle, fix a wrong song, write Connections puzzles, or publish the site.
---

# Make a Heardle

Run every command from the repository's top folder. The person may never have programmed: say in plain words
what you are doing, and run the commands yourself. `docs/GUIDE.md` has the long version.

## Stop and ask at these four points

1. **Rights**, before anything: "Do you have the right to use this music? For example you are the artist, or the
   artist said yes." No yes, no sound.
2. **Which artist**, when `new-artist` shows several with the name and does not choose.
3. **The song list**, before any sound: show them `song-list.md` and wait for a clear yes.
4. **Publishing**: before anything goes online. They create the accounts and sign in themselves.

A question you already have a clear answer to is not asked again.

## 1. Set up

```sh
npm install
node -v && yt-dlp --version && ffmpeg -version | head -1 && uv --version
```

Install what is missing only after they agree. `uv` is only for the extra games.

## 2. The song list (no sound is downloaded)

Ask for the artist's name, their YouTube channel, the time zone and the colors
(classic, ocean, ember, violet, rose; see `tools/palettes.json`).

```sh
npm run new-artist -- --name "Artist" --youtube https://www.youtube.com/@channel --colors classic --timezone America/Chicago --start 2026-01-31 --yes
```

- Several artists with the name: show the list with links and fan counts, then add `--deezer <id>`.
- Check the channel is the artist's own: an address that looks right can be an empty or unrelated channel.
- `--leave-out-album "Title"` (repeatable) drops a release. Deezer sometimes files another person's album under an
  artist; the tool leaves those out and says so.
- `--start` is day 1 of the daily game. It cannot move once the calendar exists.

Then read `song-list.md` yourself before showing it. Look for: songs that are not theirs, the same song twice under
two spellings, remasters, skits or very short interludes, wrong album names. Say what you see.

Corrections go in `song-list.json`: `"use": false` drops a song, `"extra": true` keeps it for "Original or Remix?"
only, and `title`, `album` and `url` can be changed. Never change an `id` after the song has sound.
Running `new-artist` again adds new releases and keeps corrections.

## 3. The sound (after their yes to the list)

```sh
npm run songs:add -- --yes
```

It takes a long while for many songs. Run it in the background and report when it ends. Running it again only does
what is missing. Full songs stay in `songs-full/` (not in git). If they already have the files, put them there as
`<id>.m4a`, or add `--from <folder>`.

Check the report: `npm run songs:check`.

| It says | Do this |
| --- | --- |
| SOUNDS DIFFERENT | The video may be a remix, a cover or another song. Give them the link to listen to. If wrong, put the right `url` in `song-list.json` and run `songs:add` again. |
| not on Deezer, check by ear | Ask them to listen. |
| FAILED / no video found | Find the video, add its `url`, run again. |

## 4. More games (optional, slow)

```sh
npm run songs:games
```

Makes Stems, Call the Drop and Mashup from `songs-full/`. The first run downloads sound models. It can be stopped
and run again. Listen to a few mashups with them.

## 5. Connections puzzles

Edit `src/settings/connections.json`, then `npm run connections`. Each puzzle has 4 groups of 4 song ids from
`music.json`, easiest first:

```json
[{ "groups": [{ "name": "Songs about water", "songs": ["id-1", "id-2", "id-3", "id-4"] }, "...3 more"] }]
```

Good groups are true and checkable: a word in the title, a theme you know from the title, the same guest, one album
(only when no other song on the board is from it), released the same year (check `extras.json`). Make a few songs look
like they belong elsewhere, but only one answer may work. Never invent facts about a song. Write 4 or more puzzles
(one per week) and let them read them: they know the songs.

## 6. Look at it

```sh
npm test
npm run dev
```

Open http://localhost:5173 and play a round with sound; look at a phone-sized window too.
`npm run dev-host` lets their phone on the same Wi-Fi open it. `npm run pictures` (dev server running) redraws the
icon and share picture; see the guide for what it needs.

## 7. Publish (ask first)

`src/settings/settings.json`: check `heardle-name`, `links`, `maker`, `support`. Then follow "Put it online" in
`docs/GUIDE.md`. The sound is not in git, so publish from this computer with `npx vercel --prod`.
Afterwards set `site-url` to the real address and publish once more. `npm run build` must pass first; its
messages say which command fixes each problem.

## Common trouble

- `yt-dlp` errors or many FAILED: update it (`brew upgrade yt-dlp`, `winget upgrade yt-dlp.yt-dlp`), run again later.
- "Deezer did not answer": wait a minute and run again.
- A game is missing from the list: it hides itself until there is enough for it. That is expected for a small catalog.
- Silent site after publishing: the clips in `public/audio` were not uploaded; publish with `npx vercel --prod`.
- Upload too large: the free plan has a limit of 100 MB. Set `"smallClips": true` in `tools/artist.json`, delete
  `public/audio`, and run `npm run songs:add` again.
