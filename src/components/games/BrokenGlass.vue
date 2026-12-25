<script setup>
// A cover broken into pieces. Swap them back and the song comes back too. Rules: brokenglass.js.
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import settings from '@/settings/settings.json';
import { clock, covers, distinct, pickCover, placed, shuffle, swap, wakes } from '@/brokenglass';
import { calm } from '@/prefs';
import { choiceFor, playable, secret } from '@/pool';
import { moment } from '@/clips';
import * as sound from '@/sound';
import { note } from '@/playtest';
import { shareOrCopy } from '@/share';
import { readSaved, writeSaved } from '@/storage';
import ClockLine from '@/components/ui/ClockLine.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import { finish as record } from '@/stats';

const NAME = 'Broken Glass';
const choice = choiceFor('glass', (songs) => songs.some((s) => s.art !== secret()?.art)); // Settings
const phase = ref('ready'); // ready, play, over, error
const size = ref(readSaved('glassSize', 9) === 16 ? 16 : 9);
const best = ref(readSaved(choice.key('glassBest'), {}));
const upcoming = shallowRef(null), cover = shallowRef(null), song = shallowRef(null);
const order = ref([]), swaps = ref(0), seconds = ref(0), picked = ref(null), drag = ref(null), cursor = ref(0);
const glowing = ref([]), solved = ref(false), playing = ref(false), quiet = ref(false), isNew = ref(false), copied = ref(false);
const board = ref(), stuck = ref(null); // stuck: a piece in its place that someone tried to move
let run = 0, started = 0, timer, ending, fading, settling, alive = true;

const count = computed(() => order.value.length);
const side = computed(() => Math.round(Math.sqrt(count.value)));
const inPlace = computed(() => placed(order.value));

/** The picture, small enough to read, or true/false when it loads but may not be read / does not load. */
const load = (url, cors) => new Promise((resolve) => {
  const img = new Image();
  if (cors) img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (!cors) return resolve(true);
    try {
      const pen = Object.assign(document.createElement('canvas'), { width: 48, height: 48 }).getContext('2d');
      pen.drawImage(img, 0, 0, 48, 48);
      resolve(pen.getImageData(0, 0, 48, 48).data);
    } catch { resolve(true); }
  };
  img.onerror = () => resolve(false);
  img.src = url;
});
/** Picks the next cover and fetches its picture and clip ahead of time. */
async function prepare() {
  upcoming.value = null;
  const mine = ++run;
  const hidden = secret()?.art, list = covers(choice.only(playable())).filter((c) => c.songs[0].art !== hidden);
  const skip = {};
  let failed = 0;
  for (let tries = 0; alive && mine === run && failed < 3; tries++) {
    const next = pickCover(list, { ...readSaved('glassDone', {}), ...skip }, Math.random, cover.value?.key, choice.newer ? (c) => choice.weight(c.songs[0]) : undefined);
    const data = (await load(next.key, true)) || (await load(next.key, false));
    if (mine !== run) return;
    if (!data) failed++;
    else if (data === true || tries > 24 || distinct(data, 48, Math.sqrt(size.value))) {
      const track = next.songs[Math.floor(Math.random() * next.songs.length)];
      fetch(moment(track.id, 1)).catch(() => {});
      upcoming.value = { ...next, track };
      return;
    }
    skip[next.key] = 0;
  }
  if (alive && mine === run && phase.value === 'ready') phase.value = 'error';
}
function retry() { phase.value = 'ready'; prepare(); }
function pick(n) { if (n === size.value) return; size.value = n; writeSaved('glassSize', n); prepare(); }

