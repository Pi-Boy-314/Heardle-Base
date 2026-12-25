<script setup>
// The badges on Your Songs. Opening the page counts as having seen the new ones.
import { computed, ref } from 'vue';
import { unseen } from '@/badges';
import { myBadges } from '@/games';
import { dayId } from '@/game';
import { readSaved, writeSaved } from '@/storage';
import { symbol } from '@/symbols';

const list = myBadges(), seen = readSaved('badges', {});
const fresh = unseen(list, seen);
if (fresh.length) writeSaved('badges', { ...seen, ...Object.fromEntries(fresh.map((key) => [key, dayId])) });
const medals = list.map((b) => ({ ...b, drawing: symbol(b.icon) }));
const got = list.filter((b) => b.earned).length;

const open = ref(null);
const told = computed(() => medals.find((b) => b.key === open.value));
const far = (b) => b.earned ? 'Earned' : b.need === 1 ? 'Not yet' : `${b.have} of ${b.need}`;
</script>

<template>
  <section class="part badges" aria-labelledby="badges-title" @keydown.esc="open = null">
    <header><h2 id="badges-title">Badges</h2><span>{{ got }} of {{ medals.length }}</span></header>
    <ul>
      <li v-for="b in medals" :key="b.key">
        <button :class="{ on: b.earned }" :aria-expanded="open === b.key" aria-controls="badge-told" @click="open = open === b.key ? null : b.key">
          <span class="medal"><span class="drawing" aria-hidden="true" v-html="b.drawing"/><em v-if="fresh.includes(b.key)">New</em></span>
          <span class="name">{{ b.name }}</span>
          <span class="sr">{{ b.earned ? ', earned' : ', not yet earned' }}</span>
        </button>
      </li>
    </ul>
    <div id="badge-told" class="told-badge" :class="{ open: told }" role="status">
      <template v-if="told">
        <b>{{ told.name }}</b>
        <span>{{ told.what }}</span>
        <strong>{{ far(told) }}</strong>
      </template>
    </div>
  </section>
</template>

<style scoped>
header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding-bottom: 14px; }
header span { font-size: 15px; font-weight: 600; color: var(--quiet); }
ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 6px; }
button { display: flex; flex-direction: column; align-items: center; gap: 8px; width: 100%; height: 100%; padding: 2px 0; border-radius: 3px; }
.medal { position: relative; display: grid; place-items: center; width: 56px; height: 56px; border-radius: 3px; background: var(--filled); color: var(--quiet); }
.drawing { width: 30px; height: 30px; }
.drawing :deep(svg) { display: block; width: 100%; height: 100%; }
.on .medal { background: var(--right); color: var(--on-main); }
[aria-expanded=true] .medal { outline: 2px solid var(--text); outline-offset: 3px; }
em { position: absolute; top: -6px; right: -12px; padding: 0 5px; background: var(--text); color: var(--page); border-radius: 3px; font-size: 14px; font-style: normal; font-weight: 800; line-height: 20px; }
.name { font-size: 14px; font-weight: 600; line-height: 1.25; text-align: center; color: var(--quiet); text-wrap: balance; }
.on .name { color: var(--text); }
/* Stays in sight while the grid is longer than the screen */
.told-badge.open { position: sticky; bottom: 12px; z-index: 2; display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; margin-top: 16px; padding: 10px 14px; background: var(--filled); border: 1px solid var(--text); border-radius: 3px; }
.told-badge b { font-size: 17px; }
.told-badge span { grid-row: 2; grid-column: 1 / -1; font-size: 15px; color: var(--quiet); }
.told-badge strong { grid-row: 1; grid-column: 2; font-size: 15px; white-space: nowrap; }
@media (min-width: 640px) { ul { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
</style>
