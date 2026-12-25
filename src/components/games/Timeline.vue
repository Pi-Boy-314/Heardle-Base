<script setup>
// Timeline: put songs in the order they came out. Rules: timeline.js.
// The night turns into day as the line grows, and every right place lights one more window.
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import extras from '@/settings/extras.json';
import music from '@/songs';
import settings from '@/settings/settings.json';
import { isOver, LIVES, monthYear, newRun, place } from '@/timeline';
import { calm } from '@/prefs';
import { useFriend } from '@/friend';
import { choiceFor } from '@/pool';
import { moment } from '@/clips';
import { nextPart, randomPart } from '@/rapid';
import { note } from '@/playtest';
import { shareOrCopy } from '@/share';
import { readSaved, writeSaved } from '@/storage';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import NextIn from '@/components/ui/NextIn.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import { finish as record } from '@/stats';

const NAME = 'Timeline';
// Settings. Songs out on the same day are right either way round, so a choice needs enough different days.
const choice = choiceFor('timeline', (songs) => new Set(songs.map((s) => extras.released[s.id]).filter(Boolean)).size >= 8);

const phase = ref('ready'); // ready, play, over
const run = shallowRef(null);
const turn = ref('asking'); // asking, right, wrong
const shown = shallowRef(null); // the song on the card
const newest = ref(''), wait = ref(0), playing = ref(false), broken = ref(false);
const best = ref(0), isNew = ref(false), copied = ref(false);
const list = ref();
const friend = useFriend('timeline', { name: NAME, said: (n) => `placed ${n} songs`, choice, arrive,
  ids: () => music.map((s) => `${s.id} ${extras.released[s.id]}`) });
let part = 1, afterPart = 1, timer, shownAt = 0;

// Cubed, because keeping songs far apart in time already leans this game toward the old singles.
const lean = (song) => choice.weight(song) ** 3;
const art = (song) => song.art?.replace(/\/\d+x\d+-/, '/250x250-');

function listen() {
  broken.value = false;
  playing.value = true;
  sound.play((p) => moment(shown.value.id, p), {
    part, next: nextPart,
    onError: (e) => { playing.value = false; broken.value = e?.name !== 'NotAllowedError'; sound.stop(); },
  });
}
function hush() { sound.stop(); playing.value = false; }
const toggle = () => playing.value ? hush() : listen();

/** The song after this one, fetched early. */
function preload() {
  const after = run.value.after;
  if (!after) return;
  afterPart = randomPart(friend.now.rng('part', run.value.log.length + 1));
  fetch(moment(after.id, afterPart)).catch(() => {});
  if (art(after)) new Image().src = art(after);
}
function ask() {
  shown.value = run.value.next;
  turn.value = 'asking';
  shownAt = Date.now();
  listen();
  preload();
}

function start() {
  clearInterval(timer);
  const from = friend.begin();
  best.value = readSaved(friend.key('timelineBest'), 0);
  run.value = newRun(from.challenge ? music : choice.only(music), extras.released, from.rng('line'),
    !from.challenge && choice.newer ? lean : undefined, from.out);
  newest.value = '';
  isNew.value = copied.value = false;
  phase.value = 'play';
  part = randomPart(from.rng('part', 0));
  ask(); // inside the tap, so iPhones allow the sound
}

function put(i) {
  if (turn.value !== 'asking') return;
  const song = shown.value;
  const result = place(run.value, i);
  run.value = result.state;
  if (result.state.score > best.value) writeSaved(friend.key('timelineBest'), result.state.score); // kept even if the run is left
  newest.value = song.id;
  turn.value = result.right ? 'right' : 'wrong';
  note(NAME, { song: song.title, said: result.right ? 'right place' : 'wrong place', right: result.right, ms: Date.now() - shownAt });
  hush();
  part = afterPart;
  nextTick(() => {
    const box = list.value, row = box?.querySelector('.newest');
    if (row) box.scrollTo({ top: row.offsetTop - (box.clientHeight - row.offsetHeight) / 2, behavior: calm() ? 'auto' : 'smooth' });
  });
  // A right place: on we go. A miss: three seconds to see where it belongs.
  const until = Date.now() + (result.right ? 600 : isOver(run.value) ? 2200 : 3000);
  wait.value = 3;
  timer = setInterval(() => {
    wait.value = (until - Date.now()) / 1000;
    if (wait.value > 0) return;
    clearInterval(timer);
    if (isOver(run.value)) finish(); else ask();
  }, 50);
}

