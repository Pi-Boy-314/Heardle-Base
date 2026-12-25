<script setup>
// Showdown: nothing to guess. Sixteen songs, two at a time, and the one you love more goes on. Rules: showdown.js.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import { MATCHES, draw, ordinal, pair, place, result, shareText, usable } from '@/showdown';
import { moment, opening } from '@/clips';
import { choiceFor, playable } from '@/pool';
import { seeded } from '@/today';
import { note } from '@/playtest';
import { readSaved, writeSaved } from '@/storage';
import { shareOrCopy } from '@/share';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import StartCard from '@/components/ui/StartCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import NextUp from '@/components/NextUp.vue';
import { finish } from '@/stats';

const LINES = ['Sixteen songs, two at a time.', 'Tap the one you love more. It goes on.', 'The last one left is your champion.'];
const songs = new Map(music.map((s) => [s.id, s]));
const art = (id) => songs.get(id).art.replace(/\/\d+x\d+-/, '/500x500-');

// Settings. A bracket needs sixteen different songs.
const choice = choiceFor('showdown', (songs) => [1, 2, 3, 4, 5].every((i) => draw(songs, seeded(`fits${i}`)).length === 16));
const tag = choice.key(''); // a bracket is only picked up again under the choice it was drawn with
const allowed = choice.only(playable());
const saved = readSaved('showdown', null);
const resume = (saved?.from ?? '') === tag && usable(saved, new Set(allowed.map((s) => s.id))) ? saved : null;

const phase = ref('ready'); // ready, play, over
const bracket = shallowRef(resume ?? { ids: [], wins: [] });
const picked = ref(''), playing = ref(''), trouble = ref(false), copied = ref(false), times = ref(0);
const urls = new Map(); // one moment per song, so a second listen is the same
const url = (id) => urls.get(id) ?? urls.set(id, moment(id)).get(id);
let pickTimer, clipTimer;

const match = computed(() => bracket.value.wins.length);
const duel = computed(() => phase.value === 'play' ? pair(bracket.value) : []);
const where = computed(() => place(Math.min(match.value, MATCHES - 1)));
const champion = computed(() => songs.get(bracket.value.wins[MATCHES - 1]));
const runnerUp = computed(() => songs.get(result(bracket.value, MATCHES - 1).loser));
const story = computed(() => [['Final', [14]], ['Semifinals', [12, 13]], ['Quarterfinals', [8, 9, 10, 11]]].map(([name, list]) => ({
  name, rows: list.map((k) => result(bracket.value, k)),
})));

// ---- Sound ----

function silence() {
  clearTimeout(clipTimer);
  sound.stop();
  playing.value = '';
}
function listen(id, address = url(id), seconds = 10) {
  if (picked.value) return;
  const same = playing.value === id;
  silence();
  trouble.value = false;
  if (same) return;
  playing.value = id;
  sound.play(address, {
    onStart: () => { clearTimeout(clipTimer); clipTimer = setTimeout(silence, seconds * 1000 + 300); },
    onError: () => { silence(); trouble.value = true; },
  });
}

// ---- The bracket ----

/** Fetches the covers and clips of this match and the next. */
function fetchAhead() {
  for (const id of [...pair(bracket.value), ...pair(bracket.value, match.value + 1)]) {
    if (urls.has(id)) continue;
    new Image().src = art(id);
    fetch(url(id)).catch(() => {});
  }
}
function start() {
  if (!match.value || match.value === MATCHES) bracket.value = { ids: draw(choice.only(playable()), Math.random, choice.newer ? choice.first : undefined), wins: [], from: tag };
  silence();
  urls.clear();
  copied.value = trouble.value = false;
  phase.value = 'play';
  fetchAhead();
}
function startOver() {
  bracket.value = { ids: [], wins: [] };
  writeSaved('showdown', null);
  start();
}
function choose(id) {
  if (picked.value || phase.value !== 'play') return;
  silence();
  trouble.value = false;
  picked.value = id;
  pickTimer = setTimeout(commit, 600);
}
function commit() {
  const { ids, wins } = bracket.value;
  bracket.value = { ids, wins: [...wins, picked.value], from: tag };
  picked.value = '';
  if (match.value < MATCHES) {
    writeSaved('showdown', bracket.value);
    return fetchAhead();
  }
  writeSaved('showdown', null);
  const { id, title } = champion.value, counts = readSaved('showdownWins', {});
  times.value = (counts[id] ?? 0) + 1;
  writeSaved('showdownWins', { ...counts, [id]: times.value });
  writeSaved('showdownLast', { id, name: title });
  finish('showdown', { own: choice.own });
  note('Showdown', { result: `${title} beat ${runnerUp.value.title}` });
  phase.value = 'over';
  scrollTo(0, 0);
}
function undo() {
  if (picked.value || !match.value) return;
  silence();
  const { ids, wins } = bracket.value;
  bracket.value = { ids, wins: wins.slice(0, -1), from: tag };
  writeSaved('showdown', bracket.value);
}
async function share() {
  copied.value = await shareOrCopy(shareText(settings['heardle-name'], champion.value.title, runnerUp.value.title, settings['site-url']), choice.mark);
}


