<script setup>
// The puzzle: rows for the tries, the time bar, the play button, the search and Skip / Submit.
// Used by the daily puzzle and Backwards.
// Props: times (seconds unlocked per try), tries [{ kind: 'skip'|'wrong'|'right', title }], done, won,
//        playing, heard (seconds), label (screen reader title), notice (a problem to show), hint (added to the status),
//        rowText (a word per row instead of its seconds) and skipLabel (instead of "Skip (+Ns)").
// Slot: bar, in place of the time bar.
// Emits: toggle (play/stop), skip, guess(song).
import { computed, ref, watch } from 'vue';
import music from '@/songs';
import TitleBox from '@/components/ui/TitleBox.vue';
import TimeBar from '@/components/ui/TimeBar.vue';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps({ times: Array, tries: Array, done: Boolean, won: Boolean, playing: Boolean, heard: { type: Number, default: 0 }, label: String, notice: String, hint: String, rowText: Array, skipLabel: String });
const emit = defineEmits(['toggle', 'skip', 'guess']);

const total = computed(() => props.times.at(-1));
const unlocked = computed(() => props.times[Math.min(props.tries.length, props.times.length - 1)]);
const secs = (n) => `${n} second${n === 1 ? '' : 's'}`;
const clock = (s) => `0:${String(Math.floor(s)).padStart(2, '0')}`;
const skipText = computed(() => {
  if (props.skipLabel) return props.skipLabel;
  const n = props.tries.length;
  return n >= props.times.length - 1 ? 'Skip to answer' : `Skip (+${props.times[n + 1] - props.times[n]}s)`;
});

const box = ref(), rejected = ref(false);
const shown = props.tries.length; // rows already there when the page opened do not animate
const status = computed(() => {
  const n = props.tries.length, left = props.times.length - n, last = props.tries[n - 1];
  if (props.done) return { text: props.won ? 'Right.' : 'Not this time.' };
  const tail = left === 1 ? 'Last try.' : `${left} tries left.`;
  if (!n) return { text: 'Listen, then name the song.' };
  return last.kind === 'wrong' ? { cut: `Not ${last.title}`, text: `. ${tail}` } : { text: tail };
});

watch(() => props.tries.length, () => box.value.clear());
</script>

<template>
  <main class="puzzle play-area">
    <h1 class="sr">{{ label }}</h1>
    <ol class="rows" aria-label="Your tries">
      <template v-for="(t, i) in times" :key="i">
        <li v-if="tries[i]" class="row" :class="[tries[i].kind, { new: i >= shown }]">
          <span v-if="tries[i].kind === 'skip'" class="label">Skipped</span>
          <template v-else><Icon :name="tries[i].kind === 'right' ? 'tick' : 'cross'"/><span class="sr">{{ tries[i].kind === 'right' ? 'Right:' : 'Wrong:' }}</span><span class="song">{{ tries[i].title }}</span></template>
        </li>
        <li v-else class="row" :class="i === tries.length && !done ? 'now' : 'unused'" :aria-current="i === tries.length && !done ? 'step' : undefined">
          <span class="label">{{ i === tries.length && !done ? `Try ${i + 1}` : '' }}</span>
          <span class="hint">{{ rowText?.[i] ?? secs(t) }}</span>
        </li>
      </template>
    </ol>
    <slot name="bar"><TimeBar :edges="times.slice(0, -1).map((x) => x / total)" :heard="playing ? heard / total : 0" :ready="unlocked / total"/></slot>
    <div class="player">
      <span>{{ clock(playing ? heard : 0) }}</span>
      <button class="play" :class="{ on: playing }" :aria-label="playing ? 'Stop' : `Play ${secs(unlocked)}`" @click="emit('toggle')"><Icon :name="playing ? 'stop' : 'play'"/></button>
      <span>{{ clock(unlocked) }}</span>
    </div>
    <div class="answer">
      <p class="message" :class="{ bad: notice || rejected, wraps: notice || hint }" aria-live="polite">
        <template v-if="notice">{{ notice }}</template>
        <template v-else-if="rejected">Pick a song from the list.</template>
        <template v-else-if="hint">{{ status.text.replace(/^\. /, '') }} {{ hint }}</template>
        <template v-else><span v-if="status.cut" class="cut">{{ status.cut }}</span><span>{{ status.text }}</span></template>
      </p>
      <div class="slot"><TitleBox ref="box" :songs="music" :disabled="done" @pick="emit('guess', $event)" @miss="rejected = true" @edit="rejected = false"/></div>
      <div class="pair">
        <button class="btn" :disabled="done" @click="box.clear(); emit('skip')">{{ skipText }}</button>
        <button class="btn go" :disabled="done" @click="box.submit()">Submit</button>
      </div>
    </div>
  </main>
</template>
