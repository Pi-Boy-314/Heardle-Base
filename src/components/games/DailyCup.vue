<script setup>
// Daily Cup: a question from each of up to five games, once a day, the same for everyone. Rules: cup.js.
// No time limit; a quicker answer earns a little more. A round begun stays begun if the page is left.
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import extras from '@/settings/extras.json';
import music, { everyVersion } from '@/songs';
import settings from '@/settings/settings.json';
import audio from '@/settings/game-audio.json';
import { BLUR, NAMES, bestFor, begin, close, cupFor, makeCup, mark, read, shareText, total } from '@/cup';
import { cut, LENGTHS, loudest } from '@/blip';
import { covers } from '@/cover';
import { toggle } from '@/mashup';
import { quizModes } from '@/modes';
import { cupRounds, friend } from '@/catalogue';
import { RATE, samples, wavFile } from '@/wav';
import { dayId, puzzleNumber, SelectedMusic } from '@/game';
import { seeded, todays } from '@/today';
import { nextPart } from '@/rapid';
import { moment, special } from '@/clips';
import { note } from '@/playtest';
import { named } from '@/named';
import { readSaved, writeSaved } from '@/storage';
import { shareOrCopy } from '@/share';
import { finish, loadRecord } from '@/stats';
import { stats } from '@/record';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import AnswerList from '@/components/ui/AnswerList.vue';
import StartCard from '@/components/ui/StartCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import NextUp from '@/components/NextUp.vue';

const NAME = 'Daily Cup';
const rounds = makeCup(dayId, {
  music, released: extras.released, together: extras.together, mashups: audio.mashups,
  friend, kinds: cupRounds, everyVersion,
  secret: [SelectedMusic.id],
  avoid: todays(covers(music, extras.released), 'cover', (c) => c.songs.map((s) => s.id)).id, // Blurry Cover's, today
}, quizModes.versions, (label) => seeded(`cup|${dayId}|${label}`));

const COUNT = rounds.length, BEST = bestFor(COUNT);
const LINES = [`${COUNT} questions, each from a different game.`, 'A right answer is worth 12 points, and up to 8 more if you are quick.', 'No time limit. One try a day.'];
const stored = () => read(readSaved('cup', null), dayId, COUNT);
const state = shallowRef(stored());
/** The progress to go on from: storage may be further along (another tab), or blocked altogether. */
function latest() {
  const there = stored(), here = state.value, more = there.rounds.length - here.rounds.length;
  return more > 0 || (!more && there.at !== undefined) ? there : here;
}
const phase = ref(state.value.done ? 'over' : 'ready'); // ready, play, over
const at = ref(0); // the round on screen
const picks = ref([]), playing = ref(''), broken = ref(false), copied = ref(false);
const best = ref(stats(loadRecord(), 'cup').best);
const next = ref(), canvas = ref(), picture = ref('loading');
let timer, fresh = false, gone = false, answeredAt = 0;

const round = computed(() => rounds[at.value]);
const result = computed(() => state.value.rounds[at.value]);
const answered = computed(() => !!result.value);
const score = computed(() => total(state.value));
const tier = computed(() => cupFor(score.value, BEST));

const keep = (value) => { state.value = value; writeSaved('cup', value); };
/** The time runs from the moment there is something to hear or see, but only the first time round. */
function shown() {
  if (!fresh || answered.value) return;
  fresh = false;
  keep({ ...state.value, at: Date.now() });
}

// ---- Sound ----
function hush() { clearTimeout(timer); sound.stop(); playing.value = ''; }
function start(key, url, { seconds, ...more } = {}) {
  hush();
  broken.value = false;
  playing.value = key;
  sound.play(url, {
    ...more,
    onStart: () => {
      shown();
      if (seconds) { clearTimeout(timer); timer = setTimeout(hush, seconds * 1000); }
    },
    onError: (e) => { hush(); broken.value = e?.name !== 'NotAllowedError'; },
  });
}
// Blip's half second is cut and ready long before its turn.
const last = rounds.find((r) => r.kind === 'blip');
let blip = '', cutting;
function prepare() {
  if (!last) return;
  cutting = samples(moment(last.song.id, last.part)).then((data) => {
    if (!gone) blip = URL.createObjectURL(wavFile(cut(data, RATE, loudest(data, RATE), LENGTHS[0])));
  }).catch(() => { cutting = null; });
}
function half() {
  if (blip) return start('main', blip, { seconds: LENGTHS[0] + .25 });
  hush();
  const silent = URL.createObjectURL(wavFile(new Float32Array(RATE / 20)));
  sound.unlock(silent); // claims the tap for the clip to come
  broken.value = false;
  if (!cutting) prepare();
  cutting.then(() => {
    if (gone || phase.value !== 'play' || round.value !== last) return;
    if (blip) start('main', blip, { seconds: LENGTHS[0] + .25 }); else broken.value = true;
  });
}
/** The round's own sound. Call straight from a tap. */
function listen() {
  const r = round.value;
  if (r.kind === 'versions') start('main', (part) => moment(r.song.id, part), { part: r.part, next: nextPart });
  else if (r.kind === 'match') start('main', moment(r.song.id, r.part), { seconds: r.seconds });
  else if (r.kind === 'oddone') start('main', moment(r.song.id, r.part), { seconds: 10 });
  else if (r.kind === 'mashup') start('main', special(r.file), { next: () => 0 });
  else if (r.kind === 'blip') half();
}
const press = () => playing.value === 'main' ? hush() : listen();

