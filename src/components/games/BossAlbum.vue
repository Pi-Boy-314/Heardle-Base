<script setup>
// Boss Album: the album is the boss. Name its songs to turn over its cover tile by tile. Rules: boss.js.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import settings from '@/settings/settings.json';
import extras from '@/settings/extras.json';
import audioNames from '@/settings/audio.json';
import { ANSWER, answer, bosses, choices, clipFor, clipLabel, HEARTS, keep, lost, MOST, newFight, shareText, time, won } from '@/boss';
import { cut, loudest } from '@/blip';
import { load, RATE, silence, wavUrl } from '@/snip';
import { albumArt } from '@/cover';
import { moment } from '@/clips';
import { randomPart } from '@/rapid';
import { playable } from '@/pool';
import { note } from '@/playtest';
import { named } from '@/named';
import { readSaved, writeSaved } from '@/storage';
import { shareOrCopy } from '@/share';
import { finish as record } from '@/stats';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import AnswerList from '@/components/ui/AnswerList.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import BossCover from '@/components/games/BossCover.vue';

const NAME = 'Boss Album';
const AFTER_RIGHT = 1300, AFTER_WRONG = 3000;
// Today's song is left out until the daily puzzle is done (pool.js).
const albums = bosses(extras.albums, playable(), audioNames).map((a) => ({ ...a, art: albumArt(a.songs).replace(/\/\d+x\d+-/, '/500x500-') }));

const records = ref(readSaved('bossRecords', {}));
const album = ref(albums.find((a) => !records.value[a.name]) ?? albums[0]);
const oneHeart = ref(false);
const phase = ref('ready'); // ready, play, over, error
const state = ref('loading'); // loading, asking, right, wrong
const fight = shallowRef(null), turn = shallowRef(null), picked = ref('');
const struck = ref(false);
const left = ref(ANSWER), heard = ref(false), playing = ref(false), seconds = ref(0), isNew = ref(false), copied = ref(false);
let upcoming, deadline = 0, ticker, later, quiet, started = 0, run = 0, urls = [];

const record_ = computed(() => records.value[album.value.name]);
const over = computed(() => phase.value === 'over');
const victory = computed(() => over.value && won(fight.value));

/** Fetches and cuts the next clip ahead of time. */
async function prepare(f) {
  const id = f.pile[0], clip = clipFor(f);
  const data = await load(moment(id, randomPart()));
  let part = cut(data, RATE, loudest(data, RATE), clip.seconds);
  if (clip.backwards) part = part.reverse();
  const url = wavUrl(part);
  urls.push(url);
  if (urls.length > 3) URL.revokeObjectURL(urls.shift());
  return { id, url, ...clip, options: choices(id, album.value.songs) };
}

function hush() {
  clearTimeout(quiet);
  sound.stop();
  playing.value = false;
}
function listen() {
  hush();
  const mine = run;
  sound.play(turn.value.url, {
    onStart: () => {
      if (mine !== run) return;
      playing.value = true;
      quiet = setTimeout(hush, turn.value.seconds * 1000 + 250);
      // The ten seconds begin with the first sound, so a slow phone is not punished.
      if (!heard.value) { heard.value = true; deadline = Date.now() + ANSWER * 1000; }
    },
    onError: (e) => { if (e?.name !== 'NotAllowedError' && mine === run) phase.value = 'error'; },
  });
}

async function ask() {
  const mine = run;
  state.value = 'loading';
  struck.value = false;
  let next;
  try { next = await upcoming; } catch { if (mine === run) phase.value = 'error'; return; }
  if (mine !== run) return;
  turn.value = next;
  picked.value = '';
  left.value = ANSWER;
  heard.value = false;
  state.value = 'asking';
  listen();
}

function start() {
  run++;
  clearTimeout(later);
  sound.unlock(silence()); // claims the tap for the clips to come
  fight.value = newFight(album.value.songs, { oneHeart: oneHeart.value });
  turn.value = null;
  isNew.value = copied.value = false;
  phase.value = 'play';
  started = Date.now();
  upcoming = prepare(fight.value);
  clearInterval(ticker);
  ticker = setInterval(tick, 100);
  scrollTo(0, 0);
  ask();
}

function tick() {
  if (state.value !== 'asking' || !heard.value) return;
  left.value = Math.max(0, (deadline - Date.now()) / 1000);
  if (!left.value) choose('');
}

/** A pick, or '' when the time ran out. */
function choose(id) {
  if (state.value !== 'asking') return;
  const right = id === turn.value.id, mine = run;
  picked.value = id;
  state.value = right ? 'right' : 'wrong';
  hush();
  fight.value = answer(fight.value, right);
  if (right) named(turn.value.id);
  struck.value = !right;
  const ended = won(fight.value) || lost(fight.value);
  if (!ended) { upcoming = prepare(fight.value); upcoming.catch(() => {}); }
  later = setTimeout(() => { if (mine === run) (ended ? finish() : ask()); }, right ? AFTER_RIGHT : AFTER_WRONG);
}

