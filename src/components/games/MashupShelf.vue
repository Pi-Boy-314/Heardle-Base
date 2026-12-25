<script setup>
// The Mashup Shelf: hand-picked pairs, the ones the player loves, and a way to put two songs together.
// Nothing here is a question: both songs are always named. A pair with today's song in it is simply not on the
// shelf, but a shared link always plays, since a link that didn't would give today's song away.
// #shelfmix?m=<file> opens on the pair a friend sent.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import audio from '@/settings/game-audio.json';
import music from '@/songs';
import pickFiles from '@/settings/mashup-picks.json';
import { partners, readMix, usable } from '@/mashup';
import { top } from '@/mixduel';
import { readSaved } from '@/storage';
import MixToday from '@/components/MixToday.vue';
import { can } from '@/needs';
import { catalogue } from '@/catalogue';
import { playable } from '@/pool';
import { without } from '@/reported';
import { matches } from '@/search';
import { special } from '@/clips';
import { go } from '@/nav';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import MixButtons, { hearts, readHearts, vote } from '@/components/MixButtons.vue';

const PARTS = [['picks', 'Our picks'], ['loved', 'Favorites'], ['mix', 'Mix your own']];
const songs = playable();
const byId = new Map(music.map((s) => [s.id, s]));
const all = usable(audio.mashups, songs);
const offered = without('mashup', all, (m) => m.file, 1); // not the ones reported as broken
const titles = (m) => m.ids.map((id) => byId.get(id).title);
const found = (files, among) => files.map((file) => among.find((m) => m.file === file)).filter(Boolean);
// The hand list for now: few and good. This becomes Top Mashups once hearts are counted by a server.
// It holds more than are shown, so that a pair left out today is not noticed.
const picks = found(pickFiles, offered).slice(0, 5);

// From your own duels on this phone, once there are enough of them.
const yours = found(top(readSaved('mixDuels', []), offered.map((m) => m.file)), offered).map((m) => ({ file: m.file, titles: titles(m) }));

const part = ref('picks');
const loved = shallowRef([]); // as it was on opening, so a heart taken back by mistake can be given again
const playing = ref(''), failed = ref(false);
readHearts();

function silence() {
  sound.stop();
  playing.value = '';
}
function play(file) {
  silence();
  failed.value = false;
  playing.value = file;
  sound.play(special(file), { next: () => 0, onError: (e) => {
    playing.value = '';
    if (e?.name !== 'NotAllowedError') failed.value = true;
  } });
}
const flip = (file) => playing.value === file ? silence() : play(file);
function show(key) {
  silence();
  failed.value = false;
  if (key === 'loved') loved.value = found(hearts.value, all);
  part.value = key;
}
const rows = computed(() => (part.value === 'picks' ? picks : loved.value).map((m) => ({ file: m.file, titles: titles(m) })));

// The pair a friend sent.
const inAddress = () => readMix(location.hash, usable(audio.mashups, music));
const gift = shallowRef(inAddress());
function moved() {
  const now = inAddress();
  if (now?.file === gift.value?.file) return;
  silence();
  gift.value = now;
}
/** On to the shelf itself. */
function browse(key) {
  history.replaceState(null, '', '#shelfmix');
  gift.value = null;
  show(key);
}

// Mix your own: a song, then one it fits with.
const starts = songs.filter((s) => partners(s.id, offered).length).sort((a, b) => a.title.localeCompare(b.title));
const text = ref(''), first = shallowRef(null), second = shallowRef(null), turned = ref(0);
const listed = computed(() => text.value.trim() ? matches(starts, text.value, starts.length) : starts);
const others = computed(() => !first.value ? [] : partners(first.value.id, offered)
  .map(({ id, mashups }) => ({ song: byId.get(id), mashups })).sort((a, b) => a.song.title.localeCompare(b.song.title)));
const now = computed(() => second.value?.mashups[turned.value % second.value.mashups.length]);

function pickFirst(song) {
  silence();
  first.value = song;
  second.value = null;
  text.value = '';
}
function pickSecond(other) {
  second.value = other;
  turned.value = 0;
  play(now.value.file); // inside the tap, so iPhones allow the sound
}
function swap() {
  turned.value++;
  play(now.value.file);
}
/** Another song in place of this one; the other stays. */
function swapOut(id) {
  silence();
  if (id === first.value.id) first.value = second.value.song;
  second.value = null;
}

// The one pair with a card to itself: the friend's, or the one just put together.
const card = computed(() => gift.value ?? (part.value === 'mix' && second.value ? now.value : null));

const EVENTS = ['hashchange', 'popstate'];
onMounted(() => {
  EVENTS.forEach((name) => addEventListener(name, moved));
  found(hearts.value, all).forEach((m) => vote(m.file, titles(m), true)); // hearts from before they counted as votes
});
onUnmounted(() => { EVENTS.forEach((name) => removeEventListener(name, moved)); silence(); });
</script>

