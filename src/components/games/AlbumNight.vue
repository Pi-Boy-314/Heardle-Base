<script setup>
// Album Night: listen through an album in order, with a different small round for each song. Rules: albumnight.js.
// The night can be left at any time and picked up again at the same track.
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, triggerRef } from 'vue';
import settings from '@/settings/settings.json';
import extras from '@/settings/extras.json';
import audioNames from '@/settings/audio.json';
import gameAudio from '@/settings/game-audio.json';
import { fits, known, nights, plan, rightAnswer, score, shareText, tries } from '@/albumnight';
import { cut, loudest } from '@/blip';
import { albumArt } from '@/cover';
import { load, RATE, silence, wavUrl } from '@/snip';
import { moment, special } from '@/clips';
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

const NAME = 'Album Night';
const REWARD = 10;
// Today's song is left out until the daily puzzle is done (pool.js).
const songs = playable();
const byId = new Map(songs.map((s) => [s.id, s]));
const albums = nights(extras.albums, songs, audioNames);
const stems = new Map(gameAudio.stems.map((s) => [s.id, s.files]));
const art = (a) => albumArt(a.tracks);

const saved = ref(readSaved('albumNights', {}));
const goesOn = (a) => fits(saved.value[a.name], byId) && saved.value[a.name].results.length < saved.value[a.name].rounds.length;
const album = ref(albums.find(goesOn) ?? albums[0]);
const phase = ref('ready'); // ready, play, over, error
const night = shallowRef(null);
const at = ref(0), heard = ref(false), missed = ref([]), picked = ref(''), playing = ref(false), ready = ref(false), copied = ref(false);
const list = ref();
let clips = [], quiet, run = 0, urls = [];

const round = computed(() => night.value.rounds[at.value]);
const total = computed(() => night.value.rounds.length);
const done = computed(() => night.value.results.length);
const song = (id) => byId.get(id);

function save() {
  saved.value = { ...saved.value, [album.value.name]: night.value };
  writeSaved('albumNights', saved.value);
  triggerRef(night);
}

const url = (data) => { const u = wavUrl(data); urls.push(u); return u; };
/** The clips of a round: one for each try. */
async function make(r) {
  if (r.kind === 'next') return [];
  if (r.kind === 'stems' && stems.has(r.id)) return [special(stems.get(r.id)[0]), special(stems.get(r.id)[2])];
  if (r.kind === 'same') {
    const pieces = await Promise.all([moment(r.id, r.parts[0]), moment(r.other, r.parts[1])].map(async (u) => {
      const data = await load(u);
      return cut(data, RATE, loudest(data, RATE), 3);
    }));
    // Both moments in one clip, with a breath between them.
    const both = new Float32Array(pieces[0].length * 2 + RATE * .7);
    both.set(pieces[0]);
    both.set(pieces[1], both.length - pieces[1].length);
    return [url(both)];
  }
  const data = await load(moment(r.id, 1));
  const from = loudest(data, RATE);
  if (r.kind === 'blip') return [.5, 2].map((s) => url(cut(data, RATE, from, s)));
  return [3, 6].map((s) => url(cut(data, RATE, from, s).reverse()));
}

function hush() {
  clearTimeout(quiet);
  sound.stop();
  playing.value = false;
}
function sing(src, longest) {
  hush();
  const mine = run;
  sound.play(src, {
    onStart: () => { if (mine !== run) return; playing.value = true; quiet = setTimeout(hush, longest * 1000 + 250); },
    onError: (e) => { if (e?.name !== 'NotAllowedError' && mine === run) phase.value = 'error'; },
  });
}
const clip = computed(() => Math.min(missed.value.length, clips.length - 1));
const listen = () => { if (ready.value && clips.length) sing(clips[clip.value], 12); };

async function ask() {
  const mine = ++run;
  hush();
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  clips = [];
  heard.value = ready.value = false;
  missed.value = [];
  picked.value = '';
  let made;
  try { made = await make(round.value); } catch { if (mine === run) phase.value = 'error'; return; }
  if (mine !== run) return;
  clips = made;
  ready.value = true;
  listen();
}

function start() {
  sound.unlock(silence()); // claims the tap for the clips to come
  const old = saved.value[album.value.name];
  night.value = goesOn(album.value) ? old : { rounds: plan(album.value, stems), results: [] };
  at.value = night.value.results.length;
  copied.value = false;
  phase.value = 'play';
  save();
  scrollTo(0, 0);
  ask();
}
/** A new night for the album just finished. */
function again() {
  const { [album.value.name]: gone, ...rest } = saved.value;
  saved.value = rest;
  start();
}

