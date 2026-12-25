<script setup>
// One cover a day, the same for everyone, shown as big blocks of color that sharpen with each try.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import music from '@/songs';
import extras from '@/settings/extras.json';
import settings from '@/settings/settings.json';
import { blocksFor, covers, hint, isRight, options, squares, TRIES } from '@/cover';
import { calm } from '@/prefs';
import { dayId, puzzleNumber, SelectedMusic } from '@/game';
import { todays } from '@/today';
import { moment } from '@/clips';
import * as sound from '@/sound';
import { note } from '@/playtest';
import { shareOrCopy } from '@/share';
import { readSaved, writeSaved } from '@/storage';
import TitleBox from '@/components/ui/TitleBox.vue';
import Icon from '@/components/ui/Icon.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import NextUp from '@/components/NextUp.vue';
import { finish } from '@/stats';

const NAME = 'Blurry Cover';
const cover = todays(covers(music, extras.released), 'cover', (c) => c.songs.map((s) => s.id));
const choices = options(music);
const song = cover.songs.find((s) => s.id !== SelectedMusic.id) ?? cover.songs[0];
const clip = moment(song.id, 2);

const saved = readSaved('cover', null);
const tries = ref(saved?.day === dayId && Array.isArray(saved.tries) ? saved.tries : []); // choice ids, or '' for a skip
const rows = computed(() => tries.value.map((id) => {
  const said = choices.find((o) => o.id === id);
  return id ? { kind: isRight(cover, said) ? 'right' : 'wrong', title: said?.title ?? id } : { kind: 'skip' };
}));
const won = computed(() => rows.value.some((r) => r.kind === 'right'));
const done = computed(() => won.value || tries.value.length >= TRIES);
watch(tries, () => writeSaved('cover', { day: dayId, tries: tries.value, done: done.value, won: won.value }), { deep: true });

const revealed = ref(done.value); // the answer's page, a moment after the last try
const notice = ref(''), copied = ref(false), playing = ref(false);
const status = computed(() => {
  const n = tries.value.length, last = rows.value.at(-1), left = TRIES - n;
  if (done.value) return { text: won.value ? 'Right.' : 'Not this time.' };
  const tail = left === 1 ? 'Last try.' : `${left} tries left.`;
  if (!n) return { text: 'Name the album or single.' };
  return last.kind === 'wrong' ? { cut: `Not ${last.title}`, text: `. ${tail}` } : { text: tail };
});

// The picture. It is only ever drawn, never read back (it comes from another site).
const SIZE = 720;
const canvas = ref(), picture = ref('loading');
const img = new Image();
let fade = 0, shown = false;

/** The picture as `n` blocks across, averaged by halving, then blown up with hard edges. 0: all of it. */
function mosaic(n) {
  const out = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  const pen = out.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  if (!n) { pen.drawImage(img, 0, 0, SIZE, SIZE); return out; }
  let from = img, w = img.naturalWidth;
  while (w > n) {
    w = Math.max(n, Math.floor(w / 2));
    const half = Object.assign(document.createElement('canvas'), { width: w, height: w });
    const small = half.getContext('2d');
    small.imageSmoothingQuality = 'high';
    small.drawImage(from, 0, 0, w, w);
    from = half;
  }
  pen.imageSmoothingEnabled = false;
  pen.drawImage(from, 0, 0, SIZE, SIZE);
  return out;
}
function draw() {
  if (!canvas.value || picture.value !== 'ready') return;
  cancelAnimationFrame(fade);
  const pen = canvas.value.getContext('2d'), next = mosaic(blocksFor(tries.value.length, done.value));
  if (!shown || calm()) { shown = true; return pen.drawImage(next, 0, 0); }
  let start;
  const step = (now) => {
    const t = Math.min(1, (now - (start ??= now)) / 500);
    pen.globalAlpha = t * t; // laid over itself each frame, so this eases in
    pen.drawImage(next, 0, 0);
    pen.globalAlpha = 1;
    if (t < 1) fade = requestAnimationFrame(step);
  };
  fade = requestAnimationFrame(step);
}
function load() {
  picture.value = 'loading';
  img.onload = () => { picture.value = 'ready'; draw(); };
  img.onerror = () => (picture.value = 'error');
  img.src = cover.art.replace(/\/\d+x\d+-/, '/500x500-');
}
watch(tries, draw, { deep: true, flush: 'post' });