<template>
  <main class="games-screen shelf-page">
    <h1>{{ gift ? 'For you' : 'Mashup Shelf' }}</h1>
    <MixToday v-if="!gift && can('mixday', catalogue)" full :playing="playing" @flip="flip"/>
    <div v-if="!gift" class="three parts" role="group" aria-label="Part of the shelf">
      <button v-for="[key, name] in PARTS" :key="key" class="btn" :class="{ chosen: part === key }" :aria-pressed="part === key" @click="show(key)">{{ name }}</button>
    </div>
    <p v-if="failed" class="part problem" role="alert">That clip isn’t loading. Check your connection and try again.</p>

    <template v-if="!gift && part !== 'mix'">
      <section v-if="rows.length" class="part">
        <ol class="song-rows">
          <li v-for="r in rows" :key="r.file" class="mix-row">
            <span class="name">{{ r.titles[0] }} <i>+</i> {{ r.titles[1] }}</span>
            <button class="hear" :aria-label="`${playing === r.file ? 'Stop' : 'Play'} ${r.titles.join(' and ')}`" @click="flip(r.file)"><Icon :name="playing === r.file ? 'stop' : 'play'"/></button>
            <MixButtons :file="r.file" :titles="r.titles"/>
          </li>
        </ol>
      </section>
      <div v-else class="part">
        <p v-if="part === 'loved'">Nothing here yet. Tap the heart on a mashup you like and it waits for you here.</p>
        <p v-else>Nothing to show today. Try Mix your own.</p>
        <button v-if="part === 'loved'" class="btn go wide" @click="show('picks')">Hear our picks</button>
      </div>
    </template>

    <section v-if="!gift && part === 'picks' && yours.length" class="part">
      <h2>Your top mashups</h2>
      <ol class="song-rows">
        <li v-for="(r, i) in yours" :key="r.file" class="mix-row">
          <span class="name">{{ i + 1 }}. {{ r.titles[0] }} <i>+</i> {{ r.titles[1] }}</span>
          <button class="hear" :aria-label="`${playing === r.file ? 'Stop' : 'Play'} ${r.titles.join(' and ')}`" @click="flip(r.file)"><Icon :name="playing === r.file ? 'stop' : 'play'"/></button>
          <MixButtons :file="r.file" :titles="r.titles"/>
        </li>
      </ol>
    </section>

    <template v-if="!gift && part === 'mix'">
      <p v-if="!second" class="part note">We offer only the pairs that fit together.</p>
      <div v-if="first && !second" class="part picked">
        <p><small>First song</small><b>{{ first.title }}</b></p>
        <button class="btn" aria-label="Change the first song" @click="pickFirst(null)">Change</button>
      </div>
      <section v-if="!first" class="part">
        <h2>Pick a song</h2>
        <div class="field"><input v-model="text" type="text" aria-label="Search for a song" placeholder="Search for the song" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" @keydown.enter="$event.target.blur()"></div>
        <ul class="song-rows choose">
          <li v-for="s in listed" :key="s.id"><button class="name" @click="pickFirst(s)">{{ s.title }}</button></li>
          <li v-if="!listed.length">Nothing matches.</li>
        </ul>
      </section>

      <template v-if="first">
        <section v-if="!second" class="part">
          <h2>Mix it with</h2>
          <ul class="song-rows choose">
            <li v-for="o in others" :key="o.song.id"><button class="name" @click="pickSecond(o)">{{ o.song.title }}</button></li>
          </ul>
        </section>
      </template>
    </template>

    <section v-if="card" class="part mixed">
      <h2 v-if="!gift">Your mashup</h2>
      <div v-for="(id, i) in card.ids" :key="id" class="half">
        <p><small>{{ ['The beat', 'The voice'][i] }}</small><a :href="byId.get(id).url" target="_blank" rel="noopener noreferrer">{{ byId.get(id).title }}</a></p>
        <button v-if="!gift" class="btn" :aria-label="`Change ${byId.get(id).title}`" @click="swapOut(id)">Change</button>
      </div>
      <button class="btn go wide" @click="flip(card.file)">{{ playing === card.file ? 'Stop' : 'Play the mashup' }}</button>
      <div class="under">
        <MixButtons :key="card.file" :file="card.file" :titles="titles(card)" :own="!gift" word/>
        <button v-if="!gift && second.mashups.length > 1" class="btn swap" @click="swap">Swap</button>
      </div>
    </section>
    <div v-if="gift" class="below">
      <button class="btn" @click="browse('mix')">Mix your own</button>
      <button class="btn" @click="browse('picks')">Mashup Shelf</button>
    </div>

    <div class="below">
      <FeedbackBox game="Mashup Shelf" keepsake/>
      <button v-if="can('mixduel', catalogue)" class="btn" @click="go('mixduel')">Mashup Duel</button>
      <button class="btn" @click="go('mashup')">Play Mashup</button>
      <button class="btn" @click="go('games')">All games</button>
    </div>
  </main>
</template>

<style scoped>
.parts .btn { padding: 0 4px; font-size: 15px; line-height: 1.2; white-space: normal; text-align: center; }
.note { font-size: 15px; color: var(--quiet); }
.wide { width: 100%; margin-top: 16px; }
h2 { margin-bottom: 12px; }
/* The part's own line is enough above its first row */
.part > .song-rows:first-child > li:first-child { border-top: 0; padding-top: 0; }
.name i { font-style: normal; color: var(--quiet); }
.half { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.half + .half { margin-top: 14px; }
.half p { min-width: 0; overflow-wrap: anywhere; }
.half small { display: block; font-size: 14px; color: var(--quiet); }
.half a { font-size: 19px; font-weight: 700; color: inherit; }
.half .btn { flex: none; height: 44px; padding: 0 14px; font-size: 15px; }
.mixed .under { display: flex; gap: 8px; margin-top: 8px; }
.mixed .under :deep(.mix-word) { flex: 1; }
@media (min-width: 380px) {
  .song-rows li.mix-row { flex-wrap: nowrap; }
  .song-rows .mix-row .name { flex: 1 1 0; min-width: 0; }
}
.picked { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 14px; padding-bottom: 14px; }
.picked p { min-width: 0; overflow-wrap: anywhere; }
.picked small { display: block; font-size: 14px; color: var(--quiet); }
.picked .btn { height: 44px; padding: 0 14px; font-size: 15px; }
.choose { margin-top: 10px; max-height: min(52vh, 420px); overflow-y: auto; overscroll-behavior: contain; }
.choose .name { display: block; width: 100%; min-height: 44px; text-align: left; font-size: 16px; font-weight: 600; }
</style>