function finish() {
  clearInterval(ticker);
  hush();
  struck.value = false;
  const f = fight.value, win = won(f);
  seconds.value = Math.round((Date.now() - started) / 1000);
  const before = record_.value;
  const after = keep(before, { win, hearts: f.hearts, seconds: seconds.value, oneHeart: oneHeart.value });
  isNew.value = win && (!before || f.hearts > before.hearts || seconds.value < before.seconds);
  if (after) {
    records.value = { ...records.value, [album.value.name]: after };
    writeSaved('bossRecords', records.value);
  }
  record('boss', { score: f.lit.length });
  note(NAME, { result: `${album.value.name}, ${f.lit.length} of ${f.panes} tiles, ${f.hearts} hearts` });
  phase.value = 'over';
  scrollTo(0, 0);
}

function pick(a) {
  album.value = a;
  if (!records.value[a.name]) oneHeart.value = false;
}
function quit() { run++; clearTimeout(later); clearInterval(ticker); hush(); phase.value = 'ready'; }
async function share() {
  copied.value = await shareOrCopy(shareText(settings['heardle-name'], fight.value, oneHeart.value, settings['site-url']));
}

const heartRow = computed(() => Array.from({ length: oneHeart.value ? 1 : HEARTS }, (_, i) => i < fight.value.hearts));
const said = computed(() => state.value === 'right' ? 'A tile turns over.' : state.value === 'wrong' ? `${picked.value ? 'The album strikes back.' : 'Too late.'}` : '');

function keys(e) {
  if (phase.value === 'play' && state.value === 'asking' && e.key === 'Enter' && !e.repeat && document.activeElement === document.body) listen();
}
onMounted(() => document.addEventListener('keydown', keys));
onUnmounted(() => { quit(); urls.forEach((url) => URL.revokeObjectURL(url)); document.removeEventListener('keydown', keys); });
</script>

<template>
  <main class="game boss" :class="{ 'play play-area': phase === 'play' }">
    <template v-if="!album">
      <div class="intro"><h1>{{ NAME }}</h1><p>No album is long enough yet.</p></div>
    </template>

    <template v-else-if="phase === 'play'">
      <h1 class="sr">{{ NAME }}</h1>
      <div class="hud">
        <ClockLine score="" :seconds="Math.ceil(left)" :hurry="heard && left <= 3" :best="`${fight.lit.length}/${fight.panes}`" :share="left / ANSWER"/>
        <p class="hearts" role="img" :aria-label="`${fight.hearts} of ${heartRow.length} hearts`">
          <svg v-for="(full, i) in heartRow" :key="i" viewBox="-12 -11 24 22" :class="{ gone: !full }">
            <path class="empty" :class="{ full }" d="M0 9C-13 0-11-9-5-9C-2-9 0-6 0-4C0-6 2-9 5-9C11-9 13 0 0 9Z"/>
            <!-- The two halves are only there to fall apart. -->
            <template v-if="!full">
              <path class="half l" d="M0 9C-13 0-11-9-5-9C-2-9 0-6 0-4L-2.500 0L1.500 3Z"/>
              <path class="half r" d="M0 9C13 0 11-9 5-9C2-9 0-6 0-4L-2.500 0L1.500 3Z"/>
            </template>
          </svg>
        </p>
      </div>
      <div class="view">
        <BossCover :class="{ struck }" :cover="album.art" :name="album.name" :panes="fight.panes" :lit="fight.lit"/>
      </div>
      <div class="say">
        <p class="about" role="status">{{ said || (turn ? clipLabel(turn) : 'Listen') }}</p>
        <button class="hear" :disabled="state !== 'asking'" aria-label="Play the clip again" @click="listen"><Icon name="play"/></button>
      </div>
      <AnswerList v-if="turn" :key="`${turn.id}-${fight.lit.length}-${fight.hearts}`" :options="turn.options" :right="turn.id" :picked="picked" :locked="state !== 'asking'" @pick="choose"/>
    </template>

    <template v-else-if="over">
      <div class="view win" key="over">
        <BossCover :cover="album.art" :name="album.name" :panes="fight.panes" :lit="fight.lit" :whole="victory"/>
      </div>
      <EndCard :title="victory ? `${album.name} is yours` : 'Try again'" :number="victory ? fight.hearts : `${fight.lit.length}/${fight.panes}`"
               :word="victory ? (fight.hearts === 1 ? 'heart left' : 'hearts left') : 'tiles turned'" :best="victory ? `Time ${time(seconds)}` : ''" :is-new="isNew" @again="start">
        <p v-if="isNew">Time {{ time(seconds) }}</p>
        <p v-if="victory && !oneHeart">One heart mode is open.</p>
        <template #actions>
          <button class="btn" @click="quit">Another album</button>
          <button class="btn" @click="share">{{ copied ? 'Copied' : 'Share' }}</button>
        </template>
        <template #after><FeedbackBox :game="NAME"/></template>
      </EndCard>
    </template>

    <template v-else>
      <div class="view" key="ready">
        <BossCover v-if="phase === 'ready'" :cover="album.art" :name="album.name" :panes="Math.min(MOST, album.songs.length)" :whole="!!record_"/>
      </div>
      <div v-if="phase === 'error'" class="intro">
        <h1>{{ NAME }}</h1>
        <p>The clips aren't loading. Check your connection and try again.</p>
        <button class="btn go" @click="quit">Try again</button>
      </div>
      <StartCard v-else :name="NAME" :lines="['Name a song to turn over a tile of the cover.', `Ten seconds each. Clips get shorter.`, `${oneHeart ? 'One heart.' : `${HEARTS === 3 ? 'Three' : HEARTS} hearts.`} A miss takes one.`]" :keys="4" @start="start">
        <div class="albums" role="group" aria-label="Album">
          <button v-for="a in albums" :key="a.name" class="btn" :class="{ chosen: a === album }" :aria-pressed="a === album" @click="pick(a)">
            <!-- A beaten album shows its cover; the others are dark squares with their number of tiles. -->
            <img v-if="records[a.name]" class="thumb" :src="a.art" alt="" width="36" height="36">
            <b v-else class="thumb dark" :aria-label="`${Math.min(MOST, a.songs.length)} tiles`">{{ Math.min(MOST, a.songs.length) }}</b>
            <span>{{ a.name }}</span>
            <small v-if="records[a.name]"><Icon name="tick"/>{{ records[a.name].one ? 'One heart' : 'Beaten' }}</small>
          </button>
        </div>
        <p v-if="record_" class="best">Best: {{ record_.hearts }} {{ record_.hearts === 1 ? 'heart' : 'hearts' }}, {{ time(record_.seconds) }}</p>
        <button v-if="record_" type="button" role="switch" class="switch" :aria-checked="oneHeart" @click="oneHeart = !oneHeart">
          <span><b>One heart</b><span>One miss ends it.</span></span><i/>
        </button>
      </StartCard>
    </template>
  </main>