function stop() {
  clearInterval(timer);
  clearTimeout(ending);
  clearTimeout(fading);
  clearTimeout(settling);
  stuck.value = null;
  sound.stop();
  playing.value = false;
}
function start() {
  if (!upcoming.value) { phase.value = 'ready'; return; }
  stop();
  cover.value = upcoming.value;
  song.value = cover.value.track;
  order.value = shuffle(size.value);
  swaps.value = seconds.value = cursor.value = 0;
  picked.value = drag.value = null;
  solved.value = isNew.value = copied.value = false;
  glowing.value = [];
  started = Date.now();
  timer = setInterval(() => (seconds.value = Math.floor((Date.now() - started) / 1000)), 250);
  phase.value = 'play';
  scrollTo(0, 0);
}
function listen() {
  playing.value = true;
  sound.play((part) => moment(song.value.id, part), { part: 1, next: (part) => part, onError: () => (playing.value = false) });
}
function toggle() {
  quiet.value = !quiet.value;
  if (quiet.value) { sound.stop(); playing.value = false; } else if (inPlace.value >= wakes(count.value)) listen();
}

const set = (slot) => order.value[slot] === slot;
/** A piece in its place stays there: it shakes its head, and the page says so. */
async function refuse(slot) {
  clearTimeout(settling);
  if (stuck.value === slot) { stuck.value = null; await nextTick(); } // shake again
  stuck.value = slot;
  settling = setTimeout(() => (stuck.value = null), 1600);
}
/** Always called straight from a tap or key, so the song may start here. */
function move(a, b) {
  const next = swap(order.value, a, b);
  picked.value = null;
  if (!next) return;
  order.value = next;
  stuck.value = null;
  swaps.value++;
  glowing.value = [a, b].filter((slot) => next[slot] === slot);
  clearTimeout(fading);
  fading = setTimeout(() => (glowing.value = []), 900);
  if (!quiet.value && !playing.value && placed(next) >= wakes(next.length)) listen();
  if (placed(next) === next.length) finish();
}
function tap(slot) {
  cursor.value = slot;
  if (solved.value) return;
  if (set(slot)) return refuse(slot);
  if (picked.value === null) picked.value = slot;
  else if (picked.value === slot) picked.value = null;
  else move(picked.value, slot);
}

// Drag one piece onto another. A press that hardly moves is a tap.
const slotAt = (e) => {
  const box = board.value.getBoundingClientRect(), n = side.value;
  const x = Math.floor((e.clientX - box.left) / box.width * n), y = Math.floor((e.clientY - box.top) / box.height * n);
  return x >= 0 && x < n && y >= 0 && y < n ? y * n + x : null;
};
function down(e) {
  const slot = slotAt(e);
  if (drag.value || slot === null || solved.value || e.button > 0) return;
  board.value.setPointerCapture(e.pointerId);
  drag.value = { slot, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false };
}
function drift(e) {
  const d = drag.value;
  if (d?.id !== e.pointerId) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y, moved = d.moved || Math.hypot(dx, dy) > 8;
  if (!moved) return;
  if (!set(d.slot)) drag.value = { ...d, dx, dy, moved };
  else if (!d.told) { drag.value = { ...d, told: true }; refuse(d.slot); }
}
function up(e) {
  const d = drag.value;
  if (d?.id !== e.pointerId) return;
  drag.value = null;
  const to = slotAt(e);
  if (d.told) return;
  if (!d.moved) tap(d.slot);
  else if (to !== null && to !== d.slot && set(to)) refuse(to);
  else if (to !== null) move(d.slot, to);
}
function keys(e) {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!step || phase.value !== 'play' || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  const n = side.value, at = cursor.value, clamp = (v) => Math.max(0, Math.min(n - 1, v));
  if (board.value.contains(document.activeElement)) cursor.value = clamp(Math.floor(at / n) + step[1]) * n + clamp(at % n + step[0]);
  nextTick(() => board.value.querySelector('[tabindex="0"]')?.focus());
}

