<script setup>
// Songs You Miss: four seconds, four titles, only the songs this player has got wrong. Rules: misses.js.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import extras from '@/settings/extras.json';
import { countAnswer, choices, deal, missed, saved, NEEDED, SECONDS } from '@/misses';
import { playable } from '@/pool';
import { moment } from '@/clips';
import { randomPart } from '@/rapid';
import { note } from '@/playtest';
import { named } from '@/named';
import { go } from '@/nav';
import { finish as record } from '@/stats';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import AnswerList from '@/components/ui/AnswerList.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';

const NAME = 'Songs You Miss';
const songs = playable();
const phase = ref('ready'); // ready, play, over
const listed = ref(0); // missed songs on the list
const question = shallowRef(null), picked = ref(''), playing = ref(false), broken = ref(false);
const results = ref([]); // { song, right, learned }
let round = [], timer, answeredAt = 0;

const count = () => { listed.value = missed(saved(), songs).length; };
function hush() { clearTimeout(timer); sound.stop(); playing.value = false; }
/** Call straight from a tap, so iPhones allow the sound. */
function listen() {
  hush();
  broken.value = false;
  playing.value = true;
  sound.play(moment(question.value.song.id, question.value.part), {
    onStart: () => { clearTimeout(timer); timer = setTimeout(hush, SECONDS * 1000); },
    onError: (e) => { hush(); broken.value = e?.name !== 'NotAllowedError'; },
  });
}
function ask() {
  const song = round[results.value.length];
  question.value = { song, part: randomPart(), options: choices(song, songs, extras.released) };
  picked.value = '';
  listen();
}
function start() {
  round = deal(saved(), songs);
  if (!round.length) { phase.value = 'ready'; return count(); }
  results.value = [];
  phase.value = 'play';
  ask();
}
function choose(id) {
  if (picked.value) return;
  const { song, options } = question.value, right = id === song.id;
  hush();
  picked.value = id;
  answeredAt = Date.now();
  if (right) named(song.id);
  results.value = [...results.value, { song, right, learned: countAnswer(song.id, right) }];
  note(NAME, { song: song.title, said: options.find((o) => o.id === id)?.label, right });
}
function onward() {
  // A double tap on an answer must not skip it.
  if (!picked.value || Date.now() - answeredAt < 400) return;
  if (results.value.length < round.length) return ask();
  hush();
  phase.value = 'over';
  count();
  note(NAME, { result: `${score.value} of ${round.length}` });
  // Rounds differ in length, so they are counted and not ranked.
  record('misses', { score: score.value, own: true });
}

const score = computed(() => results.value.filter((r) => r.right).length);
const learned = computed(() => results.value.filter((r) => r.learned).length);
const number = computed(() => Math.min(round.length, results.value.length + (picked.value ? 0 : 1)));
const last = computed(() => results.value.at(-1));
const art = (song) => song.art?.replace(/\/\d+x\d+-/, '/250x250-');
const lines = ['Only the songs you have got wrong.', `Hear ${SECONDS} seconds. Pick the title.`, 'Right twice in a row, and it’s learned.'];

function keys(e) {
  if (phase.value === 'play' && e.key === 'Enter' && !e.repeat && picked.value && !document.querySelector('dialog[open]')) { e.preventDefault(); onward(); }
}
onMounted(() => { count(); document.addEventListener('keydown', keys); });
onUnmounted(() => { document.removeEventListener('keydown', keys); hush(); });
</script>

<template>
  <main class="game misses" :class="{ 'play play-area has-button': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">{{ NAME }}</h1>
      <ClockLine :score="`${score} right`" :seconds="`${number}/${round.length}`" :hurry="false" :best="learned ? `${learned} learned` : ''" :share="results.length / round.length"/>
      <div class="view">
        <button class="play" :class="{ on: playing }" :aria-label="playing ? 'Stop' : 'Play the clip'" @click="playing ? hush() : listen()"><Icon :name="playing ? 'stop' : 'play'"/></button>
      </div>
      <p class="about" role="status">
        <template v-if="broken">That clip isn’t loading. Try it again.</template>
        <template v-else-if="!picked">Which song is it?</template>
        <template v-else-if="last.learned">Learned. It leaves your list.</template>
        <template v-else-if="last.right">Right. Once more and it’s learned.</template>
        <template v-else>Not this time. It stays.</template>
      </p>
      <AnswerList :key="question.song.id" :options="question.options" :right="question.song.id" :picked="picked" :locked="!!picked" @pick="choose"/>
      <button class="btn go" :disabled="!picked" @click="onward">{{ results.length === round.length && picked ? 'See your score' : 'Next song' }}</button>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard :title="learned ? `${learned} learned` : 'Practice done'" :number="score" :word="`of ${round.length}`" :best="listed ? `${listed} still on your list` : 'Your list is clear'" @again="start">
        <ol class="song-rows" aria-label="The songs you practiced">
          <li v-for="r in results" :key="r.song.id">
            <img :src="art(r.song)" alt="" width="40" height="40">
            <span class="name">{{ r.song.title }}</span>
            <small>{{ r.learned ? 'Learned' : r.right ? 'Once more' : 'Missed' }}</small>
          </li>
        </ol>
        <template #after><FeedbackBox :game="NAME"/></template>
      </EndCard>
    </template>

    <template v-else-if="listed >= NEEDED">
      <StartCard :name="NAME" :lines="lines" :best="`${listed} songs to learn`" :keys="4" @start="start"/>
    </template>

    <template v-else>
      <div class="intro">
        <h1>{{ NAME }}</h1>
        <p>Songs you get wrong are saved here, on this device. Play Rapid, Blip, Same Song or today’s song first.</p>
        <p class="best">{{ listed }} of {{ NEEDED }} songs so far</p>
      </div>
      <div class="actions">
        <button class="btn go" @click="go('rapid')">Play Rapid</button>
        <button class="btn" @click="go('games')">All games</button>
      </div>
    </template>
  </main>
</template>

<style scoped>
.about { padding: 8px 12px; font-weight: 600; text-align: center; }
</style>
