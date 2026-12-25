<script setup>
// All the games, the friend's Heardle, and a word about the whole site.
import settings from '@/settings/settings.json';
import { games, groups } from '@/games';
import { siteUrl } from '@/playtest';
import { go } from '@/nav';
import GameList from '@/components/GameList.vue';
import MixToday from '@/components/MixToday.vue';
import { can } from '@/needs';
import { catalogue } from '@/catalogue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import GhostSpot from '@/components/GhostSpot.vue';
import ReleaseDay from '@/components/ReleaseDay.vue';

// Each game of the day that is done turns a square green.
const today = games.filter((g) => g.daily || g.weekly), done = today.map((g) => g.finished()), all = done.every(Boolean);
// A small catalogue can leave a group with no games.
const shown = Object.entries(groups).filter(([key]) => games.some((g) => g.group === key));
</script>

<template>
  <main class="games-screen">
    <h1>Games</h1>
    <ReleaseDay/>
    <div class="today">
      <h2>Today</h2>
      <p class="boxes" aria-hidden="true"><i v-for="(on, i) in done" :key="i" :class="{ on }"/></p>
      <span>{{ all ? 'All done' : `${done.filter(Boolean).length} of ${done.length}` }}</span>
    </div>
    <GameList :list="today"/>
    <MixToday v-if="can('mixday', catalogue)"/>
    <template v-for="([key, name], i) in shown" :key="key">
      <h2 class="group">{{ name }}<GhostSpot v-if="!i" place="games"/></h2>
      <GameList :list="games.filter((g) => g.group === key)"/>
    </template>
    <h2 class="group">Yours</h2>
    <GameList :list="games.filter((g) => g.keepsake)"/>
    <div class="below">
      <a v-for="other in settings['related-heardles']" :key="other.url" class="btn" :href="siteUrl(other.url)">Play {{ other.name.split(' ')[0] }}’s Heardle</a>
      <FeedbackBox game="The whole site" keepsake/>
      <button class="btn" @click="go('about')">About this site</button>
    </div>
  </main>
</template>

<style scoped>
.out-today { border-bottom: 1px solid var(--border); padding-bottom: 20px; }
.today { display: flex; align-items: center; gap: 14px; margin-bottom: -12px; }
.today span { margin-left: auto; font-size: 15px; font-weight: 600; color: var(--quiet); }
.boxes { display: flex; gap: 4px; }
.boxes i { width: 16px; height: 16px; border: 1px solid var(--border); border-radius: 3px; }
.boxes i.on { background: var(--right); border-color: var(--right); }
.group { position: relative; margin-bottom: -16px; border-top: 1px solid var(--border); padding-top: 20px; }
</style>
