<script setup>
// The one-minute games (Rapid, Original or Remix?). What is asked: modes.js. The clock: round.js.
// Every run is seeded, so it can be sent to a friend as a link (challenge.js).
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import { advance, answer, newRound, ROUND } from '@/round';
import schedule from '@/settings/schedule.json';
import { randomPart } from '@/rapid';
import { dealer, fingerprint, newSeed, readCode, writeCode } from '@/challenge';
import { seeded } from '@/today';
import { dayId, SelectedMusic } from '@/game';
import { songIdForDay } from '@/daily';
import { note } from '@/playtest';
import { named } from '@/named';
import { countAnswer } from '@/misses';
import { readSaved, writeSaved } from '@/storage';
import { shareOrCopy } from '@/share';
import { choiceFor } from '@/pool';
import * as sound from '@/sound';
import { calm, prefs, setPrefs } from '@/prefs';
import { paceOf, passed, placeOn, standing } from '@/race';
import ClockLine from '@/components/ui/ClockLine.vue';
import AnswerList from '@/components/ui/AnswerList.vue';
import TitleBox from '@/components/ui/TitleBox.vue';
import NextIn from '@/components/ui/NextIn.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import { finish as record } from '@/stats';

const props = defineProps({ mode: Object });
const { mode } = props;
const choice = choiceFor(mode.key, mode.enough); // Settings; a friend's challenge ignores it

const phase = ref('ready'); // ready, play, over, error
const hard = ref(!!mode.hard && readSaved(`${mode.key}Hard`, false));
const keyFor = (on, friend) => {
  const base = `${mode.key}${on ? 'Hard' : ''}Best`;
  return friend ? base : choice.key(base);
};
const best = ref(0);
const pace = shallowRef(null); // when the best run's answers came, to race it; never in a challenge
const racing = ref(prefs().race), still = calm();
let times = []; // the same for this run
const paceKey = (on, friend) => keyFor(on, friend).replace('Best', 'Pace');
function readBest(on, friend) {
  best.value = readSaved(keyFor(on, friend), 0);
  pace.value = friend ? null : paceOf(readSaved(paceKey(on, friend), null), best.value);
}
const toggleRace = () => (racing.value = setPrefs({ race: !racing.value }).race);
const round = reactive(newRound(0));
const question = shallowRef(null);
const picked = ref(''), typed = ref(''), isNew = ref(false), copied = ref(false), sent = ref(false);
const missed = ref([]);
const pool = shallowRef(null);
const run = shallowRef(null), upcoming = shallowRef(null); // the run being shown, and the one Start begins
let nextUp = null, timer, failures = 0, shownAt = 0, code = null;

function setHard(on) {
  hard.value = on;
  writeSaved(`${mode.key}Hard`, on);
  readBest(on, (phase.value === 'over' ? run.value : upcoming.value)?.challenge);
}

/**
 * Everything random in a run comes from its seed. Today's daily song is always left out (and, in a
 * challenge, the days its sender left out), whether or not the puzzle is done: see challenge.js.
 */
function newRun(challenge) {
  const seed = challenge?.seed ?? newSeed(), songs = challenge ? pool.value : choice.only(pool.value);
  const days = [...new Set([dayId, ...(challenge?.days ?? [])])].slice(0, 3);
  const out = new Set(days.map((day) => day === dayId ? SelectedMusic.id : songIdForDay(schedule, day)));
  const rng = (...label) => seeded([seed, ...label].join('|'));
  const draw = dealer((lap) => mode.deck(songs, rng('deck', lap), challenge ? undefined : choice.last), (song) => mode.fits(song, out, songs));
  return {
    seed, days, challenge,
    next() {
      const { song, number } = draw();
      const q = mode.ask(song, number, songs, randomPart(rng(number, 'part')), rng(number, 'choices'));
      q.options = mode.without(q.options, out, songs, rng(number, 'spare'));
      return q;
    },
  };
}
/** The question after this one, its clip fetched early. */
function queue(from) {
  nextUp = from.next();
  fetch(nextUp.url(nextUp.part)).catch(() => {});
}
function prepare(challenge) {
  upcoming.value = newRun(challenge);
  queue(upcoming.value);
}
/** Opens the start card, for the challenge in the address if there is one. */
function arrive() {
  const challenge = readCode(location.hash, mode.key);
  code = challenge?.code ?? null;
  hard.value = !!mode.hard && (challenge ? challenge.hard : readSaved(`${mode.key}Hard`, false));
  readBest(hard.value, challenge);
  phase.value = 'ready';
  prepare(challenge);
}
// Another challenge link, or Back, while this page stays open.
function moved() {
  if (location.hash.slice(1).split('?')[0] !== mode.key || !pool.value) return;
  if ((readCode(location.hash, mode.key)?.code ?? null) === code) return;
  clearInterval(timer);
  sound.stop();
  arrive();
}
function ask() {
  question.value = nextUp;
  picked.value = typed.value = '';
  shownAt = Date.now();
  const q = question.value;
  sound.play(q.url, {
    part: q.part, next: q.next,
    onStart: () => (failures = 0),
    onError: (e) => {
      if (e?.name === 'NotAllowedError' || ++failures >= 3) return finish('error');
      ask();
    },
  });
  queue(run.value);
}

