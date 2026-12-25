<script>
// The hidden ghost of Ghost Hunt, and what every copy of it shares.
import { reactive, ref } from 'vue';
import audio from '@/settings/game-audio.json';
import { dayId, SelectedMusic } from '@/game';
import { special } from '@/clips';
import { dealt, seeded } from '@/today';
import { readSaved, writeSaved } from '@/storage';
import { games } from '@/games';
import { find, placeOn, placesFor, read } from '@/ghost';
import { hider } from '@/hider';
import { can } from '@/needs';
import { catalogue } from '@/catalogue';
import { volume } from '@/prefs';

const names = () => Object.fromEntries(games.map((g) => [g.key, g.name]));
export const hunt = reactive(read(readSaved('ghost', null), dayId));
let chosen;
/** Today's hiding place. (Worked out on first use: games.js and this file meet in a circle.) */
export const hiding = () => (chosen ??= { place: placeOn(dayId, placesFor(names()), seeded), names: names() });

// The mashup of the day: never one with today's daily song in it.
const clean = (audio.mashups ?? []).filter((m) => !m.ids.includes(SelectedMusic.id));
export const mashup = clean.length ? dealt(clean, 'ghost-mashup', dayId) : null;
const clip = new Audio();
clip.volume = volume();
export const playing = ref(false), broken = ref(false);
clip.onplay = () => (playing.value = true);
clip.onpause = clip.onended = () => (playing.value = false);
/** Call straight from a tap, so iPhones allow it. */
export function hear() {
  if (!mashup) return;
  broken.value = false;
  if (!clip.getAttribute('src')) clip.src = special(mashup.file);
  clip.currentTime = 0;
  clip.play().catch((e) => { if (e?.name !== 'AbortError') { broken.value = true; clip.removeAttribute('src'); } });
}
export const hush = () => clip.pause();
document.addEventListener('visibilitychange', () => { if (document.hidden) clip.pause(); });
</script>

<script setup>
// <GhostSpot place="..."/> shows the ghost only if it hides there today. <GhostSpot art/> is just the drawing.
// Props: place, art, closed (eyes shut).
import { computed, onUnmounted, ref } from 'vue';
import { go } from '@/nav';
import PopUp from '@/components/ui/PopUp.vue';
import { finish } from '@/stats';

const props = defineProps({ place: String, art: Boolean, closed: Boolean });
// Never during play, nor over a puzzle that is not finished (Stats and Help can open there).
const here = !props.art && can('ghost', catalogue) && hiding().place.key === props.place && !document.querySelector('.play-area');
const spot = ref(), awake = ref(false), box = ref(false);
const asleep = computed(() => hunt.found && !awake.value);
let timer;

function wake() {
  if (hunt.found) return;
  Object.assign(hunt, find(readSaved('ghost', null), dayId));
  writeSaved('ghost', { ...hunt });
  finish('ghost');
  awake.value = true;
  timer = setTimeout(() => (box.value = true), 1100); // after its happy float
}
function rest() {
  box.value = awake.value = false;
}
function listen() {
  hear();
  spot.value.closest('dialog')?.close(); // from Stats or Help, shut that too
  rest();
  go('ghost');
}
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <svg v-if="art" class="ghost-art" :class="{ closed }" viewBox="0 0 34 44" aria-hidden="true">
    <path class="body" d="M3 42V17C3 8.7 9.3 3 17 3s14 5.7 14 14v25l-4.7-4-4.7 4-4.6-4-4.7 4-4.6-4Z"/>
    <g v-if="closed" class="shut"><path d="M9 18q3 3 6 0M19 18q3 3 6 0"/></g>
    <g v-else class="eyes"><ellipse cx="12" cy="18" rx="2.6" ry="3.8"/><ellipse cx="22" cy="18" rx="2.6" ry="3.8"/></g>
  </svg>
  <div v-else-if="here" ref="spot" class="ghost-spot" :class="[`at-${place}`, { start: hiding().place.game, asleep, awake }]">
    <component :is="hunt.found ? 'span' : 'button'" class="touch" :aria-label="hunt.found ? undefined : `A ${hider.one}!`" :aria-hidden="hunt.found || undefined" @click="wake">
      <span class="peek"><GhostSpot art :closed="asleep"/></span>
    </component>
    <Teleport to="body">
      <PopUp v-if="box" title="You found it!" @close="rest">
        <p class="lead">{{ hider.one[0].toUpperCase() + hider.one.slice(1) }} {{ hunt.total }}</p>
        <button v-if="mashup" class="btn go ghost-hear" @click="listen">Hear the mashup of the day</button>
      </PopUp>
    </Teleport>
  </div>
</template>

<style>
/* The ghost leans on whatever holds it, without taking any room. */
:not(dialog):has(> .ghost-spot) { position: relative; }
.ghost-hear { width: 100%; white-space: normal; }

.ghost-art { display: block; width: 34px; height: 44px; overflow: visible; }
.ghost-art .body { fill: #fff8e6; stroke: var(--outline); stroke-width: 1.6; stroke-linejoin: round; }
.ghost-art .eyes { fill: #121212; transform-box: fill-box; transform-origin: center; animation: ghost-blink 5s infinite; }
.ghost-art .shut { fill: none; stroke: #121212; stroke-width: 1.6; stroke-linecap: round; }
@keyframes ghost-blink { 0%, 93%, 100% { transform: none; } 96% { transform: scaleY(.1); } }

.ghost-spot { position: absolute; z-index: 3; width: 44px; height: 44px; line-height: 0; }
.ghost-spot .touch { position: relative; display: block; width: 100%; height: 100%; padding: 0; }
.ghost-spot .peek { position: absolute; left: 5px; bottom: 0; width: 34px; height: 34px; overflow: hidden; }
.ghost-spot .peek .ghost-art { animation: ghost-bob 3s ease-in-out infinite; }
@keyframes ghost-bob { 50% { transform: translateY(2px); } }
.ghost-spot.asleep { pointer-events: none; opacity: .45; }
.ghost-spot.asleep .ghost-art { animation: none; }
.ghost-spot.awake { pointer-events: none; }
.ghost-spot.awake .peek { overflow: visible; }
.ghost-spot.awake .peek .ghost-art { animation: ghost-float 1.1s ease-in-out; }
@keyframes ghost-float { 30% { transform: translateY(-14px) rotate(-10deg); } 60% { transform: translateY(-8px) rotate(10deg); } 80% { transform: translateY(-12px) rotate(-4deg); } }

/* Before a game: beside its name */
.ghost-spot.start { right: 0; top: -4px; }
/* Games: beside the first heading */
.ghost-spot.at-games { right: 8px; bottom: 0; }
/* Stats: hanging from the top of the dialog */
.ghost-spot.at-stats { left: 50%; top: 0; }
.ghost-spot.at-stats .peek { top: 0; bottom: auto; transform: rotate(180deg); }
/* Help: peeking up at the very end */
.ghost-end { position: relative; height: 0; }
.ghost-spot.at-help { right: 4px; top: 0; }
/* Your Songs: beside the title */
.ghost-spot.at-songs { right: 0; top: -6px; }
/* The answer's page: over the cover's top edge */
.ghost-spot.at-result { left: 72px; bottom: calc(100% - 4px); }
</style>
