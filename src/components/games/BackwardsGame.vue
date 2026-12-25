<script setup>
// One song a day, played backwards. Same song for everyone, never today's answer.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import schedule from '@/settings/schedule.json';
import extras from '@/settings/extras.json';
import { fromWhere } from '@/hint';
import audioNames from '@/settings/audio.json';
import { flipped } from '@/backwards';
import { songIdForDay } from '@/daily';
import { dayId, puzzleNumber } from '@/game';
import { note } from '@/playtest';
import { shareOrCopy } from '@/share';
import { volume } from '@/prefs';
import { named } from '@/named';
import { readSaved, writeSaved } from '@/storage';
import PuzzleBoard from '@/components/ui/PuzzleBoard.vue';
import Icon from '@/components/ui/Icon.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import NextUp from '@/components/NextUp.vue';
import SongReport from '@/components/SongReport.vue';
import { finish } from '@/stats';

const NAME = 'Backwards';
const SECONDS = [3, 6, 12, 18]; // how much each try unlocks

// Half a calendar away from the daily song, so it can't give it away.
const song = music.find((s) => s.id === songIdForDay(schedule, dayId + Math.floor(schedule.order.length / 2)));

const saved = readSaved('backwards', null);
const tries = ref(saved?.day === dayId && saved.song === song.id ? saved.tries : []); // song ids, or '' for a skip
const won = computed(() => tries.value.includes(song.id));
const done = computed(() => won.value || tries.value.length >= SECONDS.length);
watch(tries, () => writeSaved('backwards', { day: dayId, song: song.id, tries: tries.value, won: won.value }), { deep: true });

const rows = computed(() => tries.value.map((id) => id
  ? { kind: id === song.id ? 'right' : 'wrong', title: music.find((s) => s.id === id)?.title ?? id }
  : { kind: 'skip' }));
const hint = computed(() => [
  tries.value.length >= 2 && fromWhere(song, extras.released),
  tries.value.length >= 3 && `Starts with “${song.title.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase()}”.`,
].filter(Boolean).join(' '));

const audio = new Audio();
audio.volume = volume();
const status = ref('loading'), playing = ref(''), at = ref(0), copied = ref(false), notice = ref('');
let clips = null, frame = 0, finishing, shownAt = Date.now();
const revealed = ref(done.value); // the answer's page, a moment after the last try

async function load() {
  status.value = 'loading';
  notice.value = '';
  try {
    clips = await flipped([1, 2, 3].map((part) => `/audio/${audioNames[song.id]}-${part}.m4a`));
    status.value = 'ready';
  } catch { status.value = 'error'; notice.value = "The clip didn't load. Press play to try again."; }
}

function stop() {
  cancelAnimationFrame(frame);
  audio.pause();
  playing.value = '';
}
function toggle(which) {
  const was = playing.value === which;
  stop();
  if (was) return;
  if (!clips) { if (status.value === 'error') load(); return; }
  audio.src = clips[which];
  playing.value = which;
  at.value = 0;
  audio.play().catch(stop);
  const tick = () => {
    at.value = audio.currentTime;
    if (audio.ended || (!done.value && audio.currentTime >= SECONDS[Math.min(tries.value.length, 3)])) return stop();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

function guess(id) {
  if (done.value) return;
  if (id && tries.value.includes(id)) return (notice.value = 'You already tried that one.');
  stop();
  notice.value = '';
  tries.value.push(id);
  note(NAME, { song: song.title, said: rows.value.at(-1).title ?? 'Skipped', right: id === song.id, ms: Date.now() - shownAt });
  shownAt = Date.now();
  if (!done.value) return;
  if (won.value) named(song.id);
  note(NAME, { result: won.value ? `got it in ${tries.value.length}` : 'missed it' });
  finish('backwards', { won: won.value, tries: tries.value.length });
  toggle('forwards'); // the payoff: what it was all along
  finishing = setTimeout(() => (revealed.value = true), won.value ? 2300 : 1100);
}

async function share() {
  const squares = SECONDS.map((_, i) => tries.value[i] === undefined ? '⬜' : tries.value[i] === song.id ? '🟩' : tries.value[i] ? '🟥' : '⬛').join('');
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ⏪ Backwards #${puzzleNumber} ${won.value ? tries.value.length : 'X'}/${SECONDS.length}\n${squares}\n${settings['site-url']}`);
}

const hidden = () => { if (document.hidden) stop(); };
onMounted(() => { load(); document.addEventListener('visibilitychange', hidden); });
onUnmounted(() => {
  clearTimeout(finishing);
  stop();
  document.removeEventListener('visibilitychange', hidden);
  if (clips) Object.values(clips).forEach((url) => URL.revokeObjectURL(url));
});
</script>

<template>
  <PuzzleBoard v-if="!revealed" label="Backwards" :times="SECONDS" :tries="rows" :done="done" :won="won"
               :playing="playing !== ''" :heard="at" :notice="notice" :hint="done ? '' : hint"
               @toggle="toggle(done ? 'forwards' : 'backwards')" @skip="guess('')" @guess="guess($event.id)"/>
  <main v-else class="result">
    <div class="answer-card">
      <h1>{{ won ? `You got it in ${tries.length} ${tries.length === 1 ? 'try' : 'tries'}` : 'Not this time' }}</h1>
      <div class="song-card">
        <img v-if="song.art" :src="song.art.replace(/\/\d+x\d+-/, '/500x500-')" :alt="`Cover of ${song.album}`" width="120" height="120">
        <div>
          <h2>{{ song.title }}</h2>
          <p>{{ song.album }}</p>
          <a :href="song.url" target="_blank" rel="noopener noreferrer">Open on YouTube</a>
        </div>
      </div>
      <ol class="squares" aria-label="How your tries went">
        <li v-for="(_, i) in SECONDS" :key="i" :class="rows[i]?.kind ?? 'unused'" role="img" :aria-label="`Try ${i + 1}: ${rows[i]?.kind ?? 'not used'}`"><Icon v-if="rows[i]?.kind === 'right' || rows[i]?.kind === 'wrong'" :name="rows[i]?.kind === 'right' ? 'tick' : 'cross'"/></li>
      </ol>
      <p v-if="notice" class="problem" role="alert">{{ notice }}</p>
      <div class="pair">
        <button class="btn" :disabled="status === 'loading'" @click="toggle('forwards')">{{ playing === 'forwards' ? 'Stop' : 'Play forwards' }}</button>
        <button class="btn" :disabled="status === 'loading'" @click="toggle('backwards')">{{ playing === 'backwards' ? 'Stop' : 'Play backwards' }}</button>
      </div>
      <button class="btn go" @click="share">{{ copied ? 'Copied' : 'Share result' }}</button>
    </div>
    <NextUp>
      <p class="part">A new one arrives with tomorrow's puzzle.</p>
      <FeedbackBox :game="NAME"/>
      <SongReport words :game="NAME" :song="song.title" :about="song.id" :reasons="['Too quiet', 'Cut off or broken', 'Wrong song', 'Wrong version']"/>
    </NextUp>
  </main>
</template>