function finish() {
  solved.value = true;
  clearInterval(timer);
  seconds.value = Math.floor((Date.now() - started) / 1000);
  const done = readSaved('glassDone', {}), key = cover.value.key, n = count.value;
  writeSaved('glassDone', { ...done, [key]: Math.min(swaps.value, done[key] ?? Infinity) });
  isNew.value = !best.value[n] || swaps.value < best.value[n];
  if (isNew.value) {
    best.value = { ...best.value, [n]: swaps.value };
    writeSaved(choice.key('glassBest'), best.value);
  }
  note(NAME, { result: `${n} pieces, ${swaps.value} swaps, ${clock(seconds.value)}` });
  record('glass', { size: n, score: swaps.value, seconds: seconds.value, own: choice.own });
  prepare();
  ending = setTimeout(() => (phase.value = 'over'), calm() ? 1200 : 2000);
}
async function share() {
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ${NAME} 🪟 ${count.value} pieces, ${swaps.value} swaps, ${clock(seconds.value)}\n${settings['site-url']}`, choice.mark);
}

/** Where a piece sits, and which part of the cover it shows. */
function piece(p, slot) {
  const n = side.value, d = drag.value?.slot === slot && drag.value.moved ? drag.value : null;
  return {
    width: `${100 / n}%`, height: `${100 / n}%`,
    transform: `translate(calc(${slot % n * 100}% + ${d?.dx ?? 0}px), calc(${Math.floor(slot / n) * 100}% + ${d?.dy ?? 0}px))`,
  };
}
const slice = (p) => ({
  backgroundImage: `url("${cover.value.key}")`, backgroundSize: `${side.value * 100}%`,
  backgroundPosition: `${p % side.value / (side.value - 1) * 100}% ${Math.floor(p / side.value) / (side.value - 1) * 100}%`,
});
const label = (p, slot) => `Row ${Math.floor(slot / side.value) + 1}, column ${slot % side.value + 1}${p === slot ? ', in place' : picked.value === slot ? ', picked' : ''}`;

onMounted(() => { addEventListener('keydown', keys); prepare(); });
onUnmounted(() => { alive = false; removeEventListener('keydown', keys); stop(); });
</script>

<template>
  <main class="game shatter" :class="{ 'play play-area': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">{{ NAME }}</h1>
      <ClockLine :score="`Swaps ${swaps}`" :seconds="clock(seconds)" :best="best[count] ? `Best ${best[count]}` : ''" :share="inPlace / count" :hurry="false"/>
      <div class="view">
        <p v-if="stuck !== null" class="said" role="status">That piece is in place.</p>
        <button class="hear" :class="{ off: quiet }" :aria-pressed="!quiet" aria-label="Sound" @click="toggle"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path :d="quiet ? 'M16 9l6 6M22 9l-6 6' : 'M16.5 8.5a5 5 0 010 7M19.5 6a9 9 0 010 12'"/></svg></button>
      </div>
      <div ref="board" class="board" :class="{ solved }" role="group" :aria-label="`Broken cover, ${inPlace} of ${count} pieces in place`"
           @pointerdown="down" @pointermove="drift" @pointerup="up" @pointercancel="drag = null">
        <!-- Keyed by piece, so a swap slides both across the board. -->
        <button v-for="p in count" :key="p - 1" class="tile" type="button"
                :class="{ picked: picked === order.indexOf(p - 1), held: drag?.moved && drag.slot === order.indexOf(p - 1), glow: glowing.includes(order.indexOf(p - 1)), stuck: stuck === order.indexOf(p - 1), fixed: order[p - 1] === p - 1 }"
                :style="piece(p - 1, order.indexOf(p - 1))" :tabindex="order.indexOf(p - 1) === cursor ? 0 : -1"
                :aria-label="label(p - 1, order.indexOf(p - 1))" :aria-disabled="order[p - 1] === p - 1"
                @click="$event.detail === 0 && tap(order.indexOf(p - 1))" @focus="cursor = order.indexOf(p - 1)">
          <span :style="slice(p - 1)"/>
        </button>
      </div>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard title="Good as new" :number="swaps" word="swaps" :best="best[count] ? `Best ${best[count]}` : ''" :is-new="isNew" @again="start">
        <ul class="song-rows">
          <li>
            <img :src="cover.key" alt="" width="72" height="72">
            <span class="name">{{ cover.name }}<br><a :href="song.url" target="_blank" rel="noopener noreferrer">{{ song.title === cover.name ? 'Open on YouTube' : `${song.title} on YouTube` }}</a></span>
          </li>
        </ul>
        <template #actions><button class="btn" @click="share">{{ copied ? 'Copied' : 'Share' }}</button></template>
        <template #after><FeedbackBox :game="NAME"/></template>
      </EndCard>
    </template>

    <template v-else>
      <div v-if="phase === 'error'" class="intro">
        <h1>{{ NAME }}</h1>
        <p>The covers aren't loading. Check your connection and try again.</p>
        <button class="btn go" @click="retry">Try again</button>
      </div>
      <StartCard v-else :name="NAME" :lines="['A cover has shattered.', 'Tap two pieces, or drag, to swap them.', 'A piece in its place gets a green frame and stays.', 'The song returns as you mend it.']"
                 :best="best[size] ? `Best ${best[size]} swaps` : ''" :waiting="!upcoming" :songs="choice.note" @start="start">
        <div class="pair" role="group" aria-label="Size">
          <button v-for="n in [9, 16]" :key="n" class="btn" :class="{ chosen: size === n }" :aria-pressed="size === n" @click="pick(n)">{{ n }} pieces</button>
        </div>
      </StartCard>
    </template>
  </main>
</template>

<style scoped>
/* The board is the largest square that leaves room above; the clock lines up with it. */
main.shatter.play { --side: min(100vw - 32px, 560px, 100dvh - var(--head) - 170px); }
main.shatter.play .clock { width: var(--side); }
.hear.off { border-color: var(--border); color: var(--quiet); }
.board { position: relative; flex: none; width: var(--side); aspect-ratio: 1; margin: 0 auto; background: var(--filled); touch-action: none; user-select: none; -webkit-user-select: none; }
.tile { position: absolute; left: 0; top: 0; padding: 1px; cursor: grab; transition: transform .22s ease, padding .6s; -webkit-touch-callout: none; }
.tile span { display: block; width: 100%; height: 100%; }
/* A loose piece sits small in its place. In the right one it fills it, in a green frame. */
.tile:not(.fixed) span { transform: scale(.92); }
.tile.fixed { padding: 0; cursor: default; }
.tile.fixed::after { content: ""; position: absolute; inset: 0; border: 2px solid var(--right); transition: opacity .6s; }
.tile.stuck { z-index: 3; }
.tile.stuck span, .tile.stuck::after { animation: stay .4s ease-in-out; }
@keyframes stay { 20%, 60% { translate: -4px; } 40%, 80% { translate: 4px; } }
.tile:focus-visible { z-index: 2; outline: 3px solid var(--text); outline-offset: -4px; }
.tile.picked { z-index: 2; }
.tile.picked span { outline: 3px solid var(--text); outline-offset: -3px; }
.tile.held { z-index: 3; cursor: grabbing; transition: none; opacity: .9; }
.tile.glow span { outline: 3px solid var(--text); outline-offset: -3px; }
.solved .tile { padding: 0; cursor: default; }
.solved .tile::after { opacity: 0; }
.song-rows .name a { display: inline-block; padding: 6px 0; font-weight: 400; }
@media (max-height: 600px) { main.shatter.play { --side: min(100vw - 32px, 100dvh - var(--head) - 140px); } }
/* Phone on its side: the board on the left, the words on the right */
@media (max-height: 500px) and (min-width: 560px) {
  main.shatter.play { --side: min(100dvh - var(--head) - 16px, 100vw - 300px); grid-template-columns: var(--side) minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); padding-top: 4px; }
  main.shatter.play .board { grid-column: 1; grid-row: 1 / 3; align-self: center; }
  main.shatter.play .clock { grid-column: 2; grid-row: 1; width: 100%; }
  main.shatter.play .view { grid-column: 2; grid-row: 2; }
}
</style>
