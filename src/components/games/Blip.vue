<script setup>
// Blip: name a song from half a second. Rules: blip.js.
// Each listen is its own WAV, cut to the exact length, so half a second is half a second on every phone.
// The night turns into day over the ten songs, and every song named on the first listen lights a window.
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import extras from '@/settings/extras.json';
import { BEST, LABELS, LENGTHS, REWARD, ROUND, choices, cut, deal, kind, loudest, points, shareText } from '@/blip';
import { useFriend } from '@/friend';
import { randomPart } from '@/rapid';
import { moment } from '@/clips';
import { choiceFor } from '@/pool';
import { without } from '@/reported';
import { titles } from '@/prefs';
import { note } from '@/playtest';
import { named } from '@/named';
import { countAnswer } from '@/misses';
import { readSaved, writeSaved } from '@/storage';
import { shareOrCopy } from '@/share';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import AnswerList from '@/components/ui/AnswerList.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import SongReport from '@/components/SongReport.vue';
import { finish as record } from '@/stats';

const RATE = 44100;
const choice = choiceFor('blip', (songs) => titles(songs) >= ROUND); // Settings
const LINES = ['Hear half a second of a song.', 'Pick its title from six.', 'Hearing more costs a point. Ten songs.'];

const phase = ref('ready'); // ready, play, over, error
const question = shallowRef(null);
const step = ref(0), picked = ref(''), answered = ref(false), playing = ref(false);
const scores = ref([]), history = shallowRef([]), heard = ref(''); // the songs asked; the one playing on the end page
const best = ref(0);
const friend = useFriend('blip', { name: 'Blip', said: (n) => `got ${n} points`, ids: () => music.map((s) => s.id), choice, arrive });
const isNew = ref(false), copied = ref(false);
const upcoming = shallowRef(null); // the next song, decoded and ready
let songs = [], draw, from, coming, urls = [], timer, quiet, shownAt = 0, turn = 0, alive = true;

async function decode(song, part) {
  const reply = await fetch(moment(song.id, part));
  if (!reply.ok) throw new Error(String(reply.status));
  const Offline = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
  const audio = await new Offline(1, 1, RATE).decodeAudioData(await reply.arrayBuffer());
  const data = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) audio.getChannelData(c).forEach((v, i) => { data[i] += v / audio.numberOfChannels; });
  return { song, data, start: loudest(data, RATE) };
}

function wav(data) {
  const view = new DataView(new ArrayBuffer(44 + data.length * 2));
  const text = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, data.length * 2, true);
  data.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
}

/** Decodes the next song early. A song that will not load is swapped for a spare. */
function prepare() {
  upcoming.value = null;
  const mine = ++turn;
  coming = (async () => {
    for (let failed = 0; failed < 3; failed++) {
      const { song, number } = draw();
      try {
        const item = { ...await decode(song, randomPart(from.rng(number, 'part'))), number };
        if (mine === turn) upcoming.value = item;
        return item;
      } catch { from.left = true; /* try a spare */ }
    }
    if (mine === turn && alive) phase.value = 'error';
    return null;
  })();
}
function newDeck() {
  const run = from = friend.next;
  songs = run.challenge ? music : choice.only(music);
  const kept = new Set(without('blip', songs, (s) => s.id, ROUND * 3));
  draw = friend.deal(run, (lap) => {
    const list = deal(songs, run.rng('deck', lap));
    return run.challenge ? list : choice.last(list);
  }, undefined, (s) => kept.has(s));
  prepare();
}

/** A clean start, for whatever the address asks for now. */
function arrive() {
  clearTimeout(timer);
  silence();
  friend.open();
  best.value = readSaved(friend.key('blipBest', friend.next), 0);
  isNew.value = false;
  phase.value = 'ready';
  newDeck();
}

