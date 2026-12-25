<script setup>
// Mashup Duel: two mashups, both songs named. Hear each, pick the better; the winner stays. Rules: mixduel.js.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import audio from '@/settings/game-audio.json';
import music from '@/songs';
import { usable } from '@/mashup';
import { MATCHES, begin, draw, pick, record, valid } from '@/mixduel';
import { playable } from '@/pool';
import { without } from '@/reported';
import { special } from '@/clips';
import { readSaved, writeSaved } from '@/storage';
import { finish } from '@/stats';
import { note } from '@/playtest';
import { go } from '@/nav';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import StartCard from '@/components/ui/StartCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import NextUp from '@/components/NextUp.vue';
import MixButtons from '@/components/MixButtons.vue';
import MixCovers from '@/components/MixCovers.vue';

const LINES = ['Two mashups. Hear both, then pick the better one.', 'The winner stays and meets a new one.', 'After ten duels you have your champion.'];
const songs = playable();
const offered = without('mashup', usable(audio.mashups, songs), (m) => m.file, MATCHES + 1);
const byFile = new Map(offered.map((m) => [m.file, m]));
const titles = (file) => byFile.get(file).ids.map((id) => music.find((s) => s.id === id).title);
const kept = () => valid(readSaved('mixDuels', []));

const phase = ref('ready'); // ready, play, over
const rounds = computed(() => Math.min(MATCHES, duel.value.files.length - 1)); // today's song can leave a few short
const duel = shallowRef(null), heard = ref([]), playing = ref(''), picked = ref(''), trouble = ref(false);
const before = ref(kept().length);
let at = 0, sounding = false, timer;

const both = computed(() => duel.value.sides.every((f) => heard.value.includes(f)));

// ---- Sound ----

function silence() {
  // Where we are, so that the other one goes on from there.
  if (sounding) at = sound.time();
  sounding = false;
  sound.stop();
  playing.value = '';
}
function flip(file) {
  if (picked.value) return;
  const same = playing.value === file;
  silence();
  trouble.value = false;
  if (same) return;
  playing.value = file;
  // "#t=" starts an audio file part way in. When it ends it goes round from the start.
  sound.play((from) => from ? `${special(file)}#t=${from.toFixed(2)}` : special(file), {
    part: at,
    next: () => 0,
    onStart: () => { sounding = true; if (!heard.value.includes(file)) heard.value = [...heard.value, file]; },
    onError: (e) => {
      silence();
      if (e?.name === 'NotAllowedError') return;
      trouble.value = true;
      heard.value = [...heard.value, file]; // a clip that won't load must not stop the duel
    },
  });
}

// ---- The duel ----

function start() {
  silence();
  duel.value = begin(draw(offered, songs));
  heard.value = [];
  at = 0;
  trouble.value = false;
  phase.value = 'play';
}
function choose(file) {
  if (picked.value || phase.value !== 'play' || !both.value) return;
  silence();
  picked.value = file;
  writeSaved('mixDuels', record(kept(), duel.value.sides, file, Date.now())); // at once, so leaving loses nothing
  timer = setTimeout(move, 500);
}
function move() {
  duel.value = pick(duel.value, picked.value);
  heard.value = heard.value.filter((f) => f === picked.value);
  picked.value = '';
  at = 0;
  trouble.value = false;
  if (!duel.value.champion) return;
  before.value = kept().length;
  finish('mixduel', {});
  note('Mashup Duel', { result: titles(duel.value.champion).join(' + ') });
  phase.value = 'over';
  scrollTo(0, 0);
}

