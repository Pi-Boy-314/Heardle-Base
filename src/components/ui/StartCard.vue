<script setup>
// Before a round. Props: name, lines (2-4 short rules), best (text), start (button text), keys (mention number keys),
//    songs (a line saying which songs the round draws from, if the player has chosen).
// Slots: default (options, under the lines), actions (more buttons). Emits: start. Enter starts too.
import { onMounted, onUnmounted } from 'vue';
import { go, view } from '@/nav';
import GhostSpot from '@/components/GhostSpot.vue';

const props = defineProps({ name: String, lines: Array, best: String, start: { type: String, default: 'Start' }, keys: [Boolean, Number], waiting: Boolean, songs: String });
const emit = defineEmits(['start']);
function enter(e) { if (e.key === 'Enter' && document.activeElement === document.body && !props.waiting && !document.querySelector('dialog[open]')) emit('start'); }
onMounted(() => document.addEventListener('keydown', enter));
onUnmounted(() => document.removeEventListener('keydown', enter));
</script>

<template>
  <div class="intro">
    <h1>{{ name }}</h1>
    <p><template v-for="(line, i) in lines" :key="line"><br v-if="i">{{ line }}</template><span v-if="keys" class="keys"><br>Keys 1 to {{ keys > 1 ? keys : 6 }} work too.</span></p>
    <p v-if="best" class="best">{{ best }}</p>
    <p v-if="songs" class="songs"><span>{{ songs }}</span> <button type="button" aria-label="Change in Settings" @click="go('settings')">Change</button></p>
    <slot/>
    <GhostSpot :place="view"/>
  </div>
  <div class="actions">
    <button class="btn go" :disabled="waiting" @click="emit('start')">{{ start }}</button>
    <slot name="actions"/>
    <button class="btn" @click="go('games')">All games</button>
  </div>
</template>

<style scoped>
.songs { display: flex; align-items: center; justify-content: space-between; gap: 12px; overflow-wrap: anywhere; }
.intro .songs { font-size: 15px; line-height: 1.4; color: var(--quiet); }
.songs button { flex: none; min-width: 40px; height: 40px; font-size: 15px; font-weight: 600; color: var(--text); text-decoration: underline; }
</style>
