<script setup>
// Speed runs: tap an album's songs in track order, against the clock.
import { albumArt } from '@/cover';
import { computed, onUnmounted, ref } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import audioNames from '@/settings/audio.json';
import extras from '@/settings/extras.json';
import { albumRuns, shuffled } from '@/rapid';
import { note } from '@/playtest';
import { fingerprint } from '@/challenge';
import { useFriend } from '@/friend';
import { shareOrCopy } from '@/share';
import { readSaved, writeSaved } from '@/storage';
import { go } from '@/nav';
import * as sound from '@/sound';
import { calm, prefs, setPrefs } from '@/prefs';
import { paceOf, passed, placeOn, standing } from '@/race';
import ClockLine from '@/components/ui/ClockLine.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import { finish as record } from '@/stats';

const NAME = 'Album Speedrun';
const PENALTY = 3000;

const byId = Object.fromEntries(music.map((song) => [song.id, song]));
const newest = (album) => extras.released[album.songs[0]] ?? '';
const albums = [...extras.albums].sort((a, b) => newest(b).localeCompare(newest(a)))
  .map((album) => ({ ...album, art: albumArt(album.songs.map((id) => byId[id])), runs: albumRuns(album) }));
const bests = ref(readSaved('albumBests', {}));
const paces = ref(readSaved('albumPaces', {})); // when each tap of the best run came, to race it

const album = ref(null), run = ref(null);
const phase = ref('choose'); // choose, ready, play, over
const tiles = ref([]);
const placed = ref(0); // how many are in order so far
const mistakes = ref(0), wrong = ref(''), elapsed = ref(0), isNew = ref(false), copied = ref(false);
let startedAt = 0, timer, flash, times = [];
const racing = ref(prefs().race), still = calm();
const toggleRace = () => (racing.value = setPrefs({ race: !racing.value }).race);

const clock = (ms) => {
  const s = ms / 1000;
  return s < 60 ? s.toFixed(1) : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};
const position = (id) => run.value.songs.indexOf(id);
const took = (ms) => `${clock(ms)}${ms < 60000 ? ' seconds' : ''}`;
// A challenge counts in tenths of a second.
const tenths = computed(() => Math.round(Number((elapsed.value / 1000).toFixed(1)) * 10));
const friend = useFriend('speedrun', { name: NAME, said: (n) => `did it in ${took(n * 100)}`, ids: () => run.value?.songs ?? [], arrive, close: 20, lower: true });
const toBeat = computed(() => friend.toBeat !== undefined ? `To beat ${clock(friend.toBeat * 100)}` : bestText.value);
const won = computed(() => tenths.value < friend.toBeat);
const title = computed(() => album.value ? [album.value.name, run.value.side].filter(Boolean).join(', ') : '');
const clip = (id) => `/audio/${audioNames[id]}-2.m4a`;
const bestText = computed(() => run.value && bests.value[run.value.key] ? `Best ${clock(bests.value[run.value.key])}` : '');

// Never in a friend's challenge: there is only their time to beat.
const pace = computed(() => {
  const key = run.value?.key, challenge = phase.value === 'ready' ? friend.next?.challenge : friend.now?.challenge;
  return key && !challenge && bests.value[key] ? paceOf(paces.value[key], run.value.songs.length, bests.value[key] / 1000) : null;
});
const race = computed(() => {
  if (!racing.value || !pace.value) return undefined;
  const at = elapsed.value / 1000;
  return { place: placeOn(pace.value, at, still), said: standing(placed.value, passed(pace.value, at)) };
});