// ---- The cover ----
const img = new Image();
function draw() {
  if (round.value.kind !== 'cover' || !canvas.value || picture.value !== 'ready') return;
  const size = answered.value ? 500 : BLUR, box = canvas.value;
  box.width = box.height = size;
  const pen = box.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(img, 0, 0, size, size);
  shown();
}
function load() {
  picture.value = 'loading';
  img.onload = () => { picture.value = 'ready'; draw(); };
  img.onerror = () => (picture.value = 'error');
  img.src = rounds.find((r) => r.kind === 'cover').art.replace(/\/\d+x\d+-/, '/500x500-');
}
watch([canvas, answered], draw, { flush: 'post' });

// ---- The rounds ----
/** Opens the next round not yet answered. Call straight from a tap, so iPhones allow the sound. */
function open() {
  hush();
  const now = latest();
  if (now.done) { state.value = now; phase.value = 'over'; return; }
  fresh = now.at === undefined;
  at.value = now.rounds.length;
  keep(begin(now, Date.now()));
  picks.value = [];
  broken.value = false;
  phase.value = 'play';
  if (round.value.kind !== 'oddone') listen(); // Odd One Out is read, and its song is the reward
  nextTick(draw);
}

function answer() {
  const now = latest();
  if (now.rounds.length !== at.value) return open(); // answered in another tab
  const r = round.value, got = r.right.filter((id) => picks.value.includes(id)).length;
  hush();
  answeredAt = Date.now();
  const begun = begin(now, answeredAt);
  keep(close(begun, got, r.right.length, answeredAt, COUNT));
  if (r.kind === 'versions' || r.kind === 'blip' || r.kind === 'match') { if (got) named(r.right[0]); }
  if (r.kind === 'mashup') r.right.filter((id) => picks.value.includes(id)).forEach(named);
  const said = (ids) => ids.map((id) => r.options.find((o) => o.id === id)?.label).join(' + ');
  note(NAME, { song: `${NAMES[r.kind]}: ${said(r.right)}`, said: said(picks.value), right: got === r.right.length, ms: answeredAt - begun.at });
  if (r.kind === 'oddone') listen();
  if (state.value.done) {
    finish('cup', { score: total(state.value) });
    note(NAME, { result: `${total(state.value)} of ${BEST}` });
  }
  nextTick(() => next.value?.focus({ preventScroll: true }));
}
function choose(id) {
  if (answered.value) return;
  if (round.value.kind === 'mashup') { picks.value = toggle(picks.value, id); return; }
  picks.value = [id];
  if (round.value.kind !== 'match') answer();
}
/** Same Song: a tap picks a snippet and plays it; after the answer it only plays. */
function snippet(o) {
  if (!answered.value) picks.value = [o.id];
  if (playing.value === o.id) hush(); else start(o.id, moment(o.id, o.part), { seconds: round.value.seconds });
}
function onward() {
  // A double tap on an answer must not skip it.
  if (!answered.value || Date.now() - answeredAt < 400) return;
  if (!state.value.done) return open();
  hush();
  best.value = stats(loadRecord(), 'cup').best;
  phase.value = 'over';
}
async function share() { copied.value = await shareOrCopy(shareText(settings['heardle-name'], state.value, settings['site-url'], BEST)); }

const PICKED = ['mashup', 'match']; // rounds with a button that checks
const ready = computed(() => picks.value.length === round.value.right.length);
const kind = (id) => !answered.value ? (picks.value.includes(id) ? 'chosen' : '')
  : round.value.right.includes(id) ? (picks.value.includes(id) || !picks.value.length ? 'right' : 'unpicked') : picks.value.includes(id) ? 'wrong' : 'dim';
const question = computed(() => ({ match: 'Which one is from the same song?', oddone: 'Which one doesn’t belong?',
  cover: round.value.album ? 'Which album is this cover from?' : 'Which cover is this?', mashup: 'Name both songs.', blip: 'Which song is it?' })[round.value.kind]);
