<script setup>
// Same Song: hear one snippet, then find another snippet of the same song among four. Rules: samesong.js.
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import extras from '@/settings/extras.json';
import music from '@/songs';
import settings from '@/settings/settings.json';
import { deck, makeQuestion, ROUND, shareText, swapped } from '@/samesong';
import { useFriend } from '@/friend';
import { shuffled } from '@/rapid';
import { choiceFor } from '@/pool';
import { without } from '@/reported';
import { titles } from '@/prefs';
import { moment } from '@/clips';
import { note } from '@/playtest';
import { shareOrCopy } from '@/share';
import { readSaved, writeSaved } from '@/storage';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import SongReport from '@/components/SongReport.vue';
import { finish } from '@/stats';
import { countAnswer } from '@/misses';

const NAME = 'Same Song';
const choice = choiceFor('match', (songs) => titles(songs) >= ROUND); // Settings
const phase = ref('ready'); // ready, play, over
const question = shallowRef(null);
const chosen = ref(-1), locked = ref(false);
const now = ref(null); // what plays: 'first', 0 to 3, or a song id on the end page
const broken = ref(false), heard = ref(false);
const results = ref([]); // { song, part, right }
const best = ref(0), isNew = ref(false), copied = ref(false);
const friend = useFriend('match', { name: NAME, said: (n) => `got ${n} right`, ids: () => music.map((s) => s.id), choice, arrive });
const next = ref();
let songs = [], draw, timer, shownAt = 0;

const art = (song) => song.art?.replace(/\/\d+x\d+-/, '/250x250-');
function hush() { clearTimeout(timer); sound.stop(); now.value = null; }
/** Plays the first seconds of one part of a song. Call straight from a tap, so iPhones allow it. */
function listen(key, song, part, then) {
  hush();
  broken.value = false;
  now.value = key;
  sound.play(moment(song.id, part), {
    onStart: () => { clearTimeout(timer); timer = setTimeout(() => { hush(); then?.(); }, (question.value?.seconds ?? 4) * 1000); },
    onError: (e) => { hush(); broken.value = e?.name !== 'NotAllowedError'; },
  });
}
const first = () => now.value === 'first' ? hush() : listen('first', question.value.answer, question.value.part, () => (heard.value = true));

function make() {
  const { song, number } = draw(), { out, rng } = friend.now;
  const q = swapped(makeQuestion(song, songs, number, extras.released, rng(number, 'question')), out, shuffled(songs, rng(number, 'spare')));
  for (const [id, part] of [[q.answer.id, q.part], ...q.options.map((o) => [o.song.id, o.part])]) fetch(moment(id, part)).catch(() => {}); // early, so each starts with the tap
  return q;
}
let coming;
function ask() {
  question.value = coming ?? make();
  coming = results.value.length < ROUND - 1 ? make() : null;
  chosen.value = -1;
  locked.value = heard.value = false;
  shownAt = Date.now();
  first();
}
function start() {
  const run = friend.begin();
  best.value = readSaved(friend.key('matchBest'), 0);
  songs = run.challenge ? music : choice.only(music);
  const kept = new Set(without('match', songs, (s) => s.id, ROUND * 3));
  draw = friend.deal(run, (lap) => deck(songs, run.rng('deck', lap), run.challenge ? undefined : choice.first, Infinity).reverse(),
    undefined, (s) => kept.has(s));
  results.value = [];
  coming = null;
  isNew.value = copied.value = false;
  phase.value = 'play';
  ask();
}
function pick(i) {
  const o = question.value.options[i];
  if (!locked.value) chosen.value = i;
  if (now.value === i) hush(); else listen(i, o.song, o.part);
}
function lock() {
  if (locked.value || chosen.value < 0) return;
  const q = question.value, said = q.options[chosen.value].song, right = said.id === q.answer.id;
  locked.value = true;
  shownAt = Date.now() - shownAt;
  results.value = [...results.value, { song: q.answer, part: q.part, right }];
  note(NAME, { song: q.answer.title, said: said.title, right, ms: shownAt });
  countAnswer(q.answer.id, right); // Songs You Miss
  shownAt = Date.now();
  both();
  nextTick(() => next.value?.focus({ preventScroll: true }));
}
/** The two snippets that belong together, one after the other. */
function both() {
  const q = question.value, i = q.options.findIndex((o) => o.song.id === q.answer.id);
  listen('first', q.answer, q.part, () => listen(i, q.answer, q.options[i].part));
}
function onward() {
  // A double tap on "Lock it in" must not skip the answer.
  if (!locked.value || Date.now() - shownAt < 400) return;
  if (results.value.length < ROUND) return ask();
  hush();
  phase.value = 'over';
  note(NAME, { result: `${score.value} of ${ROUND}` });
  finish('match', { score: score.value, own: friend.own });
  isNew.value = score.value > best.value;
  if (isNew.value) writeSaved(friend.key('matchBest'), score.value);
  friend.again();
}
/** The start card, for whatever the address asks for now. */
function arrive() {
  hush();
  friend.open();
  best.value = readSaved(friend.key('matchBest', friend.next), 0);
  results.value = [];
  isNew.value = false;
  phase.value = 'ready';
}
const replay = (r) => now.value === r.song.id ? hush() : listen(r.song.id, r.song, r.part);
async function share() { copied.value = await shareOrCopy(shareText(settings['heardle-name'], results.value.map((r) => r.right), settings['site-url']), friend.own ? choice.mark : ''); }

