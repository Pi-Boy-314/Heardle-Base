<script setup>
// The daily puzzle's statistics, for the Stats dialog and the result page.
import Tally from '@/components/Tally.vue';
import { getStats } from '@/stats';
import { currentGameState } from '@/game';

const { played, won, streak, maxStreak, distribution } = getStats();
const state = currentGameState.value;
const today = !state.isFinished ? -1 : state.guessed.at(-1)?.isCorrect ? state.guess : distribution.length - 1;
const bars = distribution.map((n, i) => ({ label: i < distribution.length - 1 ? i + 1 : 'Missed', n, today: i === today }));
const numbers = [[played, 'Played'], [played ? Math.round(won / played * 100) : 0, 'Won %'], [streak, 'Streak'], [maxStreak, 'Best streak']];
</script>

<template>
  <Tally :numbers="numbers" title="Guess distribution" :bars="bars"/>
  <p v-if="distribution[0]" class="club">One-second club: {{ distribution[0] }} {{ distribution[0] === 1 ? 'song' : 'songs' }}</p>
</template>