function start() {
  if (!upcoming.value) return;
  run.value = upcoming.value;
  if (!run.value.challenge) { // "Play again" after a challenge is an ordinary run
    if (location.hash.includes('?')) history.replaceState(null, '', `#${mode.key}`);
    code = null;
    hard.value = !!mode.hard && readSaved(`${mode.key}Hard`, false);
  }
  run.value.hard = hard.value;
  readBest(hard.value, run.value.challenge);
  times = [];
  Object.assign(round, newRound(Date.now()));
  missed.value = [];
  isNew.value = copied.value = sent.value = false;
  failures = 0;
  phase.value = 'play';
  ask(); // inside the tap, so iPhones allow the sound
  clearInterval(timer);
  timer = setInterval(tick, 50);
}
function tick() {
  const event = advance(round, Date.now());
  if (event === 'over') finish('over');
  else if (event === 'next') ask();
}

function choose(id, said) {
  const q = question.value;
  const right = id === q.right;
  if (!answer(round, right, Date.now())) return tick();
  picked.value = id;
  typed.value = said ?? '';
  const name = (wanted) => q.options.find((o) => o.id === wanted)?.label ?? 'nothing';
  note(mode.name, { song: q.title ? `${q.song.title} = ${name(q.right)}` : q.song.title, said: said ?? name(id), right, ms: Date.now() - shownAt });
  if (right) named(q.song.id);
  if (mode.key === 'rapid') countAnswer(q.song.id, right); // Songs You Miss
  if (right) times.push(Math.round((ROUND - round.left) * 100) / 100);
  if (!right) { sound.stop(); missed.value.push(q.song); }
}

function finish(result) {
  clearInterval(timer);
  sound.stop();
  phase.value = result;
  if (result !== 'over') return;
  record(hard.value ? `${mode.key}Hard` : mode.key, { score: round.score, own: !run.value.challenge && choice.own });
  prepare(null);
  note(mode.name, { result: `${round.score} of ${round.answered}${hard.value ? ' (hard)' : ''}` });
  isNew.value = round.score > best.value;
  if (!isNew.value) return;
  writeSaved(keyFor(hard.value, run.value.challenge), round.score);
  writeSaved(paceKey(hard.value, run.value.challenge), times);
}

const toBeat = computed(() => run.value?.challenge?.score);
const title = computed(() => toBeat.value === undefined ? 'Time’s up'
  : round.score > toBeat.value ? 'You won the challenge' : round.score === toBeat.value ? 'A tie' : round.score >= toBeat.value - 2 ? 'So close' : 'Not this time');
/** The rules, with the score to beat first when a friend sent this run. */
const lines = computed(() => {
  const rules = hard.value ? mode.hardLines : mode.lines, challenge = upcoming.value?.challenge;
  if (!challenge) return rules;
  return [`A friend got ${challenge.score} right. Can you beat it?`,
    ...(challenge.print === print() ? [] : ['This challenge is from an older version, so the songs may differ.']), ...rules];
});
const print = () => fingerprint(pool.value.map((song) => song.id));

async function challenge() {
  const { seed, days, hard: wasHard } = run.value;
  const site = import.meta.env.MODE === 'production' ? settings['site-url'] : `${location.origin}/`;
  const link = `${site}#${mode.key}?c=${writeCode({ seed, days, hard: wasHard, score: round.score, print: print() })}`;
  sent.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ${mode.title} ⚡ I got ${round.score} right in ${ROUND} seconds. Same songs, your turn:\n${link}`);
}

async function share() {
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ${mode.name} ⚡ ${round.score} right in ${ROUND} seconds\n${settings['site-url']}`, run.value.challenge ? '' : choice.mark);
}

