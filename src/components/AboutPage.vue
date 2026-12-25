<script setup>
// About: what this is, where to hear more of the artist, who made it, and what it keeps.
import music from '@/songs';
import settings from '@/settings/settings.json';
import { games } from '@/games';
import { siteUrl } from '@/playtest';
import { go } from '@/nav';
import FeedbackBox from '@/components/FeedbackBox.vue';

const name = settings['heardle-name'];
const maker = settings.maker ?? {};
const many = games.filter((game) => !game.keepsake).length;
const out = { target: '_blank', rel: 'noopener noreferrer' };
</script>

<template>
  <main class="games-screen about-page">
    <h1>About</h1>

    <section class="part">
      <p>A music guessing game with songs by {{ name }}: one puzzle every day, and {{ many - 1 }} more games made from {{ music.length }} {{ music.length === 1 ? 'song' : 'songs' }}.</p>
      <p>It is a fan project. {{ name }} doesn’t run it.</p>
    </section>

    <section v-if="settings.links.length" class="part" aria-labelledby="about-more">
      <h2 id="about-more">Hear more from {{ name }}</h2>
      <ul class="stack">
        <li v-for="link in settings.links" :key="link.url">
          <a class="btn link" :href="link.url" v-bind="out"><b>{{ link.name }}</b><span>{{ link.detail }}</span></a>
        </li>
      </ul>
    </section>

    <section class="part" aria-labelledby="about-made">
      <h2 id="about-made">Made by</h2>
      <p v-if="maker.name"><a v-if="maker.url" :href="maker.url" v-bind="out">{{ maker.name }}</a><template v-else>{{ maker.name }}</template> set up this site.</p>
      <p>Built on the Heardle base by <a href="https://github.com/pi-boy-314" v-bind="out">Pi Boy 314</a>.</p>
      <ul v-if="settings.repo || settings.support" class="stack">
        <li v-if="settings.repo"><a class="btn link" :href="settings.repo" v-bind="out"><b>The code</b><span>On GitHub</span></a></li>
        <li v-if="settings.support"><a class="btn link" :href="settings.support" v-bind="out"><b>Support</b><span>Help keep it going</span></a></li>
      </ul>
      <h3>Thanks to</h3>
      <p><a href="https://github.com/s4pph1r3-dev/Heardle-Base" v-bind="out">Heardle-Base</a> by s4pph1r3-dev, the starting point.</p>
      <p>The original Heardle, which started it all.</p>
    </section>

    <a v-for="other in settings['related-heardles']" :key="other.url" class="btn sister" :href="siteUrl(other.url)">Play {{ other.name.split(' ')[0] }}’s Heardle</a>

    <section class="part" aria-labelledby="about-keeps">
      <h2 id="about-keeps">What this site keeps</h2>
      <p>Your results, best scores and settings stay on this device.</p>
      <p>Ratings and notes you send go to the maker, with no name: just the game, your score and the kind of device.</p>
      <p>No ads, and nothing that tracks you. The font comes from Google, the covers from a music catalogue and the full song after the daily puzzle from YouTube, so they see those requests as they would from any website.</p>
    </section>

    <section class="part note" aria-labelledby="about-say">
      <h2 id="about-say">Tell the maker</h2>
      <FeedbackBox game="The whole site" words/>
    </section>

    <div class="below"><button class="btn" @click="go('games')">All games</button></div>
  </main>
</template>

<style scoped>
p + p, h2 + p { margin-top: 8px; }
h2 + .stack { margin-top: 14px; }
h3 { margin-top: 20px; }
.stack { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
/* A long handle goes under the name on a narrow phone. */
.link { flex-wrap: wrap; justify-content: space-between; column-gap: 12px; row-gap: 0; height: auto; min-height: 48px; padding: 6px 14px; line-height: 1.3; }
.link span { font-size: 15px; font-weight: 400; color: var(--quiet); }
.note :deep(.rating) { margin-top: 12px; text-align: left; }
</style>