function pick(chosenAlbum, chosenRun) {
  if (friend.next.challenge) friend.again();
  album.value = chosenAlbum;
  run.value = chosenRun;
  phase.value = 'ready';
}
const count = () => (elapsed.value = Date.now() - startedAt + mistakes.value * PENALTY);
function start() {
  tiles.value = shuffled(run.value.songs, friend.begin().rng('tiles'));
  placed.value = mistakes.value = elapsed.value = 0;
  times = [];
  isNew.value = copied.value = false;
  wrong.value = '';
  phase.value = 'play';
  sound.unlock(clip(run.value.songs[0]));
  startedAt = Date.now();
  clearInterval(timer);
  timer = setInterval(count, 100);
}
function tap(id) {
  if (phase.value !== 'play' || position(id) < placed.value) return;
  if (position(id) !== placed.value) {
    mistakes.value++;
    count();
    wrong.value = id;
    clearTimeout(flash);
    flash = setTimeout(() => (wrong.value = ''), 450);
    return;
  }
  placed.value++;
  count();
  times.push(Math.round(elapsed.value / 10) / 100);
  wrong.value = '';
  // Each right answer plays a bit of the song, so a run is a tour of the album.
  sound.play(clip(id));
  if (placed.value === run.value.songs.length) finish();
}
function finish() {
  clearInterval(timer);
  count();
  phase.value = 'over';
  const best = bests.value[run.value.key];
  note(NAME, { result: `${title.value} (${run.value.songs.length} songs) in ${clock(elapsed.value)}s, ${mistakes.value} mistakes` });
  record('speedrun', { album: run.value.key, seconds: elapsed.value / 1000 });
  if (!best || elapsed.value < best) {
    isNew.value = !!best;
    bests.value = { ...bests.value, [run.value.key]: elapsed.value };
    writeSaved('albumBests', bests.value);
    paces.value = { ...paces.value, [run.value.key]: times };
    writeSaved('albumPaces', paces.value);
  }
  friend.again();
}
function leave() {
  clearInterval(timer);
  sound.stop();
  if (location.hash.includes('?c=')) window.history.replaceState(null, '', '#speedrun');
  phase.value = 'choose';
}
/** The album a friend ran, when the address has one; otherwise the list of albums. */
function arrive() {
  clearInterval(timer);
  sound.stop();
  const wanted = friend.open().challenge?.album;
  const found = wanted && albums.flatMap((item) => item.runs.map((r) => [item, r])).find(([, r]) => fingerprint([r.key]) === wanted);
  if (found) { [album.value, run.value] = found; phase.value = 'ready'; }
  else phase.value = 'choose';
}
arrive();
async function share() {
  const how = mistakes.value ? `${mistakes.value} ${mistakes.value === 1 ? 'mistake' : 'mistakes'}` : 'no mistakes';
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: 💿 ${title.value} in ${clock(elapsed.value)}${elapsed.value < 60000 ? ' seconds' : ''}, ${how}\n${settings['site-url']}`);
}
onUnmounted(() => { clearInterval(timer); clearTimeout(flash); sound.stop(); });
</script>

<template>
  <main v-if="phase === 'choose'" class="games-screen">
    <h1>{{ NAME }}</h1>
    <p class="part">Tap an album's songs in track order, as fast as you can. Pick one.</p>
    <section v-for="item in albums" :key="item.name" class="album part">
      <img :src="item.art" alt="" width="64" height="64" loading="lazy">
      <div>
        <h3>{{ item.name }} <small>{{ item.songs.length }} songs</small></h3>
        <div class="runs">
          <button v-for="choice in item.runs" :key="choice.key" class="btn" @click="pick(item, choice)">
            {{ choice.side.replace(' album', '') || 'Play' }} <small v-if="bests[choice.key]">{{ clock(bests[choice.key]) }}</small>
          </button>
        </div>
      </div>
    </section>
    <div class="below"><button class="btn" @click="go('games')">All games</button></div>
  </main>

  <main v-else class="game" :class="{ 'play play-area speed': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">{{ title }}</h1>
      <ClockLine :score="`Track ${placed + 1} of ${run.songs.length}`" :seconds="clock(elapsed)" :best="toBeat" :share="1 - placed / run.songs.length" :race="race"/>
      <div class="tiles" :style="{ '--n': Math.ceil(tiles.length / 2), '--w': Math.ceil(tiles.length / 4) }">
        <button v-for="id in tiles" :key="id" :class="{ right: position(id) < placed, wrong: wrong === id, shake: wrong === id }"
                :aria-disabled="position(id) < placed || undefined" @pointerdown.prevent="tap(id)" @keydown.enter.prevent="tap(id)" @keydown.space.prevent="tap(id)">
          <b v-if="position(id) < placed">{{ position(id) + 1 }}</b><span class="text">{{ byId[id].title }}</span>
        </button>
      </div>
      <button class="btn quit" @click="leave">Give up</button>
    </template>

    <template v-else-if="phase === 'ready'">
      <StartCard :name="title" :lines="friend.lines([`${run.songs.length} songs. Tap them from first to last.`, `A wrong tap adds ${PENALTY / 1000} seconds.`])" :best="bestText" start="Start" @start="start">
        <button v-if="pace" class="switch" role="switch" :aria-checked="racing" @click="toggleRace">
          <span><b>Race your best run</b></span><i/>
        </button>
        <template #actions><button class="btn" @click="leave">Pick another</button></template>
      </StartCard>
    </template>

    <template v-else>
      <EndCard :title="friend.title(tenths, title)" :number="clock(elapsed)" :word="mistakes ? `with ${mistakes} ${mistakes === 1 ? 'mistake' : 'mistakes'}` : 'no mistakes'" :best="bestText" :is-new="isNew" @again="start">
        <p v-if="friend.theirs">{{ title }}. {{ friend.theirs }}</p>
        <ol class="order"><li v-for="id in run.songs" :key="id">{{ byId[id].title }}</li></ol>
        <template #actions>
          <button class="btn" @click="friend.send(tenths, { album: fingerprint([run.key]) })">{{ friend.sent ? 'Copied' : 'Challenge a friend' }}</button>
          <button class="btn" @click="share">{{ copied ? 'Copied' : 'Share time' }}</button>
          <button class="btn" @click="leave">Pick another</button>
        </template>
        <template #after><FeedbackBox :game="NAME"/></template>
      </EndCard>
    </template>
  </main>
</template>
