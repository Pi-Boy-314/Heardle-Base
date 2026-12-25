<script setup>
// How was it? A tap or two, and words if the player likes.
// Props: game (name), score (how the round went; otherwise its last note), keepsake (a page, not a game), words (only the text box).
import { computed, nextTick, onUnmounted, ref } from 'vue';
import { keep, send } from '@/feedback';
import { lastResult } from '@/playtest';
import { prefs } from '@/prefs';

const props = defineProps({ game: String, score: String, keepsake: Boolean, words: Boolean });
// Settings can turn the question off after rounds. Help, About and the Games page keep it.
const shown = prefs().rate || props.words || props.game === 'The whole site';
const answers = props.words ? [] : props.keepsake ? ['Love it', 'It’s okay', 'Not for me'] : ['Too easy', 'About right', 'Too hard', 'Fun', 'Unfair', 'Boring'];
const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
const felt = ref([]), text = ref(''), writing = ref(props.words), state = ref(''), box = ref(null);
const title = computed(() => ({ sending: 'Sending', sent: 'Thank you. It’s sent.', saved: 'Saved. It goes out when you’re online again.' })[state.value]
  ?? (felt.value.length ? 'Noted. Want to say more?' : props.words ? '' : 'How was it?'));

const entry = (words) => ({ id, game: props.game, felt: felt.value, text: words, score: props.score ?? lastResult(props.game) });
// Only one of these can be true. The rest combine: fun, but too easy.
const scale = props.keepsake ? answers : answers.slice(0, 3);
function rate(answer) {
  const on = felt.value.includes(answer);
  felt.value = [...felt.value.filter((f) => f !== answer && !(scale.includes(f) && scale.includes(answer))), ...(on ? [] : [answer])];
  keep(entry(''));
}
async function write() {
  writing.value = true;
  await nextTick();
  box.value.focus();
}
async function submit() {
  state.value = 'sending';
  keep(entry(text.value));
  state.value = await send() ? 'sent' : 'saved';
}
onUnmounted(() => send()); // taps go out when the player moves on
</script>

<template>
  <div v-if="shown" class="rating">
    <p v-if="title" role="status">{{ title }}</p>
    <template v-if="!state">
      <div v-if="answers.length" class="felt">
        <button v-for="answer in answers" :key="answer" class="btn" :class="{ chosen: felt.includes(answer) }" :aria-pressed="felt.includes(answer)" @click="rate(answer)">{{ answer }}</button>
      </div>
      <button v-if="!writing" class="btn write" @click="write">Write a note</button>
      <form v-else @submit.prevent="submit">
        <textarea ref="box" v-model="text" rows="3" maxlength="1000" @keydown.stop :aria-label="`Your note about ${game}`" placeholder="An idea, a wish, or something that broke"></textarea>
        <button class="btn" :disabled="!text.trim()">Send</button>
        <small>No name attached. Please leave out anything private.</small>
      </form>
    </template>
  </div>
</template>