const score = computed(() => results.value.filter((r) => r.right).length);
const number = computed(() => Math.min(ROUND, results.value.length + (locked.value ? 0 : 1)));
const right = computed(() => locked.value && results.value.at(-1)?.right);
const kind = (i) => !locked.value ? (chosen.value === i ? 'chosen' : '') : question.value.options[i].song.id === question.value.answer.id ? 'right' : i === chosen.value ? 'wrong' : 'dim';

function keys(e) {
  if (phase.value !== 'play' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (['1', '2', '3', '4'].includes(e.key)) return pick(e.key - 1);
  const free = document.activeElement === document.body || document.activeElement.closest('.choices');
  if (e.key === 'Enter' && free && (locked.value || chosen.value >= 0)) { e.preventDefault(); locked.value ? onward() : lock(); }
  if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); first(); }
}
onMounted(() => { document.addEventListener('keydown', keys); arrive(); });
onUnmounted(() => { document.removeEventListener('keydown', keys); hush(); });
</script>

<template>
  <main class="game same" :class="{ 'play play-area has-button': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">{{ NAME }}</h1>
      <ClockLine :score="`${score} right`" :seconds="`${number}/${ROUND}`" :hurry="false" :best="friend.aim(best)" :share="results.length / ROUND"/>
      <div class="view" key="play">
        <button class="play" :class="{ on: now === 'first', beckon: !heard && now === null }" :aria-label="now === 'first' ? 'Stop' : 'Play the snippet'" @click="first"><Icon :name="now === 'first' ? 'stop' : 'play'"/></button>
      </div>
      <h2 class="about" aria-live="polite">
        <template v-if="broken">That clip isn’t loading. Try it again.</template>
        <template v-else-if="locked">{{ right ? 'Right. It’s' : 'Not this time. It was' }} <b>{{ question.answer.title }}</b></template>
        <template v-else>Which one is from the same song?</template>
      </h2>
      <div class="choices">
        <button v-for="(o, i) in question.options" :key="i" class="pick" :class="kind(i)" :aria-pressed="chosen === i" @click="pick(i)">
          <kbd aria-hidden="true">{{ i + 1 }}</kbd>
          <span class="text">{{ locked ? o.song.title : `Snippet ${i + 1}` }}</span>
          <span v-if="kind(i) === 'right' || kind(i) === 'wrong'" class="sr">{{ kind(i) === 'right' ? 'Right answer' : 'Your answer, wrong' }}</span>
          <Icon class="state" :name="now === i ? 'stop' : 'play'"/>
        </button>
      </div>
      <div class="pair">
        <button class="btn" @click="locked ? both() : first()">{{ locked ? 'Hear both' : 'Hear it again' }}</button>
        <button v-if="locked" ref="next" class="btn go" @click="onward">{{ results.length === ROUND ? 'See your score' : 'Next song' }}</button>
        <button v-else class="btn go" :disabled="chosen < 0" @click="lock">Lock it in</button>
      </div>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard :title="friend.title(score, 'Eight songs')" :number="score" :word="`of ${ROUND}`" :best="best ? `Best ${best}` : ''" :is-new="isNew" @again="start">
        <p v-if="friend.theirs">{{ friend.theirs }}</p>
        <p v-if="friend.blocked">{{ friend.blocked }}</p>
        <ol class="song-rows" aria-label="Your eight songs">
          <li v-for="r in results" :key="r.song.id">
            <img :src="art(r.song)" alt="" width="40" height="40">
            <span class="name">{{ r.song.title }}</span>
            <Icon :class="r.right ? 'tick' : 'cross'" :name="r.right ? 'tick' : 'cross'"/><span class="sr">{{ r.right ? 'right' : 'missed' }}</span>
            <button class="hear" :aria-label="`${now === r.song.id ? 'Stop' : 'Play'} ${r.song.title}`" @click="replay(r)"><Icon :name="now === r.song.id ? 'stop' : 'play'"/></button>
            <SongReport :game="NAME" :song="r.song.title" from="match" :clip="r.song.id" :about="`${r.song.id} ${r.part ?? ''}`" :reasons="['Too quiet', 'Cut off or broken', 'Wrong song', 'Not a fair part']"/>
          </li>
        </ol>
        <template #actions><button v-if="!friend.blocked" class="btn" @click="friend.send(score)">{{ friend.sent ? 'Copied' : 'Challenge a friend' }}</button><button class="btn" @click="share">{{ copied ? 'Copied' : 'Share score' }}</button></template>
        <template #after><FeedbackBox :game="NAME"/></template>
      </EndCard>
    </template>

    <template v-else>
      <StartCard :name="NAME" :lines="friend.lines(['Hear one snippet of a song.', 'Find another snippet of the same song.', 'They get shorter. Eight songs.'])" :best="best ? `Best ${best}` : ''" :keys="4" :songs="friend.next?.challenge ? '' : choice.note" @start="start"/>
    </template>
  </main>
</template>

<style scoped>
.state{flex:none;width:18px;height:18px;opacity:.85}
/* Phone on its side: the four snippets two by two */
@media (max-height:500px) and (min-width:560px){
  main.game.play.same>.choices{grid-row:1/3;grid-template-rows:repeat(2,64px)}
  main.game.play.same>.pair{grid-column:2}
}
</style>
