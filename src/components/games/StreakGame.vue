<script setup>
// Whose song?: every question has its own countdown, and one miss ends the run.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import settings from '@/settings/settings.json';
import { note } from '@/playtest';
import { readSaved, writeSaved } from '@/storage';
import { shareOrCopy } from '@/share';
import { choiceFor } from '@/pool';
import { useFriend } from '@/friend';
import { randomPart } from '@/rapid';
import * as sound from '@/sound';
import ClockLine from '@/components/ui/ClockLine.vue';
import AnswerList from '@/components/ui/AnswerList.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import { finish as record } from '@/stats';

const props = defineProps({ mode: Object });
const { mode } = props;
const choice = choiceFor(mode.key); // Settings
const bestKey = mode.key + 'Best';

const phase = ref('ready'); // ready, play, over, error
const pool = shallowRef(null);
const question = shallowRef(null);
const picked = ref(null); // the option chosen, '' when time ran out, null while asking
const score = ref(0), total = ref(1), left = ref(1), best = ref(0), isNew = ref(false), copied = ref(false), last = shallowRef(null);
const friend = useFriend(mode.key, { name: mode.title, said: (n) => `got ${n} in a row`, ids: () => pool.value.map((s) => `${s.by} ${s.id}`), choice, arrive });
let draw, timer, later, until = 0, shownAt = 0, failures = 0;

function ask() {
  const run = friend.now, { song, number } = draw();
  const q = mode.ask(song, score.value, pool.value, randomPart(run.rng(number, 'part')));
  question.value = q;
  picked.value = null;
  total.value = left.value = mode.secondsFor(score.value) * 1000;
  until = 0;
  // The countdown starts when the clip is heard, or after a moment if it never says so.
  const begin = () => { if (question.value === q && !until && picked.value === null) { shownAt = Date.now(); until = shownAt + total.value; } };
  clearTimeout(later);
  later = setTimeout(begin, 2500);
  sound.play(q.url, {
    part: q.part, next: q.next,
    onStart: () => { failures = 0; begin(); },
    onError: (e) => {
      if (e?.name === 'NotAllowedError' || ++failures >= 3) return finish('error');
      run.left = true;
      ask();
    },
  });
}
function start() {
  if (!pool.value) return;
  const run = friend.begin();
  best.value = readSaved(friend.key(bestKey), 0);
  // The choice of songs is about this artist's songs only.
  const songs = run.challenge ? pool.value : pool.value.filter((s) => s.by === 'friend' || choice.only([s]).length);
  draw = friend.deal(run, (lap) => mode.deck(songs, run.challenge ? undefined : choice.first, run.rng('deck', lap)), (s) => [s.same]);
  score.value = failures = 0;
  isNew.value = copied.value = false;
  phase.value = 'play';
  ask();
  clearInterval(timer);
  timer = setInterval(tick, 50);
}
function tick() {
  if (picked.value !== null || !until) return;
  left.value = Math.max(0, until - Date.now());
  if (!left.value) choose('');
}
function choose(id) {
  if (picked.value !== null) return;
  if (id && until && Date.now() > until) id = '';
  const q = question.value, right = id === q.right;
  const name = (wanted) => q.options.find((o) => o.id === wanted)?.label ?? 'nothing';
  picked.value = id;
  clearTimeout(later);
  note(mode.name, { song: `${q.song.title} = ${name(q.right)}`, said: name(id), right, ms: Date.now() - (shownAt || Date.now()) });
  if (right) score.value++;
  else { last.value = q; sound.stop(); }
  later = setTimeout(() => (right ? ask() : finish('over')), right ? 900 : 2000);
}
function finish(result) {
  clearInterval(timer);
  clearTimeout(later);
  sound.stop();
  phase.value = result;
  if (result !== 'over') return;
  record(mode.key, { score: score.value, own: friend.own });
  note(mode.name, { result: `${score.value} in a row` });
  isNew.value = score.value > best.value;
  if (isNew.value) writeSaved(friend.key(bestKey), score.value);
  friend.again();
}
/** The start card, for whatever the address asks for now. */
function arrive() {
  clearInterval(timer);
  clearTimeout(later);
  sound.stop();
  friend.open();
  best.value = readSaved(friend.key(bestKey, friend.next), 0);
  isNew.value = false;
  phase.value = 'ready';
  if (!pool.value) load();
}
async function share() {
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ${mode.name} ⚡ ${score.value} in a row\n${settings['site-url']}`, friend.own ? choice.mark : '');
}

const locked = computed(() => picked.value !== null);

async function load() {
  try { pool.value = await mode.load(); } catch { phase.value = 'error'; }
}
function retry() { phase.value = 'ready'; if (!pool.value) load(); }
onMounted(arrive);
onUnmounted(() => { clearInterval(timer); clearTimeout(later); sound.stop(); });
</script>

<template>
  <main class="game" :class="{ 'play play-area': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">{{ mode.title }}</h1>
      <ClockLine :score="`${score} in a row`" :seconds="Math.ceil(left / 1000)" :best="friend.aim(best)" :share="left / total" :hurry="left < 3000"/>
      <div class="view">
        <p v-if="locked" class="said" role="status">{{ picked === '' ? 'Time’s up. ' : '' }}{{ question.reveal }}</p>
      </div>
      <h2 class="about">Whose song is this?</h2>
      <AnswerList :options="question.options" :right="question.right" :picked="picked ?? ''" :locked="locked" @pick="choose"/>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard :title="friend.title(score, 'Not this time')" :number="score" word="in a row" :best="best ? `Best ${best}` : ''" :is-new="isNew" @again="start">
        <p v-if="last">{{ last.reveal }} ({{ last.options.find((o) => o.id === last.right).label }}).</p>
        <p v-if="friend.theirs">{{ friend.theirs }}</p>
        <p v-if="friend.blocked">{{ friend.blocked }}</p>
        <template #actions><button v-if="!friend.blocked" class="btn" @click="friend.send(score)">{{ friend.sent ? 'Copied' : 'Challenge a friend' }}</button><button class="btn" @click="share">{{ copied ? 'Copied' : 'Share score' }}</button></template>
        <template #after><FeedbackBox :game="mode.name"/></template>
      </EndCard>
    </template>

    <template v-else>
      <div v-if="phase === 'error'" class="intro">
        <h1>{{ mode.title }}</h1>
        <p>The clips aren't loading. Check your connection and try again.</p>
        <button class="btn go" @click="retry">Try again</button>
      </div>
      <StartCard v-else :name="mode.title" :lines="pool ? friend.lines(mode.lines) : mode.lines" :best="best ? `Best ${best}` : ''" keys :waiting="!pool" :songs="friend.next?.challenge ? '' : choice.note" @start="start"/>
    </template>
  </main>
</template>