let quiet, finishing, shownAt = Date.now();
function stop() {
  clearTimeout(quiet);
  sound.stop();
  playing.value = false;
}
/** The reward. Must start straight from a tap. */
function listen() {
  stop();
  notice.value = '';
  playing.value = true;
  sound.play(clip, {
    onStart: () => (quiet = setTimeout(stop, 10500)), // the clips are ten seconds long
    onError: () => { stop(); notice.value = "The clip didn't load. Try again."; },
  });
}

const box = ref();
function guess(id) {
  if (done.value) return;
  if (id && tries.value.includes(id)) return (notice.value = 'You already tried that one.');
  notice.value = '';
  box.value.clear();
  tries.value.push(id);
  const last = rows.value.at(-1);
  note(NAME, { song: cover.name, said: last.title ?? 'Skipped', right: last.kind === 'right', ms: Date.now() - shownAt });
  shownAt = Date.now();
  if (!done.value) return;
  note(NAME, { result: won.value ? `got it in ${tries.value.length}` : 'missed it' });
  finish('cover', { won: won.value, tries: tries.value.length });
  listen();
  finishing = setTimeout(() => (revealed.value = true), won.value ? 2400 : 1600);
}

async function share() {
  const score = won.value ? tries.value.length : 'X';
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ${NAME} #${puzzleNumber} ${score}/${TRIES}\n${squares(rows.value.map((r) => r.kind))}\n${settings['site-url']}`);
}


const rejected = ref(false);

onMounted(() => { load(); fetch(clip).catch(() => {}); });
onUnmounted(() => {
  cancelAnimationFrame(fade);
  clearTimeout(finishing);
  img.onload = img.onerror = null;
  stop();
});
</script>

