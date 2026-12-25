<script setup>
// A few true lines about a song (story.js): under today's answer and under a title in Your Songs.
// Hidden when nothing is known. Prop: id, the song.
import { computed } from 'vue';
import { everyVersion } from '@/songs';
import extras from '@/settings/extras.json';
import audio from '@/settings/game-audio.json';
import { story } from '@/story';
import { secret } from '@/pool';
import { go } from '@/nav';

const props = defineProps({ id: { type: String, required: true } });
const told = computed(() => story(props.id, { songs: everyVersion, released: extras.released, albums: extras.albums, mashups: audio.mashups, secret: secret()?.id }));
</script>

<template>
  <div v-if="told" class="story">
    <p v-if="told.released">Released {{ told.released }}</p>
    <p v-if="told.track">Track {{ told.track }} of {{ told.of }} on {{ told.album }}</p>
    <p v-else-if="told.album">On {{ told.album }}</p>
    <p v-if="told.versions.length">Also here: {{ told.versions.join(', ') }}</p>
    <div v-if="told.mixes.length" class="mixes">
      <p>Mixes well with</p>
      <button v-for="mix in told.mixes" :key="mix.file" type="button" @click="go(`shelfmix?m=${mix.file}`)">{{ mix.title }}</button>
    </div>
  </div>
</template>

<style scoped>
.story { display: grid; gap: 4px; font-size: 15px; overflow-wrap: anywhere; }
.mixes { display: flex; flex-wrap: wrap; align-items: center; column-gap: 14px; }
.mixes p { flex-basis: 100%; color: var(--quiet); }
.mixes button { min-height: 44px; font-weight: 600; color: var(--text); text-decoration: underline; text-align: left; }
</style>
