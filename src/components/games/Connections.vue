<script setup>
// Sixteen songs, four groups of four. A new puzzle every Monday, the same for everyone. Rules: connections.js.
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import puzzles from '@/settings/connections.json';
import { endOrder, groupOf, guess, MISTAKES, mistakes, mixed, restore, squares, weekly } from '@/connections';
import { calm } from '@/prefs';
import { daysLeftInWeek, seeded, weekId } from '@/today';
import { moment } from '@/clips';
import * as sound from '@/sound';
import { note } from '@/playtest';
import { shareOrCopy } from '@/share';
import { readSaved, writeSaved } from '@/storage';
import ClockLine from '@/components/ui/ClockLine.vue';
import Icon from '@/components/ui/Icon.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import NextUp from '@/components/NextUp.vue';
import { finish as record } from '@/stats';

const NAME = 'Weekly Connections';
const puzzle = weekly(puzzles, weekId);
const title = (id) => music.find((s) => s.id === id)?.title ?? id;
// "Name (Some Remix)" shows the bracket smaller, under the name. Guests are left out: the tiles are small.
const parts = (id) => title(id).replace(/\s*[([](feat|from)\b[^)\]]*[)\]]/i, '').match(/^(.+?)\s+([([].*[)\]])$/)?.slice(1) ?? [title(id)];
// One flat color per level: yellow, green, blue, violet.
const color = (n) => ({ '--hue': `var(--c${[2, 3, 4, 6][n]})` });

const save = ref(restore(puzzle, readSaved('connections', null), weekId));
const solved = ref([...(save.value.done ? endOrder(save.value) : save.value.found)]); // the bars on the board
const order = mixed(puzzle.groups.flatMap((g) => g.songs), seeded(`connections|${weekId}`));
const tiles = ref(order.filter((id) => !solved.value.includes(groupOf(puzzle, id))));
const picked = ref([]);
const busy = ref(false), ended = ref(save.value.done), message = ref('');
const used = computed(() => mistakes(puzzle, save.value));
const left = computed(() => MISTAKES - used.value);
const said = computed(() => message.value || (save.value.guesses.length ? '' : 'Find four groups'));
// A long bracket can shrink to its last two words: "(… Whitaker Remix)".
const brief = (bracket) => { const w = bracket.slice(1, -1).split(/\s+/); return w.length > 2 ? `(… ${w.slice(-2).join(' ')})` : bracket; };
// Phone on its side: the top line is narrow, so it says less.
const sideways = matchMedia('(max-height:500px) and (min-width:560px)');
const side = ref(sideways.matches);
const turned = () => (side.value = sideways.matches);
sideways.addEventListener('change', turned);
const next = `Next puzzle in ${daysLeftInWeek} ${daysLeftInWeek === 1 ? 'day' : 'days'}`;

const board = ref();
const at = ref(0); // the tile the arrow keys are on
let gone = false, shownAt = Date.now(), messageTimer;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const tile = (id) => board.value?.querySelector(`[data-id="${CSS.escape(id)}"]`);

function say(text, stay) {
  clearTimeout(messageTimer);
  message.value = text;
  if (!stay) messageTimer = setTimeout(() => (message.value = ''), 2200);
}