function keys(e) {
  if (phase.value !== 'play' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  const pickAt = ['1', '2'].indexOf(key), hearAt = Math.max(['q', 'w'].indexOf(key), ['arrowleft', 'arrowright'].indexOf(key));
  if (pickAt >= 0) choose(duel.value.sides[pickAt]);
  else if (hearAt >= 0) { e.preventDefault(); flip(duel.value.sides[hearAt]); }
}
const hidden = () => { if (document.hidden) silence(); };
onMounted(() => { document.addEventListener('keydown', keys); document.addEventListener('visibilitychange', hidden); });
onUnmounted(() => {
  document.removeEventListener('keydown', keys);
  document.removeEventListener('visibilitychange', hidden);
  clearTimeout(timer);
  silence();
});
</script>

<template>
  <main v-if="phase !== 'over'" class="game mixduel" :class="{ 'play play-area': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">Mashup Duel</h1>
      <ClockLine score="Duel" :seconds="`${Math.min(duel.n + 1, rounds)}/${rounds}`" best="" :hurry="false" :share="(rounds - duel.n) / rounds"/>
      <div class="view">
        <p v-if="trouble" class="said" role="alert">That clip won’t play.</p>
        <p v-else-if="!both" class="said">Hear both, then pick.</p>
      </div>
      <div class="duel">
        <div v-for="(file, i) in duel.sides" :key="file" class="side" :class="{ on: playing === file, out: picked && picked !== file }">
          <button class="listen" :aria-label="`${playing === file ? 'Stop' : 'Play'} ${titles(file).join(' and ')}`" :aria-pressed="playing === file" @click="flip(file)">
            <MixCovers class="art" :ids="byFile.get(file).ids"/>
            <span class="names">{{ titles(file)[0] }} <i>+</i> {{ titles(file)[1] }}</span>
            <span class="hear" aria-hidden="true"><Icon :name="playing === file ? 'stop' : 'play'"/></span>
          </button>
          <button class="btn" :class="{ chosen: picked === file }" :disabled="!both" :aria-label="`Pick ${titles(file).join(' and ')}`" @click="choose(file)"><kbd aria-hidden="true">{{ i + 1 }}</kbd>This one</button>
        </div>
      </div>
    </template>

    <template v-else>
      <StartCard name="Mashup Duel" :lines="LINES" :best="before ? `${before} ${before === 1 ? 'duel' : 'duels'} so far` : ''" @start="start">
        <p class="keys">Keys 1 and 2 pick. Q and W play.</p>
      </StartCard>
    </template>
  </main>

  <main v-else class="games-screen champion">
    <h1>Your champion</h1>
    <section class="part">
      <MixCovers class="art" :ids="byFile.get(duel.champion).ids" big/>
      <h2>{{ titles(duel.champion)[0] }} <i>+</i> {{ titles(duel.champion)[1] }}</h2>
      <p v-if="trouble" class="problem" role="alert">That clip won’t play.</p>
      <button class="btn go wide" @click="flip(duel.champion)">{{ playing ? 'Stop' : 'Play the mashup' }}</button>
      <div class="under"><MixButtons :file="duel.champion" :titles="titles(duel.champion)" word/></div>
    </section>
    <div class="below">
      <button class="btn" @click="start">Play again</button>
      <button class="btn" @click="go('shelfmix')">Mashup Shelf</button>
      <NextUp>
        <FeedbackBox game="Mashup Duel"/>
      </NextUp>
    </div>
  </main>
</template>

<style scoped>
.duel{flex:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:calc(100% - 32px);max-width:560px;margin:0 auto}
.side{display:flex;flex-direction:column;gap:8px;min-width:0;transition:opacity .2s}
.side.out{opacity:.3}
.listen{flex:1;display:flex;flex-direction:column;align-items:center;gap:8px;padding:8px 8px 10px;border:1px solid var(--border);border-radius:3px}
.on .listen{border-color:var(--text);box-shadow:0 0 0 1px var(--text)}
.listen .art{width:min(100%,30dvh)}
.names{flex:1;font-size:16px;font-weight:600;line-height:1.25;text-align:center;overflow-wrap:anywhere}
i{font-style:normal;color:var(--quiet)}
.listen .hear{width:44px;height:44px}
.side .btn{position:relative}
.side .btn kbd{position:absolute;left:8px}
.champion .part{display:flex;flex-direction:column;gap:14px;text-align:center}
.champion .art{width:min(100%,320px);margin:0 auto}
.champion h2{overflow-wrap:anywhere}
.under{display:flex;gap:8px}
.under :deep(.mix-word){flex:1}
.below{margin-top:12px}
@media (max-height:600px){.names{font-size:14px}.listen{gap:6px}.listen .art{width:min(100%,22dvh)}.side{gap:6px}}
/* Phone on its side: the two mashups at right */
@media (max-height:500px) and (min-width:560px){
  main.game.play>.duel{grid-column:2;grid-row:1/4;align-self:center;width:100%;max-width:none}
  .listen .art{width:min(100%,26dvh)}
}
</style>
