<script setup>
// The two covers of a mashup, one lapping over the other. Props: ids, big (ask for the sharp picture).
// Width: whatever it is given; it is as tall as two thirds of that.
import music from '@/songs';

defineProps({ ids: Array, big: Boolean });
const byId = new Map(music.map((s) => [s.id, s]));
const art = (id, big) => big ? byId.get(id).art.replace(/\/\d+x\d+-/, '/500x500-') : byId.get(id).art;
</script>

<template>
  <span class="covers" aria-hidden="true"><img v-for="id in ids" :key="id" :src="art(id, big)" alt=""></span>
</template>

<style scoped>
.covers { display: block; position: relative; flex: none; aspect-ratio: 3 / 2; }
.covers img { position: absolute; top: 0; width: 60%; aspect-ratio: 1; object-fit: cover; border: 1px solid var(--border); border-radius: 3px; }
.covers img:first-child { left: 0; }
.covers img + img { right: 0; top: auto; bottom: 0; }
</style>