function finish() {
  hush();
  const { score, log } = run.value;
  phase.value = 'over';
  note(NAME, { result: `${score} of ${log.length}` });
  record('timeline', { score, own: friend.own });
  isNew.value = score > best.value;
  if (isNew.value) writeSaved(friend.key('timelineBest'), score);
  friend.again();
}
/** The start card, for whatever the address asks for now. */
function arrive() {
  clearInterval(timer);
  hush();
  friend.open();
  best.value = readSaved(friend.key('timelineBest', friend.next), 0);
  isNew.value = false;
  phase.value = 'ready';
}

async function share() {
  const squares = run.value.log.map((right) => right ? '🟩' : '🟥').join('');
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ${NAME} 🗓️ ${run.value.score} placed\n${squares}\n${settings['site-url']}`, friend.own ? choice.mark : '');
}

/** Arrow keys walk the gaps; Enter on one places the song. */
function keys(e) {
  const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (!step || phase.value !== 'play' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  const box = list.value, gaps = [...box.querySelectorAll('.gap')];
  let i = gaps.indexOf(document.activeElement);
  if (i < 0) {
    const middle = box.getBoundingClientRect().top + box.clientHeight / 2;
    const off = (g) => Math.abs(g.getBoundingClientRect().top + 20 - middle);
    i = gaps.reduce((near, g, n) => off(g) < off(gaps[near]) ? n : near, 0);
  } else i = Math.max(0, Math.min(gaps.length - 1, i + step));
  gaps[i].focus({ preventScroll: true });
  gaps[i].scrollIntoView({ block: 'nearest' });
}


const where = (i) => {
  const line = run.value.line, name = (s) => `${s.title}, ${monthYear(s.date)}`;
  return i === 0 ? `Put it here, before ${name(line[0])}` : i === line.length ? `Put it here, after ${name(line[i - 1])}`
    : `Put it here, between ${name(line[i - 1])} and ${name(line[i])}`;
};
const gapList = computed(() => Array.from({ length: run.value.line.length + 1 }, (_, i) => i));
// What the line under the picture says once the song is placed, or when it cannot be heard.
const said = computed(() => turn.value === 'right' ? `Right. ${monthYear(shown.value.date)}`
  : turn.value === 'wrong' ? `It’s from ${monthYear(shown.value.date)}` : '');

onMounted(() => { document.addEventListener('keydown', keys); arrive(); });
onUnmounted(() => { document.removeEventListener('keydown', keys); clearInterval(timer); sound.stop(); });
</script>

<template>
  <main class="game timeline" :class="{ 'play play-area has-button': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">{{ NAME }}</h1>
      <ClockLine :score="`${run.lives} ${run.lives === 1 ? 'miss' : 'misses'} left`" :seconds="run.score" :hurry="false" :best="friend.aim(best)" :share="run.lives / LIVES"/>
      <div class="view" key="play">
        <NextIn v-if="turn === 'wrong' && run.lives" :seconds="Math.max(1, wait)"/>
        <button v-else-if="turn === 'asking'" class="play" :class="{ on: playing }" :aria-label="playing ? 'Stop the song' : 'Play the song'" @click="toggle"><Icon :name="playing ? 'stop' : 'play'"/></button>
      </div>
      <h2 class="about" aria-live="polite">
        <template v-if="said">{{ said }}</template>
        <template v-else>{{ broken ? 'No sound. ' : '' }}Where does <b>{{ shown.title }}</b> go?</template>
      </h2>
      <div ref="list" class="tl-line">
        <ol aria-label="Your line, oldest first">
          <template v-for="i in gapList" :key="i">
            <li><button class="gap" :aria-label="where(i)" :aria-disabled="turn !== 'asking' || undefined" @click="put(i)"><span aria-hidden="true"><i>+</i> Put it here</span></button></li>
            <li v-if="run.line[i]" :key="run.line[i].id" class="entry" :class="{ newest: run.line[i].id === newest, miss: run.line[i].miss }">
              <b>{{ run.line[i].title }}</b>
              <template v-if="run.line[i].miss || run.line[i].id === newest">
                <Icon :name="run.line[i].miss ? 'cross' : 'tick'"/>
                <span class="sr">{{ run.line[i].miss ? 'Missed' : 'Right' }}</span>
              </template>
              <span class="when">{{ run.line[i].date.slice(0, 4) }}</span>
            </li>
          </template>
        </ol>
      </div>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard :title="friend.title(run.score, run.lives ? 'Every song placed' : 'Three misses')" :number="run.score" word="placed" :best="best ? `Best ${best}` : ''" :is-new="isNew" @again="start">
        <p v-if="friend.theirs">{{ friend.theirs }}</p>
        <p v-if="friend.blocked">{{ friend.blocked }}</p>
        <template #actions><button v-if="!friend.blocked" class="btn" @click="friend.send(run.score)">{{ friend.sent ? 'Copied' : 'Challenge a friend' }}</button><button class="btn" @click="share">{{ copied ? 'Copied' : 'Share score' }}</button></template>
        <template #after>
          <FeedbackBox :game="NAME"/>
          <section class="part">
            <h3>Your line</h3>
            <ol class="song-rows" aria-label="Oldest first">
              <li v-for="song in run.line" :key="song.id">
                <img :src="art(song)" alt="" width="40" height="40">
                <a class="name" :href="song.url" target="_blank" rel="noopener noreferrer">{{ song.title }}</a>
                <template v-if="song.miss"><Icon name="cross" class="cross"/><span class="sr">Missed</span></template>
                <small>{{ monthYear(song.date) }}</small>
              </li>
            </ol>
          </section>
        </template>
      </EndCard>
    </template>

    <template v-else>
      <StartCard :name="NAME" :lines="friend.lines(['Put each song where it belongs, oldest at the top.', 'Three misses end the run.'])" :best="best ? `Best ${best}` : ''" :songs="friend.next?.challenge ? '' : choice.note" @start="start">
        <p class="keys">Arrow keys move, Enter places.</p>
      </StartCard>
    </template>
  </main>
</template>

<style scoped>
/* The line stands where Rapid has its six answers, and scrolls inside that box */
.timeline{--choice:clamp(40px,calc((100dvh - 344px)/6),52px)}
.about b{font-weight:800}
.tl-line{position:relative;flex:0 1 calc(var(--choice) * 6 + 40px);min-height:0;overflow-y:auto;overscroll-behavior:contain;width:calc(100% - 32px);max-width:560px;margin:0 auto}
.tl-line ol{display:flex;flex-direction:column;padding:4px 0}
/* A free place is a slim box; the whole 40px around it takes the tap */
.gap{position:relative;z-index:1;display:flex;align-items:center;width:100%;height:40px;margin:-4px 0}
.gap span{display:flex;flex:1;align-items:center;justify-content:center;gap:8px;height:24px;border:1px dashed var(--border);border-radius:3px;font-size:14px;color:var(--quiet)}
.gap i{font-style:normal;font-weight:700;color:var(--text)}
.gap:focus-visible{outline:0}
.gap:focus-visible span{border:2px solid var(--text);color:var(--text)}
@media (hover:hover) and (pointer:fine){.gap:not([aria-disabled]):hover span{border-color:var(--text);color:var(--text)}}
.entry{display:flex;flex:none;align-items:center;gap:12px;min-height:52px;padding:4px 14px;border:1px solid var(--border);border-radius:3px;font-size:17px;font-weight:600;line-height:1.25}
.entry b{flex:1;min-width:0;font-weight:600;overflow-wrap:anywhere}
.entry .when{flex:none;font-size:14px;font-weight:400;color:var(--quiet)}
.entry .icon{flex:none}
.entry.newest{background:var(--right);border-color:var(--right);color:#fff;animation:slide .35s ease-out}
.entry.newest.miss{background:var(--wrong);border-color:var(--wrong)}
.entry.newest .when{color:#fff}
@keyframes slide{from{opacity:0;transform:translateX(-32px)}}
@media (max-height:600px){
  .timeline{--choice:clamp(40px,calc((100dvh - 270px)/6),52px)}
  .timeline .view :deep(.count){flex-direction:row;gap:8px;padding:6px 12px}
}
/* Phone on its side: the line beside the clock and picture */
@media (max-height:500px) and (min-width:560px){
  main.game.play>.tl-line{grid-column:2;grid-row:1/4;width:100%;max-width:none;margin:0;min-height:0;height:100%}
}
/* Phone on its side: the long end page starts at the top, so the score is seen first */
@media (max-height:500px) and (min-width:560px){
  main.game.timeline:not(.play):has(.song-rows){align-content:start;align-items:start;padding-top:8px}
}
</style>