/** Changes the order of the tiles and lets each travel from where it was. */
async function travel(change) {
  const before = new Map(tiles.value.map((id) => [id, tile(id)?.getBoundingClientRect()]));
  change();
  await nextTick();
  if (calm() || gone) return;
  const moves = tiles.value.map((id) => {
    const was = before.get(id), el = tile(id), now = el?.getBoundingClientRect();
    if (!was || !now || (was.x === now.x && was.y === now.y)) return null;
    return el.animate([{ transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)' }).finished.catch(() => {});
  });
  await Promise.all(moves);
}

function toggle(id, i) {
  at.value = i;
  if (busy.value || save.value.done) return;
  if (picked.value.includes(id)) picked.value = picked.value.filter((x) => x !== id);
  else if (picked.value.length < 4) picked.value.push(id);
}

function shuffle() {
  if (!busy.value) travel(() => (tiles.value = mixed(tiles.value, Math.random)));
}

async function submit() {
  if (busy.value || picked.value.length !== 4) return;
  const ids = tiles.value.filter((id) => picked.value.includes(id)); // as they lie on the board
  const result = guess(puzzle, save.value, ids);
  if (result.kind === 'repeat') return say('Already tried');
  if (result.kind === 'no') return;
  busy.value = true;
  say('', true);
  save.value = result.save;
  writeSaved('connections', save.value); // at once, so a reload mid-movement loses nothing
  note(NAME, { song: puzzle.groups[result.group ?? groupOf(puzzle, ids[0])].name, said: ids.map(title).join(' / '), right: result.kind === 'right', ms: Date.now() - shownAt });
  shownAt = Date.now();

  if (!calm()) {
    ids.forEach((id, i) => tile(id)?.animate([{ transform: 'none' }, { transform: 'translateY(-9px)' }, { transform: 'none' }], { duration: 220, delay: i * 60, easing: 'ease-out' }));
    await wait(420);
  }
  if (gone) return;

  if (result.kind === 'right') {
    await travel(() => (tiles.value = [...ids, ...tiles.value.filter((id) => !ids.includes(id))]));
    if (gone) return;
    tiles.value = tiles.value.filter((id) => !ids.includes(id));
    solved.value.push(result.group);
    picked.value = [];
    at.value = 0;
  } else {
    if (!calm()) ids.forEach((id) => tile(id)?.animate([0, -5, 5, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 350 }));
    say(result.oneAway ? 'One away' : 'Not a group', true);
    await wait(calm() ? 0 : 360);
    if (!save.value.done) messageTimer = setTimeout(() => (message.value = ''), 2200);
  }
  if (save.value.done) await finish();
  busy.value = false;
}

/** Shows the groups that were missed, one by one, then the end page. */
async function finish() {
  note(NAME, { result: save.value.won ? `solved with ${used.value} mistakes` : `found ${save.value.found.length} of 4` });
  record('connections', { won: save.value.won, tries: used.value });
  picked.value = [];
  if (!save.value.won) {
    await wait(900);
    for (const n of endOrder(save.value).slice(solved.value.length)) {
      if (gone) return;
      const ids = puzzle.groups[n].songs;
      await travel(() => (tiles.value = [...ids, ...tiles.value.filter((id) => !ids.includes(id))]));
      tiles.value = tiles.value.filter((id) => !ids.includes(id));
      solved.value.push(n);
      await wait(800);
    }
    await wait(500);
  } else await wait(1500); // the big finish
  if (!gone) ended.value = true;
}

/* Long titles: a long bracket is shortened first, then the type shrinks, never below 13px. */
function fit() {
  board.value?.querySelectorAll('.tile').forEach((el) => {
    const text = el.firstElementChild;
    text.style.fontSize = text.style.overflowWrap = text.style.hyphens = '';
    text.classList.remove('short');
    let size = parseFloat(getComputedStyle(text).fontSize);
    const room = (board.value.clientHeight - 3 * parseFloat(getComputedStyle(board.value).rowGap)) / 4; // one even row
    const over = () => text.scrollWidth > text.clientWidth || text.offsetHeight > room - 2;
    if (over()) text.classList.add('short');
    while (over() && size > 13) text.style.fontSize = `${(size -= 0.5)}px`;
    // One word that is a little too wide may go down to 12px before it is broken; a tall title gets a taller row instead.
    while (text.scrollWidth > text.clientWidth && size > 12) text.style.fontSize = `${(size -= 0.5)}px`;
    if (text.scrollWidth > text.clientWidth) { text.style.hyphens = 'auto'; text.style.overflowWrap = 'anywhere'; }
  });
  // A solved bar lists all four songs, however long.
  board.value?.querySelectorAll('.bar').forEach((el) => {
    const text = el.lastElementChild;
    text.style.fontSize = '';
    let size = parseFloat(getComputedStyle(text).fontSize);
    while (el.scrollHeight > el.clientHeight && size > 9) text.style.fontSize = `${(size -= 0.5)}px`;
  });
}
let watcher;
watch([tiles, solved], fit, { flush: 'post', deep: true });
watch(board, (el) => {
  watcher?.disconnect();
  if (!el) return;
  watcher = new ResizeObserver(fit);
  watcher.observe(el);
  document.fonts.ready.then(fit);
}, { flush: 'post' });

function arrows(e, i) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key];
  if (!step) return;
  e.preventDefault();
  const to = i + step;
  if (to < 0 || to >= tiles.value.length) return;
  at.value = to;
  tile(tiles.value[to])?.focus();
}

