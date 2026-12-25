<script setup>
// A small ghost hides somewhere on the site each day. This page gives the clue, and keeps the count.
import { computed, onMounted, onUnmounted, ref } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import { note } from '@/playtest';
import { shareOrCopy } from '@/share';
import { go } from '@/nav';
import { afterNoon, clearer } from '@/ghost';
import { hider } from '@/hider';
import GhostSpot, { broken, hear, hiding, hunt, hush, mashup, playing } from '@/components/GhostSpot.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import NextUp from '@/components/NextUp.vue';

const NAME = hider.name;
const { place, names } = hiding();
const songs = computed(() => mashup?.ids.map((id) => music.find((s) => s.id === id)).filter(Boolean) ?? []);
const later = ref(afterNoon(new Date())), copied = ref(false);
const timer = setInterval(() => (later.value = afterNoon(new Date())), 30000);

async function share() {
  copied.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ${NAME}\nI found today's ${hider.one} ${hider.emoji} (${hunt.total} so far)\n${settings['site-url']}`);
}
onMounted(() => { if (hunt.found) note(NAME, { result: 'found it' }); });
onUnmounted(() => { clearInterval(timer); hush(); });
</script>

<template>
  <main class="result ghost-hunt">
    <div class="answer-card">
      <h1>{{ hunt.found ? 'You found it' : NAME }}</h1>
      <div class="big" :class="{ hidden: !hunt.found }" role="img" :aria-label="`Today’s ${hider.one}${hunt.found ? '' : ', not found yet'}`"><GhostSpot art/></div>
      <div v-if="!hunt.found">
        <h2>Today’s clue</h2>
        <p class="clue">{{ place.clue }}</p>
        <p v-if="later" class="clue second">{{ clearer(place, names) }}</p>
        <p v-else class="when">A clearer clue appears at noon.</p>
      </div>
      <p class="count"><b>{{ hunt.total }}</b> {{ hunt.total === 1 ? hider.one : hider.many }} found</p>
      <template v-if="hunt.found">
        <div v-if="songs.length">
          <h2>Mashup of the day</h2>
          <ul class="two">
            <li v-for="song in songs" :key="song.id">
              <img v-if="song.art" :src="song.art.replace(/\/\d+x\d+-/, '/500x500-')" :alt="`Cover of ${song.album}`" width="140" height="140">
              <b>{{ song.title }}</b>
            </li>
          </ul>
        </div>
        <p v-if="broken" class="problem" role="alert">The clip didn't load. Press play to try again.</p>
        <button v-if="songs.length" class="btn go" @click="playing ? hush() : hear()">{{ playing ? 'Stop' : 'Play the mashup' }}</button>
        <button class="btn" :class="{ go: !songs.length }" @click="share">{{ copied ? 'Copied' : 'Share result' }}</button>
      </template>
    </div>
    <p class="part">A new one hides tomorrow.</p>
    <NextUp v-if="hunt.found"><FeedbackBox :game="NAME"/></NextUp>
    <button v-else class="btn" @click="go('games')">All games</button>
  </main>
</template>

<style scoped>
.big { align-self: center; }
.big :deep(.ghost-art) { width: 102px; height: 132px; }
.hidden :deep(.body) { fill: none; stroke: var(--text); stroke-width: .8; stroke-dasharray: 2 2; opacity: .5; }
.hidden :deep(.eyes) { display: none; }
.clue { margin-top: 8px; font-size: 17px; font-weight: 600; }
.second { padding-top: 8px; border-top: 1px solid var(--border); }
.when { margin-top: 8px; font-size: 15px; color: var(--quiet); }
.count { display: flex; align-items: baseline; gap: 8px; font-size: 20px; font-weight: 700; }
.count b { font-size: 44px; font-weight: 800; line-height: 1.1; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
.two li { min-width: 0; font-size: 15px; line-height: 1.3; overflow-wrap: anywhere; }
.two img { display: block; width: 100%; max-width: 180px; height: auto; aspect-ratio: 1; object-fit: cover; margin-bottom: 8px; border: 1px solid var(--border); border-radius: 3px; }
</style>