function keys(e) {
  if (phase.value !== 'play' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  const pickAt = ['1', '2'].indexOf(key), hearAt = Math.max(['q', 'w'].indexOf(key), ['arrowleft', 'arrowright'].indexOf(key));
  if (pickAt >= 0) choose(duel.value[pickAt]);
  else if (hearAt >= 0) { e.preventDefault(); listen(duel.value[hearAt]); }
}
const hidden = () => { if (document.hidden) silence(); };
onMounted(() => { document.addEventListener('keydown', keys); document.addEventListener('visibilitychange', hidden); });
onUnmounted(() => {
  document.removeEventListener('keydown', keys);
  document.removeEventListener('visibilitychange', hidden);
  if (picked.value) { clearTimeout(pickTimer); commit(); } // a pick made on the way out still counts
  silence();
});
</script>

<template>
  <main v-if="phase !== 'over'" class="game showdown" :class="{ 'play play-area': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">Showdown</h1>
      <ClockLine :score="where.name" :seconds="`${where.n}/${where.of}`" best="" :hurry="false" :share="(MATCHES - match) / MATCHES"/>
      <div class="view">
        <p v-if="trouble" class="said" role="alert">That clip won't play. You can still pick.</p>
      </div>
      <div class="duel" :key="match">
        <div v-for="(id, i) in duel" :key="id" class="side" :class="{ on: playing === id, out: picked && picked !== id }">
          <button class="song" :class="{ chosen: picked === id }" :aria-label="`Pick ${songs.get(id).title}`" @click="choose(id)">
            <img :src="art(id)" alt="">
            <span class="label"><kbd aria-hidden="true">{{ i + 1 }}</kbd><span>{{ songs.get(id).title }}</span></span>
          </button>
          <button class="hear" :aria-label="`${playing === id ? 'Stop' : 'Play'} ${songs.get(id).title}`" @click="listen(id)"><Icon :name="playing === id ? 'stop' : 'play'"/></button>
        </div>
      </div>
      <button class="undo" :disabled="!match" @click="undo">Undo</button>
    </template>

    <template v-else>
      <StartCard name="Showdown" :lines="LINES" :best="match ? `${match} of ${MATCHES} picked` : ''" :start="match ? 'Carry on' : 'Start'" :songs="choice.note" @start="start">
        <p class="keys">Keys 1 and 2 pick. Q and W play.</p>
        <template v-if="match" #actions><button class="btn" @click="startOver">New bracket</button></template>
      </StartCard>
    </template>
  </main>

  <main v-else class="result">
    <div class="answer-card">
      <h1>Your champion</h1>
      <div class="song-card">
        <img :src="art(champion.id)" :alt="`Cover of ${champion.album}`" width="120" height="120">
        <div>
          <h2>{{ champion.title }}</h2>
          <p>{{ champion.album }}<template v-if="times > 1"><br>{{ ordinal(times) }} win</template></p>
          <a :href="champion.url" target="_blank" rel="noopener noreferrer">Open on YouTube</a>
        </div>
      </div>
      <p v-if="trouble" class="problem" role="alert">That clip won't play. Open it on YouTube.</p>
      <div class="pair">
        <button class="btn go" @click="listen(champion.id, opening(champion.id), 33)">{{ playing ? 'Stop' : 'Listen' }}</button>
        <button class="btn" @click="share">{{ copied ? 'Copied' : 'Share' }}</button>
      </div>
      <button class="btn" @click="startOver">Play again</button>
    </div>
    <NextUp>
      <section class="part">
        <h2>How it went</h2>
        <div v-for="round in story" :key="round.name">
          <h3>{{ round.name }}</h3>
          <ul class="song-rows">
            <li v-for="r in round.rows" :key="r.winner"><span class="name"><b>{{ songs.get(r.winner).title }}</b> <span>beat {{ songs.get(r.loser).title }}</span></span></li>
          </ul>
        </div>
      </section>
      <FeedbackBox game="Showdown"/>
    </NextUp>
  </main>
</template>

<style scoped>
/* Two big answers, side by side at every width */
.duel{flex:none;display:grid;grid-template-columns:repeat(2,minmax(0,min(276px,34dvh)));justify-content:center;gap:8px;width:calc(100% - 32px);max-width:560px;margin:0 auto;animation:next .25s ease-out}
@keyframes next{from{opacity:0;transform:translateX(16px)}}
.side{position:relative;display:grid;transition:opacity .2s}
.side.out{opacity:.3}
.song{display:flex;flex-direction:column;gap:8px;min-width:0;padding:7px 7px 9px;border:1px solid var(--border);border-radius:3px}
.on .song{border-color:var(--text);box-shadow:0 0 0 1px var(--text)}
.song img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:3px}
.label{display:flex;justify-content:center;gap:6px;height:2.5em;font-size:17px;font-weight:600;line-height:1.25;text-align:center}
.label span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;min-width:0}
.label kbd{align-self:flex-start;flex:none}
.side .hear{position:absolute;right:13px;top:13px;background:var(--page)}
.undo{flex:none;align-self:center;height:40px;padding:0 20px;border:1px solid var(--border);border-radius:3px;font-size:15px;font-weight:700}
.undo:disabled{visibility:hidden}
.song-rows b{font-weight:800}
.song-rows b+span{font-weight:400;color:var(--quiet)}
.result h3{font-size:15px;color:var(--quiet);margin-bottom:6px}
@media (max-height:600px){.label{font-size:15px}}
/* Phone on its side: the two songs at right */
@media (max-height:500px) and (min-width:560px){
  main.game.play>.duel{grid-column:2;grid-row:1/4;align-self:center;width:100%;max-width:none;grid-template-columns:repeat(2,minmax(0,min(276px,calc(100dvh - var(--head) - 70px))))}
  .undo{grid-column:1;grid-row:3;justify-self:center}
}
@media (prefers-reduced-motion:reduce){.duel{animation:none}.side{transition:none}}
</style>
