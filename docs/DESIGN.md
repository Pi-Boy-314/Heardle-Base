# Design notes

Read this before making or changing any page or game. Every site made from this base shares it.

## The idea in one line

A plain, classic, clear daily puzzle: a flat dark page, thin lines and green for right.

- **Puzzle first.** It should read like a good newspaper puzzle: rows, lines, one main button.
- **No scenery.** Nothing lives behind the page, and nothing is there only to be pretty.
- **Lists are lines.** Things in a list are divided by a thin line, not boxed into cards.

## The five rules

1. **The game is clearer than the art.** Time left, answers and the main button are the strongest things on the page. If a decoration pulls the eye first, make it quieter or remove it.
2. **Flat.** One page color, one filled color, one line color. A box only where something can be pressed or typed in.
3. **Tidy, not compact.** Give things room and line them up. If it doesn't fit, take something out. Don't shrink it.
4. **One look is enough.** Anyone should know what a symbol or screen is without studying it. One idea per symbol, and one main action per screen.
5. **Little rewards make it feel alive.** A right answer turns a square green or a tile over. Small, quick, and always caused by the player.

## Already tried and turned down

| Don't | Why |
|---|---|
| Round grey cards, pill buttons, emoji as icons | Looks like modeling clay |
| Dials, orbits or maps as the timer | Too busy |
| Pictures, scenery or gradients behind the game | The game gets lost in it |
| Cards inside cards | Lines say the same with less |
| Gold accents and glows | It stops looking plain |
| A search box that jumps when you type | Annoying. It never moves |
| A decorated play button | It has to look like a play button |

## Colors

A site's colors are its theme, `src/settings/theme.json`. Five ready ones are in `tools/palettes.json`; they differ only in the page tints and the accent. Never write a new color into a page: use the names.

The page is light or dark as the device has it; players can pick one in Settings. The light colors are `light` in the theme: only the page, the fills, the lines and the text change, and the accent stays. A theme without `light` has no such choice.

| Name | Used for | From the theme |
|---|---|---|
| `--page` | The page, plain buttons | `page` |
| `--filled` | Answers, used rows, empty part of a bar | `filled` |
| `--border` | Every line and box edge | `line` |
| `--text`, `--quiet` | Main and second-level text | `text`, `quiet` |
| `--right` (`--main`), `--on-main` | The one main button, right answers, progress | `accent`, `accentInk` |
| `--wrong` | Wrong, with a cross | `wrong` |
| `--c0` to `--c6` | Telling players, pairs and groups apart | the same everywhere |

- Text and buttons keep a contrast of at least 4.5 to 1.
- Color never carries meaning alone. Right and wrong always have a tick or a cross too.
- One main button per screen.

## Type

Libre Franklin for everything, with numbers of equal width (`font-variant-numeric: tabular-nums`).

| Where | Size | Weight |
|---|---|---|
| Clock number | 52px, 68px on a computer | 800 |
| Final score | 72px | 800 |
| Page title | 30 to 32px | 800 |
| Heading of a result | 26px | 800 |
| Section title | 22px | 800 |
| Game name in a list | 18px | 700 |
| Buttons and text boxes | 17px | 700, text boxes 400 |
| Answers | 17px | 600 |
| Reading text | 16px | 400 |
| Second-level text | 15px | 400 |
| Smallest allowed | 14px | |

Text boxes must be 16px or larger, or iPhones zoom in. Write titles exactly as the artist does, capitals and all.

## Shapes and spacing

- Corners: 3px everywhere. The play buttons are the only round things.
- Edges: 1px. The active row or text box gets 2px in `--text`.
- No shadows, glows, blur or gradients.
- Page edge 16px. Widest column 560px, or 520px for the puzzle on a computer. The games list goes to 640px.
- Parts of a page are divided by a line with 20px around it. Between rows 6 to 8px, between buttons 10px.
- Buttons and text boxes 48px tall. Answers 40 to 52px. Nothing you tap is under 40px.

## Pieces to reuse

Use these before inventing something. A new game should need at most one new piece.