// The end page: hear the songs, and share. All of them, always: a missing one would point at today's song.
const playing = ref(''), problem = ref(''), copied = ref(false);
let clipTimer;
function stop() {
  clearTimeout(clipTimer);
  sound.stop();
  playing.value = '';
}
function hear(id) {
  const was = playing.value === id;
  stop();
  problem.value = '';
  if (was) return;
  playing.value = id;
  sound.play(moment(id), {
    onStart: () => { clearTimeout(clipTimer); clipTimer = setTimeout(stop, 10500); },
    onError: () => { stop(); problem.value = `The clip for ${title(id)} didn't load.`; },
  });
}
async function share() {
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: 🔗 ${NAME} ${save.value.won ? 'solved' : `${save.value.found.length}/4`}\n${squares(puzzle, save.value)}\n${settings['site-url']}`);
}


onUnmounted(() => {
  gone = true;
  sideways.removeEventListener('change', turned);
  clearTimeout(messageTimer);
  watcher?.disconnect();
  stop();
});
</script>

<template>
  <main v-if="!ended" class="game play play-area conn">
    <h1 class="sr">{{ NAME }}</h1>
    <ClockLine :score="`${left} ${left === 1 ? 'miss' : 'misses'}${side ? '' : ' left'}`" :seconds="`${solved.length}/4`" :hurry="false" :best="daysLeftInWeek === 1 ? 'Last day' : `${daysLeftInWeek} days${side ? '' : ' left'}`" :share="left / MISTAKES"/>
    <div class="view">
      <p role="status" :class="{ said }">{{ said }}</p>
    </div>
    <div ref="board" class="board">
      <div v-for="n in solved" :key="`g${n}`" class="bar" :style="color(n)">
        <b><span class="level" aria-hidden="true"><i v-for="k in n + 1" :key="k"/></span><span class="sr">Level {{ n + 1 }} of 4: </span>{{ puzzle.groups[n].name }}</b>
        <span class="songs">{{ puzzle.groups[n].songs.map(title).join(', ') }}</span>
      </div>
      <button v-for="(id, i) in tiles" :key="id" :data-id="id" class="tile" :class="{ chosen: picked.includes(id) }" :aria-pressed="picked.includes(id)" :aria-label="title(id)"
              :tabindex="i === Math.min(at, tiles.length - 1) ? 0 : -1" @click="toggle(id, i)" @keydown="arrows($event, i)" @focus="at = i">
        <span>{{ parts(id)[0] }}<small v-if="parts(id)[1]"> <span class="full">{{ parts(id)[1] }}</span><span class="brief">{{ brief(parts(id)[1]) }}</span></small></span>
      </button>
    </div>
    <div class="three">
      <button class="btn" :disabled="busy || save.done" @click="shuffle">Shuffle</button>
      <button class="btn" :disabled="busy || !picked.length" @click="picked = []">Clear</button>
      <button class="btn go" :disabled="busy || picked.length !== 4" @click="submit">Submit</button>
    </div>
  </main>

  <main v-else class="result conn-end">
    <div class="answer-card">
      <h1>{{ save.won ? 'Solved' : 'Not this time' }}</h1>
      <p>{{ used ? `${used} ${used === 1 ? 'miss' : 'misses'}` : 'No misses' }}</p>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <button class="btn go" @click="share">{{ copied ? 'Copied' : 'Share result' }}</button>
    </div>
    <NextUp>
      <section v-for="n in endOrder(save)" :key="n" class="part group">
        <h2 class="bar" :style="color(n)"><span class="level" aria-hidden="true"><i v-for="k in n + 1" :key="k"/></span><span class="sr">Level {{ n + 1 }} of 4: </span>{{ puzzle.groups[n].name }}</h2>
        <ul class="song-rows">
          <li v-for="id in puzzle.groups[n].songs" :key="id">
            <span class="name">{{ title(id) }}</span>
            <button class="hear" :aria-label="`${playing === id ? 'Stop' : 'Play'} ${title(id)}`" @click="hear(id)"><Icon :name="playing === id ? 'stop' : 'play'"/></button>
          </li>
        </ul>
      </section>
      <p class="part">{{ next }}.</p>
      <FeedbackBox :game="NAME"/>
    </NextUp>
  </main>
</template>

<style scoped>
/* Small tiles in the look of Rapid's answers */
.conn{--tile:clamp(58px,calc((100dvh - var(--head) - 240px)/4),96px)}
.board{flex:none;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));height:calc(var(--tile) * 4 + 18px);grid-auto-rows:minmax(auto,1fr);gap:6px;width:calc(100% - 32px);max-width:560px;margin:0 auto}
.tile{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;padding:0 3px;border:1px solid var(--border);border-radius:3px;text-align:center;user-select:none;-webkit-user-select:none;transition:background-color .15s,color .15s}
.tile:focus-visible{outline:3px solid var(--text);outline-offset:1px;z-index:1}
.tile>span{display:block;width:100%;font-size:15px;font-weight:600;line-height:1.15;overflow-wrap:normal;hyphens:none}
.tile small{display:block;margin-top:2px;font-size:max(13px,.82em)}
.tile .brief,.tile .short .full{display:none}
.tile .short .brief{display:inline}
/* A solved group: its color, dark enough for white words */
.bar{background:var(--hue);color:#fff;border-radius:3px}
.board .bar{grid-column:1/-1;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:3px;min-width:0;padding:4px 8px;text-align:center;overflow:hidden;animation:gather .2s ease-out}
@keyframes gather{from{opacity:0;transform:scaleY(.8)}}
.bar b{font-size:17px;font-weight:700;line-height:1.2}
.songs{font-size:14px;line-height:1.25}
/* One to four diamonds tell the level without color */
.level{display:inline-flex;gap:5px;margin-right:9px;vertical-align:1px}
.level i{width:6px;height:6px;background:#fff;transform:rotate(45deg)}
.result section.group{gap:0;border-top:0;padding-top:0}
.group h2{padding:10px 12px;font-size:17px}
.group li:first-child{border-top:0}
/* Narrow phones: tighter tiles, so long words still fit at 13px */
@media (max-width:359px){
  .board{gap:4px;height:calc(var(--tile) * 4 + 12px)}
  .tile{padding:0 1px}
  .tile>span{letter-spacing:-.02em}
}
@media (max-height:600px){.conn{--tile:clamp(58px,calc((100dvh - var(--head) - 206px)/4),80px)}}
/* Phone on its side: the clock and buttons at the left, the board at the right */
@media (max-height:500px) and (min-width:560px){
  .conn{--tile:calc((100dvh - var(--head) - 34px)/4)}
  .conn>.board{grid-column:2;grid-row:1/4;width:100%;max-width:none;align-self:center}
  .three{gap:6px}
  .three .btn{font-size:15px;padding:0 4px}
}
</style>
