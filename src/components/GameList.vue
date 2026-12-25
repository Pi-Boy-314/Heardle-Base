<script setup>
// Games as rows: symbol, name, pitch, and score or state. Props: list (entries of games.js).
import { go } from '@/nav';
import GameIcon from '@/components/ui/GameIcon.vue';

defineProps({ list: Array });
</script>

<template>
  <ul class="games">
    <li v-for="game in list" :key="game.key">
      <button class="game" :class="{ live: game.live() }" @click="go(game.page ? '' : game.key)">
        <GameIcon :game="game.key"/>
        <span class="name">{{ game.name }}</span>
        <span class="pitch">{{ game.pitch }}</span>
        <span class="status">{{ game.status() }}</span>
      </button>
    </li>
  </ul>
</template>