<template>
  <main v-if="!revealed" class="puzzle play-area cover-game">
    <h1 class="sr">{{ NAME }}</h1>
    <ol class="tries" aria-label="Your tries">
      <li v-for="i in TRIES" :key="i" class="row" :class="rows[i - 1]?.kind ?? (i - 1 === tries.length && !done ? 'now' : 'unused')"
          :aria-current="i - 1 === tries.length && !done ? 'step' : undefined">
        <Icon v-if="rows[i - 1]?.kind === 'right' || rows[i - 1]?.kind === 'wrong'" :name="rows[i - 1]?.kind === 'right' ? 'tick' : 'cross'"/>
        <span class="sr">Try {{ i }}: {{ !rows[i - 1] ? 'not used' : rows[i - 1].kind === 'skip' ? 'skipped' : `${rows[i - 1].title}, ${rows[i - 1].kind}` }}</span>
      </li>
    </ol>
    <div class="pic">
      <div class="frame">
        <canvas ref="canvas" :width="SIZE" :height="SIZE" role="img" aria-label="Today's cover, very blurry"/>
        <div v-if="picture !== 'ready'" class="waiting" role="status">
          <template v-if="picture === 'error'">
            <p>The cover didn't load.</p>
            <button class="btn" @click="load">Try again</button>
          </template>
          <p v-else>Loading…</p>
        </div>
      </div>
    </div>
    <div class="deck">
      <p class="message" :class="{ bad: notice || rejected }" aria-live="polite">
        <template v-if="notice">{{ notice }}</template>
        <template v-else-if="rejected">Pick a name from the list.</template>
        <template v-else><span v-if="status.cut" class="cut">{{ status.cut }}</span><span>{{ status.text }}</span></template>
      </p>
      <p class="message clue" :class="{ given: tries.length >= 3 }" aria-live="polite">{{ done ? '' : hint(cover, tries.length) }}</p>
    </div>
    <div class="answer">
      <div class="slot"><TitleBox ref="box" :songs="choices" hint="Album or single name" :disabled="done" @pick="guess($event.id)" @miss="rejected = true" @edit="rejected = false; notice = ''"/></div>
      <div class="pair">
        <button class="btn" :disabled="done" @click="guess('')">{{ tries.length >= TRIES - 1 ? 'Skip to answer' : 'Skip' }}</button>
        <button class="btn go" :disabled="done" @click="box.submit()">Submit</button>
      </div>
    </div>
  </main>

  <main v-else class="result cover-end">
    <img class="big-cover" :src="cover.art.replace(/\/\d+x\d+-/, '/500x500-')" :alt="`Cover of ${cover.name}`" width="220" height="220">
    <div class="answer-card">
      <h1>{{ won ? `You got it in ${tries.length} ${tries.length === 1 ? 'try' : 'tries'}` : 'Not this time' }}</h1>
      <div class="song-card">
        <h2>{{ cover.name }}</h2>
        <p v-if="cover.single">The single cover of {{ cover.single }}</p>
        <p>{{ cover.album ? 'Album' : 'Single' }}{{ cover.year && `, ${cover.year}` }}</p>
        <a :href="song.url" target="_blank" rel="noopener noreferrer">Open on YouTube</a>
      </div>
      <ol class="squares" aria-label="How your tries went">
        <li v-for="i in TRIES" :key="i" :class="rows[i - 1]?.kind ?? 'unused'" role="img" :aria-label="`Try ${i}: ${rows[i - 1]?.kind ?? 'not used'}`"><Icon v-if="rows[i - 1]?.kind === 'right' || rows[i - 1]?.kind === 'wrong'" :name="rows[i - 1]?.kind === 'right' ? 'tick' : 'cross'"/></li>
      </ol>
      <p v-if="notice" class="problem" role="alert">{{ notice }}</p>
      <button class="btn" @click="playing ? stop() : listen()">{{ playing ? 'Stop' : 'Play a clip' }}</button>
      <button class="btn go" @click="share">{{ copied ? 'Copied' : 'Share result' }}</button>
    </div>
    <NextUp>
      <p class="part">A new one arrives with tomorrow's puzzle.</p>
      <FeedbackBox :game="NAME"/>
    </NextUp>
  </main>
</template>

<style scoped>
.tries { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-top: 12px; list-style: none; }
.tries .row, .tries .row.now { justify-content: center; padding: 0; }
.pic { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; container-type: size; }
/* As large a square as the room allows */
.frame { position: relative; width: min(280px, 100cqh, 100cqw); aspect-ratio: 1; border: 1px solid var(--border); }
canvas { display: block; width: 100%; height: 100%; }
.waiting { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 8px; text-align: center; font-size: 15px; }
.deck { flex: none; display: grid; align-content: center; min-height: 42px; }
.message.clue.given { color: var(--text); font-weight: 600; }
.cover-end .squares { flex-wrap: nowrap; justify-content: center; }
.cover-end h1, .cover-end .song-card { text-align: center; }
.cover-end .song-card { flex-direction: column; gap: 4px; }
@media (min-width: 700px) and (min-height: 501px) {
  .frame { width: min(340px, 100cqh, 100cqw); }
}
/* Phone on its side: the cover on the left, everything you press on the right */
@media (max-height: 500px) and (min-width: 560px) {
  main.puzzle.cover-game .pic { grid-column: 1; grid-row: 1 / 4; }
  main.puzzle.cover-game .tries { grid-column: 2; grid-row: 1; --row: 36px; }
  main.puzzle.cover-game .deck { grid-column: 2; }
  main.puzzle.cover-game .answer { grid-column: 2; }
}
</style>
