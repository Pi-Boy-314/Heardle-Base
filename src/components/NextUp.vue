<script setup>
// For the end of a game: one game to play next, then whatever the page puts in the slot, then a few more to choose from.
import { games } from '@/games';
import { go, view } from '@/nav';
import { nextUp } from '@/nextup';
import { loadRecord } from '@/stats';
import { readSaved } from '@/storage';
import GameList from '@/components/GameList.vue';

const record = loadRecord();
const [first, ...rest] = nextUp(games, view.value === 'result' ? 'daily' : view.value, (key) => record.games[key]?.day,
  Object.keys(readSaved('misses', {})).length ? [] : ['misses']);
</script>

<template>
  <section v-if="first" class="part next-up">
    <h2>Ready for the next challenge?</h2>
    <GameList :list="[first]"/>
  </section>
  <slot/>
  <section class="part more">
    <h2 v-if="rest.length">Or pick your own</h2>
    <GameList :list="rest.slice(0, 4)"/>
    <button class="btn" @click="go('games')">All games</button>
  </section>
</template>
