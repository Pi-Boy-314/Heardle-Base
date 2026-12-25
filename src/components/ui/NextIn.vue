<script setup>
// "Next song in 3", after a miss. Props: seconds (left to wait).
defineProps({ seconds: Number });
</script>

<template>
  <p class="count" aria-live="assertive"><span>Next song in</span> <b>{{ Math.ceil(seconds) }}</b></p>
</template>