async function choose(id) {
  if (heard.value) return;
  const r = round.value, right = id === rightAnswer(r);
  if (!right && missed.value.length + 1 < tries(r)) {
    missed.value = [id];
    listen();
    return;
  }
  picked.value = id;
  night.value.results.push(score(r, missed.value.length, right));
  if (right && r.kind !== 'same' && r.kind !== 'next') named(r.id);
  save();
  heard.value = true;
  sing(moment(r.id, 2), REWARD);
  await nextTick();
  const line = list.value?.children[at.value];
  if (line) list.value.scrollTop = line.offsetTop - list.value.clientHeight / 2 + line.clientHeight;
}

function next() {
  if (!heard.value) return;
  if (at.value + 1 < total.value) { at.value++; ask(); return; }
  hush();
  record('albumnight', { score: known(night.value.results) });
  note(NAME, { result: `${album.value.name}, ${known(night.value.results)} of ${total.value}` });
  phase.value = 'over';
  scrollTo(0, 0);
}

function favorite(id) { night.value.favorite = id; save(); }
function leave() { run++; hush(); phase.value = 'ready'; }
async function share() {
  copied.value = await shareOrCopy(shareText(settings['heardle-name'], night.value.results, settings['site-url']));
}

const asked = computed(() => {
  const r = round.value, second = missed.value.length;
  const said = {
    blip: second ? 'Two seconds. Which song?' : 'Half a second. Which song?',
    back: 'Backwards. Which song?',
    stems: second ? 'Now with bass and melody.' : 'Only the drums. Which song?',
    next: `What comes after “${song(night.value.rounds[at.value - 1]?.id)?.title}”?`,
    same: 'Two moments. Same song?',
  }[r.kind];
  return second ? `Not that one. ${said}` : said;
});
const options = computed(() => {
  const r = round.value;
  const all = r.kind === 'same' ? [{ id: 'same', label: 'Same song' }, { id: 'different', label: 'Two different songs' }]
    : r.options.map((id) => ({ id, label: song(id).title }));
  return all.filter((o) => !missed.value.includes(o.id));
});
const said = computed(() => {
  const got = night.value.results[at.value], r = round.value;
  const truth = r.kind !== 'same' ? '' : r.other === r.id ? 'It was the same song.' : `The other was “${song(r.other).title}”.`;
  return `${got ? 'You knew it.' : 'Now you know.'} ${truth}`;
});

function keys(e) {
  if (phase.value !== 'play' || e.key !== 'Enter' || e.repeat || document.querySelector('dialog[open]')) return;
  if (heard.value) { e.preventDefault(); next(); }
  else if (document.activeElement === document.body) listen();
}
onMounted(() => document.addEventListener('keydown', keys));
onUnmounted(() => { leave(); urls.forEach((u) => URL.revokeObjectURL(u)); document.removeEventListener('keydown', keys); });
</script>