const verdict = computed(() => {
  if (!answered.value) return '';
  const { got, of, points } = result.value;
  const said = got === of ? `Right. ${points} points.` : got ? `One song. ${points} points.` : 'Not this time.';
  return round.value.reason ? `${said} ${round.value.reason}.` : said;
});


function keys(e) {
  if (phase.value !== 'play' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  const r = round.value, option = r.options[Number(e.key) - 1];
  // AnswerList has its own number keys.
  if (option && PICKED.includes(r.kind)) return r.kind === 'match' ? snippet(option) : choose(option.id);
  const on = document.activeElement;
  if (e.key !== 'Enter' || (on !== document.body && !on?.closest('.choices'))) return;
  if (answered.value) { e.preventDefault(); onward(); }
  else if (PICKED.includes(r.kind) && ready.value) { e.preventDefault(); answer(); }
}
onMounted(() => {
  document.addEventListener('keydown', keys);
  if (phase.value === 'ready') { load(); prepare(); }
});
onUnmounted(() => {
  gone = true;
  document.removeEventListener('keydown', keys);
  img.onload = img.onerror = null;
  hush();
  if (blip) URL.revokeObjectURL(blip);
});
</script>

<template>
  <main class="game cup" :class="{ 'play play-area has-button': phase === 'play', few: round.options.length <= 4 }">
    <template v-if="phase === 'play'">
      <h1 class="sr">{{ NAME }}</h1>
      <ClockLine :score="`${score} ${score === 1 ? 'point' : 'points'}`" :seconds="`${at + 1}/${COUNT}`" :hurry="false" :best="best ? `Best ${best}` : ''" :share="state.rounds.length / COUNT"/>
      <div class="view" :class="{ art: round.kind === 'cover' }" key="play">
        <div v-if="round.kind === 'cover'" class="frame">
          <canvas ref="canvas" role="img" :aria-label="answered ? 'The cover' : 'A cover, very blurry'"/>
          <div v-if="picture !== 'ready'" class="waiting" role="status">
            <button v-if="picture === 'error'" class="btn" @click="load">Try the picture again</button>
            <p v-else>Loading…</p>
          </div>
        </div>
        <button v-else-if="round.kind !== 'oddone' || answered" class="play" :class="{ on: playing === 'main' }" :aria-label="playing === 'main' ? 'Stop' : 'Play'" @click="press"><Icon :name="playing === 'main' ? 'stop' : 'play'"/></button>
      </div>
      <h2 class="about" aria-live="polite">
        <small>{{ NAMES[round.kind] }}</small>
        <template v-if="broken">That clip isn’t loading. Try it again.</template>
        <template v-else-if="answered">{{ verdict }}</template>
        <template v-else-if="round.title">Which <b>{{ round.title }}</b> is this?</template>
        <template v-else>{{ question }}</template>
      </h2>
      <div v-if="round.kind === 'match'" class="choices">
        <button v-for="(o, i) in round.options" :key="o.id" :class="kind(o.id)" :aria-pressed="answered ? undefined : picks.includes(o.id)" @click="snippet(o)">
          <kbd aria-hidden="true">{{ i + 1 }}</kbd>
          <span class="text">{{ answered ? o.label : `Snippet ${i + 1}` }}</span>
          <span v-if="answered && round.right.includes(o.id)" class="sr">Right answer</span>
          <Icon v-if="kind(o.id) === 'right' || kind(o.id) === 'wrong' || kind(o.id) === 'unpicked'" :name="kind(o.id) === 'wrong' ? 'cross' : 'tick'"/>
          <Icon class="state" :name="playing === o.id ? 'stop' : 'play'"/>
        </button>
      </div>
      <div v-else-if="round.kind === 'mashup'" class="choices" role="group" aria-label="Pick two songs">
        <button v-for="(o, i) in round.options" :key="o.id" :class="kind(o.id)" :aria-pressed="answered ? undefined : picks.includes(o.id)" :aria-disabled="answered || undefined" @click="choose(o.id)">
          <kbd aria-hidden="true">{{ i + 1 }}</kbd>
          <span class="text">{{ o.label }}</span>
          <template v-if="answered && kind(o.id) !== 'dim'">
            <Icon :name="kind(o.id) === 'wrong' ? 'cross' : 'tick'"/>
            <span class="sr">{{ kind(o.id) === 'wrong' ? 'Your answer, wrong' : 'Right answer' }}</span>
          </template>
        </button>
      </div>
      <AnswerList v-else :key="at" :options="round.options" :right="round.right[0]" :picked="picks[0] ?? ''" :locked="answered" @pick="choose"/>
      <button v-if="answered" ref="next" class="btn go" @click="onward">{{ state.done ? 'See your cup' : 'Next round' }}</button>
      <button v-else-if="PICKED.includes(round.kind)" class="btn go" :disabled="!ready" @click="answer">{{ round.kind === 'match' ? 'Lock it in' : 'Check' }}</button>
      <button v-else class="btn go unseen" tabindex="-1" aria-hidden="true">Next round</button>
    </template>

    <template v-else-if="phase === 'over'">
      <div class="intro end">
        <div class="won">
          <svg v-if="tier" class="trophy" :class="tier" viewBox="0 0 24 24" role="img" :aria-label="`${tier} cup`">
            <path d="M7 3h10v7a5 5 0 01-4 4.900V18h4v3H7v-3h4v-3.100A5 5 0 017 10z" fill="currentColor"/>
            <path d="M7 5H3c0 4 2 6 4 6M17 5h4c0 4-2 6-4 6" fill="none" stroke="currentColor" stroke-width="2"/>
          </svg>
          <div>
            <h1>{{ tier ? `${tier[0].toUpperCase()}${tier.slice(1)} cup` : 'No cup today' }}</h1>
            <p class="final"><b>{{ score }}</b> of {{ BEST }}</p>
          </div>
        </div>
        <ol class="rounds" aria-label="Your rounds">
          <li v-for="(r, i) in state.rounds" :key="i" :class="mark(r) === 'part' ? 'some' : mark(r)">
            <span aria-hidden="true">{{ r.points }}</span>
            <span class="sr">Round {{ i + 1 }}, {{ NAMES[rounds[i].kind] }}: {{ r.points }} points</span>
          </li>
        </ol>
        <p>Cup {{ puzzleNumber }}. A new one comes tomorrow.</p>
      </div>
      <div class="actions">
        <button class="btn go" @click="share">{{ copied ? 'Copied' : 'Share' }}</button>
        <NextUp><FeedbackBox :game="NAME"/></NextUp>
      </div>
    </template>

    <template v-else>
      <StartCard :name="NAME" :lines="LINES" :best="best ? `Best ${best}` : ''" :start="state.rounds.length || state.at !== undefined ? 'Carry on' : 'Start'" @start="open"/>
    </template>
  </main>
</template>

<style scoped>
.about small{display:block;font-size:14px;font-weight:400;color:var(--quiet)}
.state{flex:none;width:18px;height:18px;opacity:.85}
.choices .unpicked{border:2px solid var(--right);padding:0 13px}
/* Holds the button's place, so the answers never move */
.unseen{visibility:hidden}
/* The cover: as large a square as the opening allows */
.cup .view.art{container-type:size;flex:1;height:auto;min-height:0}
.frame{position:relative;width:min(240px,100cqh,100cqw - 96px);aspect-ratio:1;border:1px solid var(--border)}
canvas{display:block;width:100%;height:100%;image-rendering:pixelated}
.waiting{position:absolute;inset:0;display:grid;place-items:center;padding:8px;text-align:center;font-size:15px}
.won{display:flex;align-items:center;gap:18px}
.trophy{flex:none;width:84px;height:84px}
.trophy.gold{color:#e0b93a}
.trophy.silver{color:#c4c4c4}
.trophy.bronze{color:#c07a42}
:root.light .trophy.gold{color:#9a7400}
:root.light .trophy.silver{color:#707070}
:root.light .trophy.bronze{color:#9c5a25}
.rounds{display:grid;grid-template-columns:repeat(v-bind(COUNT),minmax(0,48px));gap:8px;list-style:none;padding:0}
.rounds li{display:grid;place-items:center;aspect-ratio:1;border:1px solid transparent;border-radius:3px;font-size:17px;font-weight:800}
.rounds .right{background:var(--right);color:#fff}
.rounds .some{background:var(--filled)}
.rounds .wrong{background:var(--wrong);color:#fff}
/* A small phone: shorter answers, so the play button and the cover keep their room */
@media (max-height:600px){
  main.game.play.cup>.choices{--choice:40px}
  .cup .choices button{font-size:15px}
}
@media (max-width:359px){
  .won{gap:12px}
  .trophy{width:60px;height:60px}
  .won h1{font-size:26px}
  .won .final b{font-size:56px}
}
/* Phone on its side: the answers two by two, and the long end page starts at the top */
@media (max-height:500px) and (min-width:560px){
  main.game.play.cup>.about{align-self:end}
  main.game.play.cup.few>.choices{grid-row:1/3;grid-template-rows:repeat(2,64px)}
  main.game.cup:not(.play):has(.rounds){align-content:start;align-items:start;padding-top:8px}
}
</style>