| Piece | What it looks like |
|---|---|
| **Header** | Name and number at left. Games, Stats and Help at right as plain words |
| **Row** | One per try: a thin empty box, filled once used, with a tick or cross, the song and the time |
| **Play button** | White outlined circle, 60px, white triangle |
| **Time bar** | A thin line with marks, filling with what has been heard |
| **Clock** | One line: score left, big seconds in the middle, best at right. Plain 8px bar under it |
| **Answers** | Full-width boxes, text at left. Keys 1 to 6 on a computer, shown as small key caps |
| **Text box** | Never moves. Its list opens above it on the puzzle, below it in a race |
| **Switch** | Name, a short line under it, square switch at right |
| **Start card** | Name, 2 to 4 short lines of rules, best score, options. Then Start and All games below |
| **End card** | One big number and a word. "New best" if it is. Then Play again and All games |
| **Next song in** | A live 3, 2, 1 in the clock's place after a miss |
| **Game in a list** | White symbol on a filled square (green if today's is still open), name, one-line pitch, score or state at right |

Order on a phone, top to bottom: header, clock or tries, picture, answers, main button. The thumb gets the bottom.

## Every game is built on the puzzle or on Rapid

A game that looks unlike the others does not fit the site. So a new game starts as one of these two pages and changes as little as it can. Never invent a box size, font size, badge, marker for lives or "picked" look for one game.

**Puzzle page** (daily games): `PuzzleBoard`. Try rows, time bar, play button, one line of text, the 48px search box, Skip and Submit. Backwards and Stems only change the words and the marks on the bar. Blurry Cover keeps everything but turns the six rows into one row of six.

**Rapid page** (all others), from top to bottom:

| Piece | Rule |
|---|---|
| Top line | `ClockLine`. Left: points, or "3 misses left". Middle, 52px: the one number that matters (seconds, `3/8`, songs placed). Right: "Best 12". The bar under it: time, progress or misses left. `:hurry="false"` when it is no clock |
| Said in the picture | `.count` (big number and a word) or `.said` (a sentence). Nothing else floats there |
| Question | `.about` |
| Answers | `AnswerList` or `.choices`: 52px rows, 17px/600, 8px apart, number key at the left |
| Picked, not yet checked | class `chosen`: light box, dark words |
| Buttons below | `.btn`, `.pair` or `.three` as a direct child of `main`; add `has-button` to `main` when six answers and a button must fit |
| Play one clip in a list | `.hear`, 40px |
| Songs in a list | `.song-rows` |
| Start and end | `StartCard`, `EndCard` |
| A flag to report one song or clip | `SongReport` (with `from` and `clip`, the player never gets it again) |

**When the answers are not titles**, they fill the same place and keep the same top line: tiles (Pairs), two covers (Showdown), the pieces of one cover (Broken Glass). They still use the `chosen` look, the same radius and gaps, and never make the page scroll.

Check a new game by photographing it next to the daily puzzle and `#rapid` at the same size. The edges of the boxes must line up.

## Playing rules shared by all games

- A miss locks answers for 3 real seconds with a live 3, 2, 1. The clock keeps running and never jumps.
- After a right answer the next question comes in about a third of a second.
- Always show the right answer after a miss.
- Enter does the obvious thing: pick the marked song, submit, or start.
- Number keys answer on a computer. Don't mention keys on a phone.
- Options such as hard mode are off to begin with. Remember the choice, and keep a separate best score.
- Sound starts only after a tap. iPhones block it otherwise. Use the shared player.
- Never give the answer away: not in the page title, file names, alt text or anything hidden on the page. Never give away the day's song in another game before it has been played.

## Symbols

- A white line drawing on a 24 by 24 grid, in `src/symbols.js`. One idea, readable at 24px.
- Match the line weight of the others.
- Test: show it without its label. If it takes more than a second to guess, draw it again.

## Movement

- Answers and buttons: 0.15 seconds. A tile turning over: 0.6. Pages change at once.
- Movement never delays the player and never moves something they are about to tap.
- Only one thing loops at a time, and slowly.
- With reduced motion or "Less movement" turned on, everything simply appears.

## Words

- Short and plain. "Pick its title from six." "A miss locks you out for 3 seconds."
- Buttons say what happens: Start, Submit, Skip, Play again, Share result.
- Say "song", "try", "right" and "best". Avoid "track ID", "round over", "incorrect", "high score".
- No exclamation marks, no emoji in the page, no jokes at the player's expense. Emoji squares are fine in shared results.
- Kind when they lose: "Not this time".

## Sizes to check

| Screen | Size |
|---|---|
| Small iPhone | 320 × 568, 375 × 548 |
| Normal iPhone in Safari | 390 × 664 |
| iPhone on its side | 844 × 390 |
| iPad | 820 × 1180 |
| Computer | 1280 × 800, 1920 × 1080 |

A game never scrolls while you play it. Start cards, results and lists may scroll. The page also has to work with a phone keyboard open, so put the text box and its list above the keyboard.

## Before calling it done

- [ ] You can tell what to do within three seconds
- [ ] The clock, answers and main button stand out more than anything else
- [ ] Every word is readable in every palette
- [ ] Long titles and odd ones (symbols, brackets, all capitals) fit
- [ ] All the sizes above fit, with nothing cut off
- [ ] Works by tap, mouse and keyboard, with a visible focus outline and names for screen readers
- [ ] Start, play, miss, win, lose, play again and leave halfway all work, with no sound left playing
- [ ] Scores are still there after a reload
- [ ] Nothing gives away an answer
- [ ] No errors in the browser console

## Scoring a game

For the reviewer. The reviewer never built what they score, and plays it before scoring. 1 to 10 each:

| | A 10 means |
|---|---|
| **Fun** | You want another round straight away |
| **Clear** | Nobody needs the rules explained |
| **Tidy** | Calm, lined up, with room to breathe |
| **Belongs** | Looks and moves like the main puzzle |
| **Alive** | Small rewards at the right moments |
| **Solid** | Nothing breaks on any screen or with odd input |

**Pass:** 8 or more in every row. Below that, name the three changes that would help most, each with a place and a fix. Report what you saw, not guesses.