function silence() {
  clearTimeout(quiet);
  sound.stop();
  playing.value = false;
  heard.value = '';
}
/** Plays exactly `length` seconds of the current song from its spot. */
function listen(length) {
  silence();
  const url = wav(cut(question.value.data, RATE, question.value.start, length));
  urls.push(url);
  if (urls.length > 2) URL.revokeObjectURL(urls.shift());
  sound.play(url, {
    onStart: () => { playing.value = true; quiet = setTimeout(silence, length * 1000 + 250); },
    onError: (e) => { if (e?.name !== 'NotAllowedError') phase.value = 'error'; },
  });
}

function ask(item) {
  const { out, rng } = friend.now;
  question.value = { ...item, options: choices(item.song, songs, item.number, { released: extras.released, out, rng }) };
  step.value = 0;
  picked.value = '';
  answered.value = false;
  shownAt = Date.now();
  listen(LENGTHS[0]);
  if (scores.value.length < ROUND - 1) prepare();
}

function start() {
  if (!upcoming.value) return;
  friend.begin();
  best.value = readSaved(friend.key('blipBest'), 0);
  sound.unlock(wav(new Float32Array(RATE / 20))); // claims the tap for the clips to come
  scores.value = [];
  history.value = [];
  isNew.value = copied.value = false;
  phase.value = 'play';
  ask(upcoming.value);
}

function more() {
  // A double tap on "Next song" must not spend a point.
  if (answered.value || step.value >= LENGTHS.length - 1 || Date.now() - shownAt < 400) return;
  listen(LENGTHS[++step.value]);
}

function choose(id) {
  if (answered.value) return;
  const q = question.value, right = id === q.song.id;
  picked.value = id;
  answered.value = true;
  scores.value = [...scores.value, points(step.value, right)];
  history.value = [...history.value, { ...q.song, got: scores.value.at(-1) }];
  note('Blip', { song: q.song.title, said: q.options.find((o) => o.id === id)?.label, right, ms: Date.now() - shownAt });
  if (right) named(q.song.id);
  countAnswer(q.song.id, right); // Songs You Miss
  listen(REWARD);
  timer = setTimeout(next, REWARD * 1000 + 300);
}

let moving = false;
async function next() {
  if (!answered.value || moving || phase.value !== 'play') return;
  clearTimeout(timer);
  if (scores.value.length === ROUND) return finish();
  moving = true;
  silence();
  const item = upcoming.value ?? await coming;
  moving = false;
  if (item && alive && phase.value === 'play') ask(item);
}

function finish() {
  silence();
  phase.value = 'over';
  note('Blip', { result: `${total.value} of ${BEST}, ${firsts.value} from half a second` });
  record('blip', { score: total.value, own: friend.own });
  isNew.value = total.value > best.value;
  if (isNew.value) writeSaved(friend.key('blipBest'), total.value);
  friend.again();
  newDeck();
}

/** Plays one of the ten again from the end page. */
function hear(id) {
  const was = heard.value;
  silence();
  if (was === id) return;
  heard.value = id;
  sound.play(moment(id), { onStart: () => { clearTimeout(quiet); quiet = setTimeout(silence, 10500); }, onError: silence });
}

async function share() {
  copied.value = await shareOrCopy(shareText(settings['heardle-name'], scores.value, settings['site-url']), friend.own ? choice.mark : '');
}

const total = computed(() => scores.value.reduce((a, b) => a + b, 0));
const firsts = computed(() => scores.value.filter((s) => kind(s) === 'first').length);
const last = computed(() => scores.value.at(-1));
const number = computed(() => Math.min(ROUND, scores.value.length + (answered.value ? 0 : 1)));

watch(phase, (p) => {
  if (p !== 'play') silence();
});

function keys(e) {
  if (phase.value !== 'play' || e.key !== 'Enter' || e.repeat || document.querySelector('dialog[open]')) return;
  if (answered.value) { e.preventDefault(); next(); }
  else if (document.activeElement === document.body) listen(LENGTHS[step.value]);
}
onMounted(() => { document.addEventListener('keydown', keys); arrive(); });
onUnmounted(() => {
  alive = false;
  clearTimeout(timer);
  silence();
  urls.forEach((url) => URL.revokeObjectURL(url));
  document.removeEventListener('keydown', keys);
});
function retry() { phase.value = 'ready'; newDeck(); }
</script>

