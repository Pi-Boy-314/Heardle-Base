# How it works

A plain website (Vue 3, built with Vite) with no database. Everything about one artist is data in a few small files.

| Folder | What is in it |
| --- | --- |
| `src/settings/` | The artist: names and links, colors, songs, the calendar, puzzles. Data only. |
| `src/` | The games. The rules are plain `.js` files; `components/` draws the screens. |
| `src/symbols.js` | The small line symbols in the games list and on badges. |
| `public/audio/` | The short clips, made on your computer. |
| `tools/` | The commands that fill `src/settings` and make the clips. |
| `tools/blank/` | An empty copy of each settings file, to start over from. |
| `api/` | The one server function: keeps players' feedback. |
| `tests/` | Checks of the game rules, run with `npm test`. |

## From an artist to a game

1. `new-artist` asks Deezer what the artist released, folds the same song on several releases into one, and writes
   `song-list.md` and `song-list.json`.
2. `songs:add` finds each song on YouTube, compares the sound with Deezer's official preview so that a wrong video is
   noticed, cuts the clips, and writes `music.json`, `audio.json`, `schedule.json` and `extras.json`.
3. `songs:games` separates instruments and finds beats to make `game-audio.json`.

A clip's file name is a scramble of the song and its video, so looking at it does not give the answer away.

## The daily song

`schedule.json` is a saved order, not a shuffle: adding songs never changes today's, and the next two weeks stay as
they were.

## Games that hide themselves

Each game needs a certain amount of material (`src/needs.js`). With too little, it is left out of the list.
For example, Boss Album needs an album with 8 songs, Album Night one with 5, Songs You Miss 10 songs, Mashup of the
Day 7 mashups and Mashup Duel 12.

To leave a game out on purpose, put its key from `src/games.js` in `"leave-out"` in `src/settings/settings.json`,
for example `"leave-out": ["ghost"]`.
