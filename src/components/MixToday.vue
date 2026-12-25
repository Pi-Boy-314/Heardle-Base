<script setup>
// Mashup of the Day. On the games page one line that leads to the shelf; with `full`, the whole part there.
// Props: full, playing (the file that is playing). Emits: flip(file).
import { computed } from 'vue';
import audio from '@/settings/game-audio.json';
import music from '@/songs';
import { usable } from '@/mashup';
import { mixOfDay } from '@/mixday';
import { dayId, SelectedMusic } from '@/game';
import { dealt } from '@/today';
import { go } from '@/nav';
import Icon from '@/components/ui/Icon.vue';
import MixButtons from '@/components/MixButtons.vue';
import MixCovers from '@/components/MixCovers.vue';

defineProps({ full: Boolean, playing: String });
const emit = defineEmits(['flip']);
const mix = mixOfDay(usable(audio.mashups ?? [], music), dealt, dayId, SelectedMusic.id);
const titles = computed(() => mix.ids.map((id) => music.find((s) => s.id === id).title));
</script>

<template>
  <section v-if="mix && full" class="part today-mix">
    <h2>Mashup of the Day</h2>
    <div class="pairing">
      <MixCovers class="art" :ids="mix.ids"/>
      <p>{{ titles[0] }} <i>+</i> {{ titles[1] }}</p>
    </div>
    <div class="today-acts">
      <button class="hear" :aria-label="`${playing === mix.file ? 'Stop' : 'Play'} the Mashup of the Day`" @click="emit('flip', mix.file)"><Icon :name="playing === mix.file ? 'stop' : 'play'"/></button>
      <MixButtons :file="mix.file" :titles="titles"/>
    </div>
  </section>
  <button v-else-if="mix" class="today-line" @click="go('shelfmix')">
    <MixCovers class="art" :ids="mix.ids"/>
    <span><b>Mashup of the Day</b>{{ titles[0] }} + {{ titles[1] }}</span>
  </button>
</template>

<style scoped>
h2 { margin-bottom: 12px; }
.pairing { display: flex; align-items: center; gap: 14px; }
.pairing .art { width: 102px; }
p { min-width: 0; font-size: 18px; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
i { font-style: normal; color: var(--quiet); }
.today-acts { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 12px; }
.today-acts .hear { width: 48px; height: 48px; margin-right: auto; }
.today-line { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 64px; padding: 10px 0 0; border-top: 1px solid var(--border); text-align: left; }
.today-line .art { width: 60px; }
.today-line span { min-width: 0; font-size: 15px; line-height: 1.35; color: var(--quiet); overflow-wrap: anywhere; }
.today-line b { display: block; font-size: 17px; color: var(--text); }
</style>