<template>
  <main class="game blip" :class="{ 'play play-area has-button': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">Blip</h1>
      <ClockLine :score="`${total} ${total === 1 ? 'point' : 'points'}`" :seconds="`${number}/${ROUND}`" :hurry="false" :best="friend.aim(best)" :share="scores.length / ROUND"/>
      <div class="view">
        <p v-if="answered" class="count" role="status"><b>+{{ last }}</b>{{ last ? (last === 4 ? 'First listen' : 'Right') : 'Not this time' }}</p>
        <button v-else class="play" :class="{ on: playing }" :aria-label="playing ? 'Stop' : `Play ${LABELS[step]}`" @click="playing ? silence() : listen(LENGTHS[step])"><Icon :name="playing ? 'stop' : 'play'"/></button>
      </div>
      <AnswerList :key="question.song.id" :options="question.options" :right="question.song.id" :picked="picked" :locked="answered" @pick="choose"/>
      <button v-if="answered" class="btn go" @click="next">{{ scores.length === ROUND ? 'See your score' : 'Next song' }}</button>
      <button v-else class="btn" :disabled="step === LENGTHS.length - 1" @click="more">{{ step === LENGTHS.length - 1 ? 'That is the most you can hear' : `Hear ${LABELS[step + 1]} (−1 point)` }}</button>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard :title="friend.title(total, 'Ten songs')" :number="total" :word="`of ${BEST} points`" :best="best ? `Best ${best}` : ''" :is-new="isNew" @again="start">
        <p>{{ firsts }} from half a second</p>
        <p v-if="friend.theirs">{{ friend.theirs }}</p>
        <p v-if="friend.blocked">{{ friend.blocked }}</p>
        <template #actions><button v-if="!friend.blocked" class="btn" @click="friend.send(total)">{{ friend.sent ? 'Copied' : 'Challenge a friend' }}</button><button class="btn" @click="share">{{ copied ? 'Copied' : 'Share score' }}</button></template>
        <template #after>
          <FeedbackBox game="Blip"/>
          <section class="part">
            <h3>Your ten songs</h3>
            <ol class="song-rows">
              <li v-for="song in history" :key="song.id">
                <img :src="song.art?.replace(/\/\d+x\d+-/, '/250x250-')" alt="" width="40" height="40">
                <a class="name" :href="song.url" target="_blank" rel="noopener noreferrer">{{ song.title }}</a>
                <small>+{{ song.got }}<span class="sr"> points</span></small>
                <button class="hear" :aria-label="`${heard === song.id ? 'Stop' : 'Play'} ${song.title}`" @click="hear(song.id)"><Icon :name="heard === song.id ? 'stop' : 'play'"/></button>
                <SongReport game="Blip" :song="song.title" from="blip" :clip="song.id" :about="song.id" :reasons="['Too quiet', 'Cut off or broken', 'Wrong song', 'Not a fair part']"/>
              </li>
            </ol>
          </section>
        </template>
      </EndCard>
    </template>

    <template v-else>
      <div v-if="phase === 'error'" class="intro">
        <h1>Blip</h1>
        <p>The clips aren't loading. Check your connection and try again.</p>
        <button class="btn go" @click="retry">Try again</button>
      </div>
      <StartCard v-else name="Blip" :lines="friend.lines(LINES)" :best="best ? `Best ${best}` : ''" keys :waiting="!upcoming" :songs="friend.next?.challenge ? '' : choice.note" @start="start"/>
    </template>
  </main>
</template>

<style scoped>
/* Phone on its side: the long end page starts at the top, so the score is seen first */
@media (max-height:500px) and (min-width:560px){
  main.game.blip:not(.play):has(.song-rows){align-content:start;align-items:start;padding-top:8px}
}
</style>
