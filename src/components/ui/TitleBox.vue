<script setup>
// Type a song title. The field never moves; arrows walk the matches and Enter takes one.
// Props: songs, race, disabled, hint (what the empty box says), marks [{ label, kind: 'right'|'wrong' }] (shown in place of the matches).
//   Normal (a puzzle): the list opens above. Taking a match fills the field; Enter again, or submit(), sends it.
//                      A title typed out in full is sent at once.
//   race:              the list sits below, the first match is always marked and Enter answers with it. Slot: a button beside the field.
// Emits: pick(song), miss (the text is no song), edit (the text changed or a match was taken). Exposes: submit(), clear().
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { exact, matches } from '@/search';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps({ songs: Array, race: Boolean, disabled: Boolean, marks: Array, hint: { type: String, default: (p) => p.race || p.race === '' ? 'Type the title' : 'Search for the song' } });
const emit = defineEmits(['pick', 'miss', 'edit']);

const finder = ref(), input = ref(), list = ref();
const text = ref(''), open = ref(false), active = ref(-1), shaking = ref(false), height = ref(336);
let chosen = null;
const found = computed(() => matches(props.songs, text.value, props.race ? 5 : 30));
const shown = computed(() => props.race ? !props.marks : open.value && !!text.value.trim());
/** A finger, not a mouse: the keyboard covers half the page. */
const touch = () => matchMedia('(pointer: coarse)').matches;

// As tall as the window, or what the phone's keyboard leaves of it, allows.
function fit() {
  if (props.race || !input.value) return;
  const top = window.visualViewport?.offsetTop ?? 0;
  height.value = Math.max(104, Math.min(336, input.value.getBoundingClientRect().top - top - 10));
}
function mark(i) {
  active.value = i;
  nextTick(() => list.value?.children[i]?.scrollIntoView({ block: 'nearest' }));
}
function close() { open.value = false; active.value = -1; }
function clear() { text.value = ''; chosen = null; close(); if (props.race) active.value = 0; }
function typed() {
  chosen = null;
  open.value = true;
  active.value = props.race ? 0 : -1;
  emit('edit');
  nextTick(() => { if (list.value) list.value.scrollTop = 0; fit(); });
}
function take(song) {
  if (!song) return;
  if (props.race) return emit('pick', song);
  chosen = song;
  text.value = song.title;
  close();
  emit('edit');
}
function submit() {
  if (props.disabled || !text.value.trim()) return;
  const song = chosen && text.value === chosen.title ? chosen : exact(props.songs, text.value);
  if (song) { emit('pick', song); if (touch()) input.value.blur(); return; }
  emit('miss');
  shaking.value = false;
  requestAnimationFrame(() => (shaking.value = true));
}
function key(e) {
  const n = found.value.length, listed = shown.value && n;
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) {
    e.preventDefault();
    if (!shown.value) { open.value = true; fit(); }
    mark(e.key === 'ArrowDown' ? (active.value + 1) % n : (active.value <= 0 ? n : active.value) - 1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (props.race) return take(found.value[Math.max(0, active.value)]);
    // While the list is open Enter first takes the marked song, unless the whole title is already typed.
    if (listed) {
      const same = active.value < 0 ? exact(found.value, text.value) : null;
      take(same ?? found.value[Math.max(0, active.value)]);
      if (!same) return;
    }
    submit();
  } else if (e.key === 'Escape' && !props.race) { e.preventDefault(); close(); input.value.blur(); }
}
function click(song) { take(song); if (!props.race && touch()) input.value.blur(); }
function focus() { if (!props.race && text.value && !(chosen && text.value === chosen.title)) { open.value = true; fit(); } }
function focusOut(e) { if (!finder.value.contains(e.relatedTarget)) close(); }
// Keeps the field focused, so the phone's keyboard stays open.
function hold(e) { if (e.target !== input.value) e.preventDefault(); }
function enterAnywhere(e) { if (e.key === 'Enter' && chosen && document.activeElement === document.body) submit(); }
const resize = () => { if (document.activeElement === input.value) fit(); };

watch(() => props.marks, (marks) => { if (marks) clear(); });
onMounted(() => {
  document.addEventListener('keydown', enterAnywhere);
  window.visualViewport?.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('scroll', resize);
  addEventListener('resize', resize);
  if (props.race) { active.value = 0; input.value.focus({ preventScroll: true }); }
});
onUnmounted(() => {
  document.removeEventListener('keydown', enterAnywhere);
  window.visualViewport?.removeEventListener('resize', resize);
  window.visualViewport?.removeEventListener('scroll', resize);
  removeEventListener('resize', resize);
});
defineExpose({ submit, clear });
</script>

<template>
  <div ref="finder" class="finder" :class="{ race }" @focusout="focusOut" @mousedown="race && hold($event)">
    <div class="field" :class="{ shake: shaking }" @animationend="shaking = false">
      <input ref="input" v-model="text" type="text" role="combobox" :aria-label="hint"
             aria-autocomplete="list" aria-controls="matches" :aria-expanded="shown && found.length > 0"
             :aria-activedescendant="shown && active >= 0 && found.length ? `match-${active}` : undefined"
             :placeholder="hint" autocomplete="off" autocorrect="off" autocapitalize="off"
             spellcheck="false" enterkeyhint="go" :disabled="disabled" @input="typed" @keydown="key" @focus="focus">
      <slot/>
    </div>
    <ul v-show="shown || marks" id="matches" ref="list" role="listbox" aria-label="Songs" :style="race ? undefined : { maxHeight: height + 'px' }">
      <template v-if="marks">
        <li v-for="m in marks" :key="m.kind" :class="m.kind"><span class="text">{{ m.label }}</span><Icon :name="m.kind === 'right' ? 'tick' : 'cross'"/><span class="sr">{{ m.kind === 'right' ? 'Right answer' : 'Your answer, wrong' }}</span></li>
      </template>
      <template v-else>
        <li v-for="(song, i) in found" :id="`match-${i}`" :key="song.id" role="option" :aria-selected="i === active" data-song
            @mousedown.prevent @click="click(song)"><b class="text">{{ song.title }}</b><span v-if="!race" class="from">{{ song.album }}</span></li>
        <li v-if="!found.length && text.trim()" class="none">Nothing matches.</li>
      </template>
    </ul>
  </div>
</template>