</template>

<style scoped>
/* The cover takes a square of the room it is given */
.view { container-type: size; }
.boss:not(.play) .view { height: clamp(150px, 32dvh, 320px); }
.boss.play .view { flex: 1; height: auto; min-height: 0; }
.hud { position: relative; flex: none; }
.hearts { position: absolute; top: 50%; left: max(16px, calc(50% - 280px)); display: flex; gap: 4px; translate: 0 -80%; }
.hearts svg { width: 26px; height: 24px; }
.empty { fill: none; stroke: var(--text); stroke-width: 1.6; }
.empty.full { fill: var(--wrong); stroke: var(--wrong); }
.struck { animation: strike .35s; }
@keyframes strike { 25% { transform: translateX(-10px); } 75% { transform: translateX(10px); } }
.say { display: flex; align-items: center; gap: 10px; flex: none; width: calc(100% - 32px); max-width: 560px; margin: 0 auto; }
.say .about { flex: 1; min-width: 0; margin: 0; font-size: 16px; }
.say .hear { width: 48px; height: 48px; }
.hear:disabled { opacity: .45; }
.boss.play .choices { --choice: clamp(44px, calc((100dvh - 420px) / 4), 52px); }
.albums { display: flex; flex-direction: column; gap: 8px; }
.albums .btn { justify-content: flex-start; height: auto; min-height: 52px; padding: 6px 12px; text-align: left; white-space: normal; line-height: 1.2; }
.albums .btn.chosen span, .albums .btn.chosen small { color: var(--page); }
.thumb { flex: none; width: 36px; height: 36px; object-fit: cover; border-radius: 3px; }
.thumb.dark { display: grid; place-items: center; background: var(--filled); color: var(--text); font-size: 14px; }
.albums span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.albums small { display: flex; align-items: center; gap: 4px; font-size: 14px; font-weight: 400; white-space: nowrap; }
.albums small .icon { width: 16px; height: 16px; }
@media (max-height: 600px) {
  .say .hear { width: 44px; height: 44px; }
  .boss.play .choices { --choice: 44px; }
}
/* Phone on its side: the cover and the clock on the left, the answers on the right */
@media (max-height: 500px) and (min-width: 560px) {
  main.game.boss.play > .choices { grid-template-columns: minmax(0, 1fr); grid-template-rows: repeat(4, 52px); grid-auto-flow: row; }
  .hud { grid-column: 1; }
  .hud .hearts { left: 0; }
  .say { grid-column: 1; grid-row: 3; width: 100%; margin: 0; }
  /* Before and after, the words take the whole screen. */
  main.game.boss:not(.play) .view { display: none; }
}
</style>
