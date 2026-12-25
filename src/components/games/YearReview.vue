<script setup>
// A small present in December and January: the year that is ending, from what this phone saved. Facts: year.js.
import { computed, ref } from 'vue';
import YearPicture from '@/components/games/YearPicture.vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import { review, reviewYear, often, praise, shareText, SHORT } from '@/year';
import { secret } from '@/pool';
import { readSaved } from '@/storage';
import { shareOrCopy } from '@/share';
import { go } from '@/nav';
import { hider } from '@/hider';
import FeedbackBox from '@/components/FeedbackBox.vue';

const NAME = 'Year in Review';
const FEW = 5; // first-try songs shown before asking for the rest

const year = reviewYear();
const first = (name) => name?.split(' ')[0];
const friend = settings['related-heardles']?.[0]?.name.replace(' Heardle', '');
const saved = Object.fromEntries(['userStats', 'named', 'albumBests', 'ghost', 'rapidBest', 'rapidHardBest', 'versionsBest', 'duelBest',
  'timelineBest', 'blipBest', 'oddoneBest', 'mashupBest', 'dropBest'].map((key) => [key, readSaved(key, null)]));
const facts = year && review(saved, {
  year, songs: music, tries: settings['guess-number'], secret: secret()?.id,
  dayOne: new Date(settings['start-date']).toLocaleDateString('en-CA', { timeZone: settings.timezone }),
  hidden: hider.many[0].toUpperCase() + hider.many.slice(1),
  duel: friend && `${first(settings['heardle-name'])} or ${first(friend)}?`,
});

const short = facts && facts.played < SHORT;
const numbers = facts ? [
  facts.played && [facts.played, facts.played === 1 ? 'Puzzle' : 'Puzzles'],
  facts.played && [facts.solved, 'Solved'],
  facts.streak > 1 && [facts.streak, 'Best streak'],
  facts.named && [facts.named, `of ${facts.songs} named`],
].filter(Boolean) : [];
const most = facts ? Math.max(...facts.spread, 1) : 1;
const all = ref(false);
const firsts = computed(() => all.value ? facts.firsts : facts.firsts.slice(0, FEW));
const art = (song) => song.art?.replace(/\/\d+x\d+-/, '/250x250-');

const copied = ref(false);
async function share() {
  copied.value = await shareOrCopy(shareText(facts, settings['heardle-name'], settings['site-url']));
}
</script>

<template>
  <main class="result">

    <div v-if="!year" class="answer-card">
      <h1>{{ NAME }}</h1>
      <p>Your year opens on December 15.</p>
    </div>

    <template v-else>
      <div class="answer-card">
        <div>
          <h1>Your {{ year }}</h1>
          <p class="line-of-praise">{{ praise(facts) }}</p>
        </div>
        <div v-if="numbers.length" class="numbers" :style="{ gridTemplateColumns: `repeat(${numbers.length}, 1fr)` }">
          <div v-for="[n, label] in numbers" :key="label"><b>{{ n }}</b><span>{{ label }}</span></div>
        </div>
        <p v-if="short">Come back next December for a full year.</p>
      </div>

      <section v-if="!short" class="part">
        <h2>Your tries</h2>
        <p v-if="facts.common.length">{{ often(facts.common) }}</p>
        <ol class="bars">
          <li v-for="(n, i) in facts.spread" :key="i">
            <span>{{ i < facts.spread.length - 1 ? i + 1 : 'Missed' }}</span>
            <div><div class="bar" :style="{ width: n / most * 100 + '%' }">{{ n }}</div></div>
          </li>
        </ol>
        <p v-if="facts.month">Best month: <b>{{ facts.month.name }}</b>, {{ facts.month.solved }} solved.</p>
      </section>

      <section v-if="facts.firsts.length" class="part">
        <h2>Named on the first try</h2>
        <ul class="song-rows">
          <li v-for="song in firsts" :key="song.id">
            <img :src="art(song)" alt="" width="40" height="40">
            <span class="name">{{ song.title }}</span>
          </li>
        </ul>
        <button v-if="!all && facts.firsts.length > FEW" class="btn" @click="all = true">Show all {{ facts.firsts.length }}</button>
      </section>

      <section v-if="facts.beat" class="part">
        <h2>The one that beat you</h2>
        <ul class="song-rows">
          <li>
            <img :src="art(facts.beat)" alt="" width="40" height="40">
            <span class="name">{{ facts.beat.title }}<br><small>{{ facts.beat.album }}</small></span>
          </li>
        </ul>
      </section>

      <section v-if="facts.bests.length" class="part">
        <h2>Your bests so far</h2>
        <ul class="song-rows">
          <li v-for="best in facts.bests" :key="best.name">
            <span class="name">{{ best.name }}</span>
            <small>{{ best.value }}</small>
          </li>
        </ul>
      </section>

      <button v-if="facts.played || facts.named" class="btn go" @click="share">{{ copied ? 'Copied' : 'Share my year' }}</button>
      <YearPicture v-if="facts.played || facts.named" :year="year" :streak="facts.streak"/>
      <FeedbackBox :game="NAME" keepsake/>
    </template>

    <button class="btn" @click="go('games')">All games</button>
  </main>
</template>

<style scoped>
.line-of-praise { margin-top: 6px; color: var(--quiet); }
.numbers { align-items: start; }
</style>
