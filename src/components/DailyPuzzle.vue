<script setup>
// Today's puzzle. The saved data and the clip player are as they always were; PuzzleBoard draws it.
import { computed, onMounted, onUnmounted, ref } from 'vue';
import settings from '@/settings/settings.json';
import audioNames from '@/settings/audio.json';
import { LocalAudioPlayer } from '@/players/LocalAudioPlayer';
import { currentGameState, SelectedMusic } from '@/game';
import { label } from '@/search';
import { countAnswer } from '@/misses';
import { go, view } from '@/nav';
import PuzzleBoard from '@/components/ui/PuzzleBoard.vue';

const game = currentGameState;
const tries = computed(() => game.value.guessed.map((g) => ({
  kind: g.isCorrect ? 'right' : g.name === 'Skipped' ? 'skip' : 'wrong',
  title: g['equal-to']?.title ?? g.name,
})));
const won = computed(() => !!game.value.guessed.at(-1)?.isCorrect);
const playing = ref(false), heard = ref(0), notice = ref('');
let player, frame = 0, done;

function stop() {
  cancelAnimationFrame(frame);
  playing.value = false;
  heard.value = 0;
  player.StopMusic();
}
function toggle() {
  if (playing.value) return stop();
  notice.value = '';
  playing.value = true;
  const tick = () => {
    player.GetCurrentMusicTime((ms) => { if (playing.value) heard.value = ms / 1000; });
    frame = requestAnimationFrame(tick);
  };
  player.PlayMusic(settings.times[Math.min(game.value.guess, settings.times.length - 1)], null, stop);
  tick();
}

function add(entry) {
  if (game.value.isFinished) return;
  stop();
  notice.value = '';
  game.value.guessed.push(entry);
  if (!entry.isCorrect) game.value.guess += 1;
  game.value.isFinished = entry.isCorrect || game.value.guess >= settings['guess-number'];
  if (game.value.isFinished) countAnswer(SelectedMusic.id, entry.isCorrect); // Songs You Miss
  // A moment to see the last row before the answer's own page.
  if (game.value.isFinished) done = setTimeout(() => { if (view.value === 'daily') go(); }, 900);
}
const skip = () => add({ name: 'Skipped', 'equal-to': undefined, isCorrect: false });
function guess(song) {
  if (game.value.guessed.some((g) => g['equal-to']?.id === song.id)) return (notice.value = 'You already tried that one.');
  add({ name: label(song), 'equal-to': song, isCorrect: song.id === SelectedMusic.id });
}

const hidden = () => { if (document.hidden && playing.value) stop(); };
onMounted(() => {
  player = new LocalAudioPlayer(`/audio/${audioNames[SelectedMusic.id]}.m4a`);
  player.onMediaKey = toggle;
  player.onError = () => {
    // Ignore trouble while preloading; pressing play tries again and reports it.
    if (!playing.value) return;
    stop();
    notice.value = "The clip didn't load. Check your connection, then press play to try again.";
  };
  document.addEventListener('visibilitychange', hidden);
});
onUnmounted(() => {
  clearTimeout(done);
  cancelAnimationFrame(frame);
  document.removeEventListener('visibilitychange', hidden);
  player.Destroy();
});
</script>

<template>
  <PuzzleBoard label="Today’s song" :times="settings.times" :tries="tries" :done="game.isFinished" :won="won"
               :playing="playing" :heard="heard" :notice="notice" @toggle="toggle" @skip="skip" @guess="guess"/>
</template>
