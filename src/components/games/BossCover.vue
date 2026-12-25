<script setup>
// The boss: its album cover as dark tiles that turn over to the bright picture, one for each song named.
// Props: cover (picture), name (album), panes (how many tiles), lit [tile numbers], whole (beaten: no gaps).
import { computed } from 'vue';

const ROWS = 3;
const props = defineProps({ cover: String, name: String, panes: Number, lit: { type: Array, default: () => [] }, whole: Boolean });

/** Three rows; the upper ones take what does not divide evenly. Each tile shows its own piece of the picture. */
const tiles = computed(() => {
  let n = 0;
  return Array.from({ length: ROWS }, (_, row) => {
    const many = Math.floor(props.panes / ROWS) + (row < props.panes % ROWS ? 1 : 0);
    return Array.from({ length: many }, (_, i) => ({
      n: n++,
      piece: {
        backgroundImage: `url("${props.cover}")`,
        backgroundSize: `${many * 100}% ${ROWS * 100}%`,
        backgroundPosition: `${many > 1 ? i / (many - 1) * 100 : 50}% ${row / (ROWS - 1) * 100}%`,
      },
    }));
  });
});
const turned = (n) => props.whole || props.lit.includes(n);
</script>

<template>
  <div class="boss-cover" :class="{ whole }" role="img" :aria-label="`${name}: ${whole ? panes : lit.length} of ${panes} tiles turned`">
    <div v-for="(row, r) in tiles" :key="r" class="line-of">
      <div v-for="t in row" :key="t.n" class="turn" :class="{ on: turned(t.n) }">
        <i class="front"/>
        <i class="back" :style="t.piece"/>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* The largest square that fits where it stands */
.boss-cover { display: flex; flex-direction: column; gap: 4px; width: min(100cqw - 32px, 100cqh, 340px); aspect-ratio: 1; }
.line-of { flex: 1; display: flex; gap: 4px; }
.turn { position: relative; flex: 1; }
.turn i { position: absolute; inset: 0; }
.front { background: var(--filled); border: 1px solid var(--border); border-radius: 3px; }
/* The picture's piece opens out over its dark tile */
.back { transform: scaleX(0); transition: transform .4s; }
.on .back { transform: none; }
.whole, .whole .line-of { gap: 0; }
</style>
