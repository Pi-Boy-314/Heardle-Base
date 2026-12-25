<script setup>
// Release day's small game: five pieces of the new song's opening, to be put back in order. Rules: releaseday.js.
import { computed, onMounted, onUnmounted, ref } from 'vue';
import settings from '@/settings/settings.json';
import { check, CHECKS, mixed, move, PIECES, SECONDS, shareText } from '@/releaseday';
import { opening } from '@/clips';
import { load, RATE, silence, wavUrl } from '@/snip';
import { seeded } from '@/today';
import { shareOrCopy } from '@/share';
import { readSaved, writeSaved } from '@/storage';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps({ song: { type: Object, required: true } });
const emit = defineEmits(['sound']);

const saved = readSaved('firstListen', {});
const mine = saved.id === props.song.id ? saved : {};
const order = ref(mine.order ?? mixed(seeded(`first|${props.song.id}`)));
const checks = ref(mine.checks ?? []);
const solved = computed(() => !!checks.value.at(-1)?.every(Boolean));
const over = computed(() => solved.value || checks.value.length >= CHECKS);
// Once it is over the pieces stand in their right places.
const shown = computed(() => (over.value ? [...Array(PIECES).keys()] : order.value));
const marks = computed(() => checks.value.at(-1));
const fresh = ref(false); // marks belong to the order just checked

const urls = ref([]), failed = ref(false), playing = ref(-1), copied = ref(false), dragged = ref(-1), said = ref('');
const names = 'ABCDE';
const letters = mixed(seeded(`names|${props.song.id}`)); // a piece's letter says nothing about its place
let alive = true;

function save() { writeSaved('firstListen', { id: props.song.id, order: order.value, checks: checks.value }); }
function play(piece) {
  emit('sound');
  if (playing.value === piece) { sound.stop(); playing.value = -1; return; }
  playing.value = piece;
  sound.play(urls.value[piece], { onEnd: () => { playing.value = -1; }, onError: () => { playing.value = -1; } });
}
function put(from, to) {
  if (over.value || to < 0 || to >= PIECES || from === to) return;
  order.value = move(order.value, from, to);
  fresh.value = false;
  said.value = `Piece ${names[letters[order.value[to]]]} is now number ${to + 1}`;
  save();
}
function submit() {
  checks.value = [...checks.value, check(order.value)];
  fresh.value = true;
  const right = checks.value.at(-1).filter(Boolean).length;
  said.value = solved.value ? 'That’s the order' : over.value ? 'Not this time' : `${right} of ${PIECES} in place`;
  save();
}
// Dragging: the row follows the finger by changing places with whichever row is under it.
function grab(e, i) {
  if (over.value) return;
  dragged.value = i;
  e.target.setPointerCapture(e.pointerId);
}
function drag(e) {
  if (dragged.value < 0) return;
  const row = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-place]');
  if (!row) return;
  const to = Number(row.dataset.place);
  if (to !== dragged.value) { put(dragged.value, to); dragged.value = to; }
}
const drop = () => { dragged.value = -1; };
function keys(e, i) {
  const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (!step || over.value) return;
  e.preventDefault();
  const row = e.currentTarget.parentElement, to = i + step;
  put(i, to);
  // The focus goes with the piece.
  requestAnimationFrame(() => row.parentElement.children[to]?.querySelector('.name')?.focus());
}
async function share() {
  copied.value = await shareOrCopy(shareText({ name: settings['heardle-name'], title: props.song.title, checks: checks.value, address: settings['site-url'] }));
}

onMounted(async () => {
  sound.unlock(silence()); // claims the tap that opened the game
  try {
    const all = await load(opening(props.song.id)), size = Math.min(SECONDS * RATE, Math.floor(all.length / PIECES));
    if (!alive) return;
    urls.value = Array.from({ length: PIECES }, (_, i) => wavUrl(all.slice(i * size, (i + 1) * size)));
  } catch {
    failed.value = true;
  }
});
onUnmounted(() => { alive = false; sound.stop(); urls.value.forEach(URL.revokeObjectURL); });
</script>

<template>
  <div class="first">
    <p v-if="failed" role="alert">The sound could not be loaded.</p>
    <template v-else>
      <p>{{ over ? (solved ? 'That’s the order.' : 'Not this time. This is the order.') : 'Hear the pieces and put them in order, first at the top.' }}</p>
      <ol>
        <li v-for="(piece, i) in shown" :key="piece" :data-place="i" :class="{ dragged: dragged === i, done: over }">
          <button class="hear" :disabled="!urls.length" :aria-label="`${playing === piece ? 'Stop' : 'Play'} piece ${names[letters[piece]]}`" @click="play(piece)"><Icon :name="playing === piece ? 'stop' : 'play'"/></button>
          <button class="name" :aria-label="`Piece ${names[letters[piece]]}, number ${i + 1} of ${PIECES}. Arrow keys move it.`"
                  @pointerdown="grab($event, i)" @pointermove="drag" @pointerup="drop" @pointercancel="drop" @keydown="keys($event, i)">
            <span v-if="!over" class="grip" aria-hidden="true">≡</span> {{ names[letters[piece]] }}
            <span v-if="!over && fresh && marks" class="mark" :class="marks[i] ? 'right' : 'wrong'"><Icon :name="marks[i] ? 'tick' : 'cross'"/><span class="sr">{{ marks[i] ? 'right place' : 'wrong place' }}</span></span>
          </button>
          <template v-if="!over">
            <button class="step" :disabled="!i" :aria-label="`Move piece ${names[letters[piece]]} up`" @click="put(i, i - 1)">↑</button>
            <button class="step" :disabled="i === PIECES - 1" :aria-label="`Move piece ${names[letters[piece]]} down`" @click="put(i, i + 1)">↓</button>
          </template>
        </li>
      </ol>
      <p class="sr" aria-live="polite">{{ said }}</p>
      <button v-if="!over" class="btn go" :disabled="!urls.length || (fresh && !!marks)" @click="submit">{{ checks.length ? `Check, ${CHECKS - checks.length} left` : 'Check' }}</button>
      <button v-else class="btn go" @click="share">{{ copied ? 'Copied' : 'Share result' }}</button>
    </template>
  </div>
</template>

<style scoped>
.first { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
ol { display: grid; gap: 8px; list-style: none; margin: 0; padding: 0; }
li { display: flex; gap: 6px; min-width: 0; }
li button { height: 48px; border: 1px solid var(--border); border-radius: 3px; background: var(--filled); color: var(--text); font: inherit; font-weight: 700; }
.hear, .step { flex: none; width: 48px; display: grid; place-items: center; padding: 0; }
.name { flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; padding: 0 12px; cursor: grab; touch-action: none; text-align: left; }
.step:disabled { opacity: .35; }
.done .name { cursor: default; touch-action: auto; }
.dragged .name { border: 2px solid var(--text); }
.grip { color: var(--quiet); }
.mark { display: grid; place-items: center; width: 26px; height: 26px; margin-left: auto; border-radius: 3px; }
.mark.right { background: var(--right); color: var(--on-main); }
.mark.wrong { background: var(--wrong); color: #fff; }
</style>
