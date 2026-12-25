# From nothing to your own Heardle

This guide is for someone who has never programmed. You type a command, press Enter, and read what comes back.
Allow an afternoon; most of it is waiting.

**Before you start:** make sure you may use the music. You are the artist, or the artist said yes. A fan game is not
automatically allowed. This project gives you no rights to songs or cover pictures.

## 1. Open a terminal

A terminal is a window where you type commands.

- **Mac:** press Cmd and Space, type `Terminal`, press Enter.
- **Windows:** press the Windows key, type `PowerShell`, press Enter.

You should see a short line ending in `%`, `$` or `>`, waiting for you.

## 2. Install the programs

**Mac:** first install [Homebrew](https://brew.sh) (copy the line on its page into the terminal), then:

```sh
brew install node yt-dlp ffmpeg uv
```

**Windows:**

```sh
winget install OpenJS.NodeJS.LTS
winget install yt-dlp.yt-dlp
winget install Gyan.FFmpeg
winget install astral-sh.uv
```

Close the terminal and open it again. Type `node -v`. You should see a number of 22 or higher, such as `v22.11.0`.

## 3. Get this project

On its GitHub page, press the green **Code** button, then **Download ZIP**. Unzip it and put the folder somewhere
you will find it, such as your Documents.

In the terminal, type `cd ` (with a space), drag the folder onto the window, and press Enter. Then:

```sh
npm install
```

You should see a line like "added 200 packages". Warnings are fine.

Every command from here on is typed in this folder.

## 4. Make the song list

```sh
npm run new-artist
```

It asks for the artist's name, their YouTube channel (copy the address from your browser), the time zone where a
new day should begin, the colors, and the first day of the game.

If several artists share the name, it lists them with links. Open the links, and type the number (`id`) of the right
one.

You should see every release scroll past, then a count of songs and **"Stop here"**. No sound has been downloaded.

## 5. Read the list

Open `song-list.md` in the folder with any text editor. Check that every song is really the artist's, and that nothing
is missing.

To correct something, open `song-list.json`. Each song looks like this:

```json
{ "use": true, "title": "A Song", "album": "An Album", "extra": false, "url": "" }
```

- `"use": false` leaves the song out.
- `"extra": true` keeps it out of the daily game, but in "Original or Remix?" (for live or acoustic versions).
- `url` takes a YouTube address, if you want to choose the video yourself.

Change only the words after the colon, and keep the quotes and commas. Running `npm run new-artist` again finds new
releases and keeps your changes.

## 6. Get the sound

```sh
npm run songs:add
```

It asks once more whether you have read the list. Then it finds each video, fetches the sound, compares it with the
official 30-second preview, cuts short clips, and fills the calendar. A hundred songs can take half an hour.

At the end you see how many songs were confirmed. Listen to the ones it lists: open the link next to each. If a video
is wrong, put the right address in that song's `url` in `song-list.json` and run the command again. It only does what
is missing.

## 7. Try it

```sh
npm run dev
```

Open http://localhost:5173 in your browser. You should see your Heardle. Play a round with the sound on.
To stop it, click the terminal and press Ctrl and C.

To try it on your phone (same Wi-Fi), use `npm run dev-host` and type the "Network" address it shows into the phone.

## 8. More games (optional)

```sh
npm run songs:games
```

This splits songs into drums, bass and voice to make Stems, Call the Drop and Mashup. It is slow (an hour or more for a
large catalog, longer without a recent computer), and the first run downloads the sound models. You can stop it with
Ctrl and C and run it again later.

Games without enough material stay hidden, so nothing breaks if you skip this.

For the Weekly Connections game, write puzzles in `src/settings/connections.json` (see the top of
`tools/connections.mjs` for the shape) and check them with `npm run connections`.

## 9. Make it yours

Open `src/settings/settings.json`:

- `heardle-name`: the name in the title, before "Heardle"
- `links`: where players can find the artist
- `maker`: your public name and a link, if you want them shown
- `support`: a Ko-fi or similar address; empty hides it

For other colors, run `npm run new-artist -- --colors ocean` (or ember, violet, rose, classic).
Each comes in dark and light; the site matches the player's device, and Settings can change it.

To redraw the icon and the picture shown when someone shares your link, keep `npm run dev` running and, in a second
terminal in the same folder:

```sh
npm install --no-save playwright
npx playwright install webkit
npm run pictures
```

## 10. Put it online

The free plan of [Vercel](https://vercel.com) is enough for most artists. Read its terms: it is meant for personal,
non-commercial sites.

1. Make an account on their website.
2. In the terminal: `npx vercel login`, and follow what it says.
3. `npm test`, then `npm run build`. Both should finish without errors. If the build stops, it names the command that
   fixes the problem.
4. `npx vercel --prod`, and accept the suggested answers.

You should get an address ending in `vercel.app`. Put it in `site-url` in `settings.json` and run
`npx vercel --prod` once more.

Always publish from your own computer: the sound is not stored on GitHub, so a site built from GitHub would be silent.

Do not change `start-date` after people start playing.

## Later: new songs

```sh
npm run new-artist
npm run songs:add
npx vercel --prod
```

New songs join the calendar without changing the next two weeks.

On the day a song comes out (its date in `src/settings/extras.json`, in your `timezone`), the games page and the answer
page show an "Out today" card with First Listen: players put five pieces of it in order. It needs the song's sound, and
stays away while that song is the unsolved daily one. To leave it out, add `"releaseday"` to `"leave-out"`.

## Feedback

While you test at home, ratings and notes land in the `feedback` folder. For the published site, open your project on
Vercel, go to **Storage**, and create a **private Blob** store connected to it. Then publish again. To read what came in:

```sh
npx vercel env pull .env.local --environment production
npm run feedback
```

Never share or upload `.env.local`: it is a key to your store.

## When something goes wrong

- **"command not found"**: that program is not installed, or the terminal was not reopened after installing.
- **Many songs fail**: update yt-dlp (`brew upgrade yt-dlp` or `winget upgrade yt-dlp.yt-dlp`) and run again.
- **"Deezer did not answer"**: check your internet, wait a minute, run again.
- **The upload is too large**: add `"smallClips": true` to `tools/artist.json`, delete the `public/audio` folder, and
  run `npm run songs:add` again.
