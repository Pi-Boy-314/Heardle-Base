<script setup>
// How to play, the way to the about page, and feedback. Emits: close.
import settings from '@/settings/settings.json';
import { games } from '@/games';
import { go, view } from '@/nav';
import FeedbackBox from '@/components/FeedbackBox.vue';
import PopUp from '@/components/ui/PopUp.vue';
import Icon from '@/components/ui/Icon.vue';
import GhostSpot from '@/components/GhostSpot.vue';

const emit = defineEmits(['close']);
const aboutPage = () => { emit('close'); go('about'); };
const name = settings['heardle-name'];
const here = view.value === 'games' ? null : games.find((g) => g.key === (view.value === 'result' ? 'daily' : view.value));
const about = here ? here.props?.mode.name ?? here.name : 'The whole site';
const examples = [['skip', 'Skipped', 'You skipped this try.'], ['wrong', 'A song title', 'That is not the song.'], ['right', 'A song title', 'You named the song.']];
</script>

<template>
  <PopUp title="How to play" @close="$emit('close')">
    <p class="lead">Name the song in {{ settings['guess-number'] }} tries.</p>
    <ul class="rules">
      <li>Press play to hear the start of the song.</li>
      <li>Search for its title and press Submit.</li>
      <li>A miss or a skip lets you hear more, up to {{ settings.times.at(-1) }} seconds.</li>
      <li>There is a new song every day at midnight, the same for everyone.</li>
    </ul>
    <h3>Examples</h3>
    <div v-for="[kind, title, text] in examples" :key="kind" class="example">
      <div class="row" :class="kind"><Icon v-if="kind !== 'skip'" :name="kind === 'right' ? 'tick' : 'cross'"/><span :class="kind === 'skip' ? 'label' : 'song'">{{ title }}</span></div>
      <p>{{ text }}</p>
    </div>
    <h3>About</h3>
    <p class="other">Where to hear more {{ name }}, and who made this.</p>
    <div class="links"><button class="btn" @click="aboutPage">About this site</button></div>
    <h3>Feedback</h3>
    <p class="other">Tell the maker about {{ here ? `${about}, or anything else` : 'any game, or anything else' }}.</p>
    <FeedbackBox :game="about" words/>
    <div class="ghost-end"><GhostSpot place="help"/></div>
  </PopUp>
</template>