const locked = computed(() => round.phase !== 'asking');
const marks = computed(() => locked.value
  ? [...(round.phase === 'wrong' && typed.value ? [{ label: typed.value, kind: 'wrong' }] : []), { label: question.value.song.title, kind: 'right' }]
  : undefined);
const race = computed(() => {
  if (!racing.value || !pace.value) return undefined;
  const at = ROUND - round.left;
  return { place: placeOn(pace.value, at, still), said: standing(round.score, passed(pace.value, at)) };
});

async function load() {
  try {
    pool.value = await mode.load();
    arrive();
  } catch { phase.value = 'error'; }
}
function retry() { phase.value = 'ready'; if (pool.value) arrive(); else load(); }
onMounted(() => { addEventListener('popstate', moved); load(); });
onUnmounted(() => { removeEventListener('popstate', moved); clearInterval(timer); sound.stop(); });
</script>

<template>
  <main class="game" :class="{ 'play play-area': phase === 'play', hard }">
    <template v-if="phase === 'play'">
      <h1 class="sr">{{ mode.title }}</h1>
      <div class="topline">
        <ClockLine :score="`${round.score} right`" :seconds="Math.ceil(round.left)" :best="toBeat !== undefined ? `To beat ${toBeat}` : best ? `Best ${best}` : ''" :share="round.left / ROUND" :race="race"/>
        <NextIn v-if="!hard && round.phase === 'wrong'" :seconds="round.wait"/>
      </div>
      <h2 v-if="question.title" class="about">{{ question.title }}</h2>
      <div v-if="hard" class="typing">
        <TitleBox race :songs="music" :marks="marks" @pick="choose($event.id, $event.title)">
          <button class="btn pass" @click="choose(null)">Skip</button>
        </TitleBox>
        <NextIn v-if="round.phase === 'wrong'" :seconds="round.wait"/>
      </div>
      <AnswerList v-else :options="question.options" :right="question.right" :picked="picked" :locked="locked" @pick="choose"/>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard :title="title" :number="round.score" word="right" :best="best ? `Best ${best}` : ''" :is-new="isNew" @again="start">
        <p v-if="toBeat !== undefined">Your friend got {{ toBeat }} right.</p>
        <div v-if="missed.length" class="missed">
          <h3>{{ missed.length === 1 ? 'The one you missed' : 'Ones you missed' }}</h3>
          <a v-for="(song, i) in missed" :key="i" :href="song.url" target="_blank" rel="noopener noreferrer">{{ song.title }}</a>
        </div>
        <button v-if="mode.hard" class="switch" role="switch" :aria-checked="hard" @click="setHard(!hard); isNew = false">
          <span><b>Hard mode</b><span>Type the title yourself</span></span><i/>
        </button>
        <p v-if="choice.own && !run.challenge">No challenge link: a friend wouldn’t get your choice of songs.</p>
        <template #actions><button v-if="!choice.own || run.challenge" class="btn" @click="challenge">{{ sent ? 'Copied' : 'Challenge a friend' }}</button><button class="btn" @click="share">{{ copied ? 'Copied' : 'Share score' }}</button></template>
        <template #after><FeedbackBox :game="mode.name"/></template>
      </EndCard>
    </template>

    <template v-else>
      <div v-if="phase === 'error'" class="intro">
        <h1>{{ mode.title }}</h1>
        <p>The clips aren't loading. Check your connection and try again.</p>
        <button class="btn go" @click="retry">Try again</button>
      </div>
      <StartCard v-else :name="mode.title" :lines="lines" :best="best ? `Best ${best}` : ''" :keys="!hard" :waiting="!upcoming" :songs="upcoming?.challenge ? '' : choice.note" @start="start">
        <button v-if="mode.hard && !upcoming?.challenge" class="switch" role="switch" :aria-checked="hard" @click="setHard(!hard)">
          <span><b>Hard mode</b><span>Type the title yourself</span></span><i/>
        </button>
        <button v-if="pace" class="switch" role="switch" :aria-checked="racing" @click="toggleRace">
          <span><b>Race your best run</b></span><i/>
        </button>
      </StartCard>
    </template>
  </main>
</template>

<style scoped>
/* After a miss the wait takes the clock's place, so nothing below it moves */
.topline{position:relative;flex:none;align-self:stretch}
.topline>.count{position:absolute;inset:0;justify-content:center;background:var(--page)}
</style>
