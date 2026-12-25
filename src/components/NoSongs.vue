<script setup>
// What a new site shows until it has songs.
import settings from '@/settings/settings.json';

const name = settings['heardle-name'];
</script>

<template>
  <main class="empty">
    <h1>{{ name }} Heardle</h1>
    <p>No songs yet. Run <code>npm run new-artist</code>.</p>
  </main>
</template>

<style scoped>
.empty { padding-top: 18vh; text-align: center; }
p { margin-top: 12px; }
code { white-space: nowrap; font-weight: 700; }
</style>
