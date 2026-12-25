<script setup>
// Statistics. The result page shows today's song. The Stats dialog passes `at`, the page it was opened on, and gets every game.
import AllStats from '@/components/AllStats.vue';
import DailyStats from '@/components/DailyStats.vue';

defineProps({ at: String });
</script>

<template>
  <AllStats v-if="at !== undefined" :at="at"/>
  <DailyStats v-else/>
</template>
