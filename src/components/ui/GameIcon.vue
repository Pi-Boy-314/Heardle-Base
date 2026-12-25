<script setup>
// A game's symbol on its square. Props: game (its key in games.js).
import { computed } from 'vue';
import { symbol } from '@/symbols';
import { games } from '@/games';

const props = defineProps({ game: String });
const drawing = computed(() => symbol(games.find((g) => g.key === props.game)?.symbol ?? props.game));
</script>

<template>
  <span class="tile-icon" aria-hidden="true" v-html="drawing"/>
</template>
