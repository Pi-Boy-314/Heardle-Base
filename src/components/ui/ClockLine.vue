<script setup>
// The top line of every game that is not a puzzle: a clock, a round ("3/8") or a count.
// Props: score (text at left), seconds (the big number or time), best (text at right), share (0-1, the bar),
//        hurry (the last moments; default: 10 seconds or fewer; false when the big number is no clock),
//        race ({ place: 0-1 on the line, said: "2 ahead" }) while you race your best run (race.js).
import { computed } from 'vue';

const props = defineProps({ score: String, seconds: [Number, String], best: String, share: { type: Number, default: 1 }, hurry: { type: Boolean, default: undefined }, race: Object });
const late = computed(() => props.hurry ?? (typeof props.seconds === 'number' && props.seconds <= 10));
</script>

<template>
  <div class="clock" :class="{ hurry: late }">
    <p class="line"><span class="score">{{ score }}<small v-if="race">{{ race.said }}</small></span><b class="left" :role="hurry === false ? undefined : 'timer'">{{ seconds }}</b><span>{{ best }}</span></p>
    <div class="track">
      <div class="drain" aria-hidden="true"><i :style="{ transform: `scaleX(${share})` }"/></div>
      <span v-if="race" class="rival" :style="{ left: `${race.place * 100}%`, transform: `translate(${-race.place * 100}%, -50%)` }" aria-hidden="true"/>
    </div>
  </div>
</template>

<style scoped>
/* How you stand hangs under the score, so the line keeps its height. */
.score { position: relative; }
.score small { position: absolute; left: 0; top: 100%; font-size: 13px; line-height: 1.2; white-space: nowrap; }
/* Your best run: a small mark that rides the bar below the numbers. */
.track { position: relative; }
.rival { position: absolute; top: 50%; width: 4px; height: 18px; background: var(--quiet); outline: 2px solid var(--page); pointer-events: none; }
</style>
