<script>
import { ref } from 'vue';
import { readSaved, writeSaved } from '@/storage';
import { toggleHeart } from '@/mashup';
import { keep, send } from '@/feedback';

const read = () => { const list = readSaved('mashupHearts', []); return Array.isArray(list) ? list : []; };
/** The loved pairs, shared by every button on the page. */
export const hearts = ref(read());
export const readHearts = () => (hearts.value = read());
/** On the test site a heart is also a vote for Our picks: it lands with the other notes. */
export function vote(file, titles, loved) {
  if (import.meta.env.MODE !== 'playtest') return;
  keep({ id: `mash-${file}`, game: 'Mashup picks', felt: [loved ? 'Pick' : 'Not a pick'], text: titles.join(' + '), score: file });
  send();
}
</script>

<script setup>
// Heart and share for one mashup, side by side. Props: file, titles (its two songs), own (the player
// put them together), word (share is a word rather than a symbol).
// Emits: used, when either is tapped.
import { computed, ref, watch } from 'vue';
import settings from '@/settings/settings.json';
import { mixText } from '@/mashup';
import { shareOrCopy } from '@/share';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps({ file: String, titles: Array, own: Boolean, word: Boolean });
const emit = defineEmits(['used']);
const copied = ref(false);
let timer;
readHearts();
const loved = computed(() => hearts.value.includes(props.file));
watch(() => props.file, () => (copied.value = false));

function love() {
  emit('used');
  const list = toggleHeart(read(), props.file);
  writeSaved('mashupHearts', list);
  hearts.value = list;
  vote(props.file, props.titles, list.includes(props.file));
}
async function share() {
  emit('used');
  const site = import.meta.env.MODE === 'production' ? settings['site-url'] : `${location.origin}/`;
  copied.value = await shareOrCopy(mixText(props.titles, site, props.file, props.own));
  clearTimeout(timer);
  if (copied.value) timer = setTimeout(() => (copied.value = false), 2000);
}
</script>

<template>
  <button class="btn mix-btn love" :aria-pressed="loved" aria-label="Love this mashup" @click="love"><Icon :name="loved ? 'loved' : 'heart'"/></button>
  <button v-if="word" class="btn mix-word" @click="share">{{ copied ? 'Copied' : 'Share' }}</button>
  <button v-else class="btn mix-btn" :aria-label="copied ? 'Copied' : 'Share this mashup'" @click="share"><Icon :name="copied ? 'tick' : 'share'"/></button>
  <span class="sr" role="status">{{ copied ? 'Copied' : '' }}</span>
</template>