<template>
  <main class="game album-night" :class="{ 'play play-area has-button': phase === 'play', heard: phase === 'play' && heard }">
    <template v-if="!album">
      <div class="intro"><h1>{{ NAME }}</h1><p>No album is long enough yet.</p></div>
    </template>

    <template v-else-if="phase === 'play'">
      <h1 class="sr">{{ NAME }}</h1>
      <ClockLine :score="`${known(night.results)} known`" :seconds="`${at + 1}/${total}`" :hurry="false" best="" :share="done / total"/>
      <div class="view">
        <button v-if="!heard && round.kind !== 'next'" class="play" :class="{ on: playing }" :disabled="!ready" :aria-label="playing ? 'Stop' : 'Play the clip'" @click="playing ? hush() : listen()"><Icon :name="playing ? 'stop' : 'play'"/></button>
      </div>
      <template v-if="!heard">
        <p class="about" role="status">{{ asked }}</p>
        <AnswerList :key="`${at}-${missed.length}`" :options="options" picked="" :locked="false" @pick="choose"/>
        <button class="btn" @click="leave">Leave for now</button>
      </template>
      <template v-else>
        <p class="about" role="status">{{ said }}</p>
        <ol ref="list" class="tracks part">
          <li v-for="(r, i) in night.rounds" :key="r.id" :class="{ now: i === at }">
            <span class="n">{{ i + 1 }}</span>
            <span class="name">{{ i < done ? song(r.id).title : '' }}</span>
            <template v-if="i < done"><Icon :name="night.results[i] ? 'tick' : 'cross'"/><span class="sr">{{ night.results[i] ? 'Known' : 'Missed' }}</span></template>
          </li>
        </ol>
        <button class="btn go" @click="next">{{ at + 1 < total ? 'Next track' : 'See your night' }}</button>
      </template>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard :title="album.name" :number="known(night.results)" :word="`of ${total} known`" @again="again">
        <h2 id="favorite">Your favorite tonight?</h2>
        <div class="favorites" role="group" aria-labelledby="favorite">
          <button v-for="(r, i) in night.rounds" :key="r.id" class="btn" :class="{ chosen: night.favorite === r.id }" :aria-pressed="night.favorite === r.id" @click="favorite(r.id)">
            <span class="n">{{ i + 1 }}</span><span class="name">{{ song(r.id).title }}</span>
            <Icon :name="night.results[i] ? 'tick' : 'cross'"/><span class="sr">{{ night.results[i] ? 'Known' : 'Missed' }}</span>
          </button>
        </div>
        <template #actions>
          <button class="btn" @click="leave">Another album</button>
          <button class="btn" @click="share">{{ copied ? 'Copied' : 'Share' }}</button>
        </template>
        <template #after><FeedbackBox :game="NAME"/></template>
      </EndCard>
    </template>

    <template v-else>
      <div v-if="phase === 'error'" class="intro">
        <h1>{{ NAME }}</h1>
        <p>The clips aren't loading. Check your connection and try again.</p>
        <button class="btn go" @click="leave">Try again</button>
      </div>
      <StartCard v-else :name="NAME" :lines="['An album, in order.', 'A different little game for every song.', 'Then you hear it. Leave whenever you like.']" :start="goesOn(album) ? 'Continue' : 'Start'" :keys="4" @start="start">
        <div class="albums" role="group" aria-label="Album">
          <button v-for="a in albums" :key="a.name" class="btn" :class="{ chosen: a === album }" :aria-pressed="a === album" @click="album = a">
            <img :src="art(a)" alt="" width="36" height="36">
            <span>{{ a.name }}</span>
            <small>{{ goesOn(a) ? `Track ${saved[a.name].results.length + 1} of ${saved[a.name].rounds.length}` : `${a.tracks.length} songs` }}</small>
          </button>
        </div>
      </StartCard>
    </template>
  </main>
</template>

<style scoped>
.albums, .favorites { display: flex; flex-direction: column; gap: 8px; }
.albums .btn, .favorites .btn { justify-content: flex-start; height: auto; min-height: 48px; padding: 6px 12px; text-align: left; white-space: normal; line-height: 1.2; }
.albums img { flex: none; border-radius: 3px; }
.albums span, .favorites .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.albums small { font-size: 14px; font-weight: 400; white-space: nowrap; }
.favorites .btn { font-size: 15px; font-weight: 600; }
.favorites .icon { flex: none; width: 18px; height: 18px; }
h2 { font-size: 22px; }
.n { flex: none; min-width: 22px; font-weight: 400; }
.album-night.play .choices { --choice: clamp(44px, calc((100dvh - 420px) / 4), 52px); }
.album-night.play .about { font-size: 16px; }
/* The track list takes the answers' place while the song plays. It alone scrolls. */
.tracks { position: relative; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; list-style: none; width: calc(100% - 32px); max-width: 560px; margin: 0 auto; padding: 4px 0; border-block: 1px solid var(--border); }
.tracks li { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 2px 8px; border: 2px solid transparent; border-radius: 3px; font-size: 15px; font-weight: 600; line-height: 1.2; }
.tracks li:not(.now) + li:not(.now) { border-top-color: var(--border); }
.tracks .n { color: var(--quiet); }
.tracks .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.tracks .icon { flex: none; width: 18px; height: 18px; }
/* The line of the song you are hearing lights up */
.tracks li.now { background: var(--filled); border-color: var(--text); animation: lit 1s ease-out; }
@keyframes lit { from { background: transparent; } }
@media (max-height: 600px) {
  .album-night.play .about { margin-bottom: 6px; }
  .album-night.play .choices { --choice: 44px; }
}
/* Phone on its side: the clock and the question on the left, answers or tracks on the right */
@media (max-height: 500px) and (min-width: 560px) {
  main.game.album-night.play > .choices { grid-template-columns: minmax(0, 1fr); grid-template-rows: repeat(4, 48px); grid-auto-flow: row; grid-row: 1 / 3; }
  main.game.album-night.play > .btn { grid-column: 2; grid-row: 3; }
  main.game.album-night.play > .about { grid-column: 1; }
  main.game.album-night.heard > .tracks { grid-column: 2; grid-row: 1 / 3; max-width: none; width: 100%; }
}
</style>
