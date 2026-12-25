<script setup>
// Small drawings for buttons and answers. Props: name ('play' | 'stop' | 'tick' | 'cross' | 'flag' | 'share' | 'heart' | 'loved').
defineProps({ name: String });
</script>

<template>
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path v-if="name === 'play'" d="M8 5l12 7-12 7z" fill="currentColor"/>
    <path v-else-if="name === 'stop'" d="M6 6h12v12H6z" fill="currentColor"/>
    <path v-else-if="name === 'tick'" d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3"/>
    <path v-else-if="name === 'flag'" d="M6 22V3.500h12.500L15.500 8.500l3 5H6" fill="none" stroke="currentColor" stroke-width="2"/>
    <path v-else-if="name === 'share'" d="M12 15V3M7 8l5-5 5 5M7 12H5v9h14v-9h-2" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <path v-else-if="name === 'heart' || name === 'loved'" d="M12 20.5C5 15.500 2.500 12 2.500 8.500a5 5 0 019.500-2.200 5 5 0 019.500 2.200c0 3.500-2.500 7-9.500 12z" :fill="name === 'loved' ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2.2"/>
    <path v-else d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3"/>
  </svg>
</template>
