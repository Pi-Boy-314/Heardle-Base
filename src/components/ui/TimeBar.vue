<script setup>
// The time bar, for listening (never a countdown). Props: edges (marks, 0-1), heard (0-1, played), ready (0-1, unlocked).
defineProps({ edges: Array, heard: { type: Number, default: 0 }, ready: { type: Number, default: 0 } });
</script>

<template>
  <div class="time" aria-hidden="true">
    <i class="unlocked" :style="{ transform: `scaleX(${ready})` }"/>
    <i class="played" :style="{ transform: `scaleX(${heard})` }"/>
    <i v-for="x in edges" :key="x" class="mark" :style="{ left: `${x * 100}%` }"/>
  </div>
</template>
