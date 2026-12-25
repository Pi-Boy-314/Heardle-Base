<script>
import { view } from '@/nav';

// Pages that are not on the first screen are fetched after it. (How to play stays in: it opens by itself on a first visit.)
const later = {
  result: () => import('@/components/ResultPage.vue'),
  settings: () => import('@/components/SettingsPage.vue'),
  about: () => import('@/components/AboutPage.vue'),
  stats: () => import('@/components/StatsBlock.vue'),
};
/** main.js waits for this, so that an address that opens on one of them never shows an empty page. */
export const firstPage = () => later[view.value]?.();
</script>

<script setup>
// The frame around every page: header, dialogs, and the page the address asks for.
import { computed, defineAsyncComponent, markRaw, onMounted, onUnmounted, ref, watch } from 'vue';
import settings from '@/settings/settings.json';
import { isStale, puzzleNumber } from '@/game';
import { readSaved, writeSaved } from '@/storage';
import { games } from '@/games';
import { deliver } from '@/feedback';
import { go } from '@/nav';
import DailyPuzzle from '@/components/DailyPuzzle.vue';
import GamesPage from '@/components/GamesPage.vue';
import HelpDialog from '@/components/HelpDialog.vue';
import PopUp from '@/components/ui/PopUp.vue';
import GhostSpot from '@/components/GhostSpot.vue';

const [ResultPage, SettingsPage, AboutPage, StatsBlock] = Object.values(later).map(defineAsyncComponent);
const pages = {
  daily: { is: markRaw(DailyPuzzle) }, result: { is: markRaw(ResultPage) }, games: { is: markRaw(GamesPage) },
  settings: { is: markRaw(SettingsPage) }, about: { is: markRaw(AboutPage) },
  ...Object.fromEntries(games.filter((g) => g.component).map((g) => [g.key, { is: markRaw(defineAsyncComponent(g.component)), props: g.props }])),
};
const page = computed(() => pages[view.value]);
const dialog = ref('');

// Phones keep tabs alive for days. Coming back to one that still shows an old
// puzzle loads the new one, instead of saving today's guesses under yesterday.
function refreshIfStale() {
  if (document.visibilityState === 'visible' && isStale()) window.location.reload();
}
const events = [[document, 'visibilitychange'], [window, 'focus'], [window, 'pageshow']];
onMounted(() => {
  // Soon after the first screen, so that they are there before anyone asks.
  setTimeout(() => Object.values(later).forEach((load) => load().catch(() => {})), 1000);
  deliver();
  events.forEach(([on, name]) => on.addEventListener(name, refreshIfStale));
  document.title = `${settings['heardle-name']} Heardle`;
});
// How to play opens once, at the first sight of the daily puzzle. A shared link to another game goes straight to that game.
watch(view, (page) => {
  if (page !== 'daily' || !readSaved('firstPlay', true)) return;
  dialog.value = 'help';
  writeSaved('firstPlay', false);
}, { immediate: true });
onUnmounted(() => events.forEach(([on, name]) => on.removeEventListener(name, refreshIfStale)));
</script>

<template>
  <header class="top">
      <div class="in">
        <button class="home" @click="go()">
          <span class="title">{{ settings['heardle-name'] }}<i> Heardle</i></span>
          <span class="number" v-if="!settings.infinite">No. {{ puzzleNumber }}</span>
        </button>
        <nav>
          <button @click="go('games')">Games</button>
          <button @click="dialog = 'stats'">Stats</button>
          <button @click="dialog = 'help'">Help</button>
          <!-- A symbol: there is no room for another word on a small phone. -->
          <button class="gear" aria-label="Settings" :aria-current="view === 'settings' ? 'page' : undefined" @click="go('settings')">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3">
              <circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8"/>
            </svg>
          </button>
        </nav>
      </div>
  </header>
  <component :is="page.is" :key="view" v-bind="page.props"/>
  <PopUp v-if="dialog === 'stats'" title="Stats" @close="dialog = ''"><StatsBlock :at="view"/><GhostSpot place="stats"/></PopUp>
  <HelpDialog v-if="dialog === 'help'" @close="dialog = ''"/>
  <div id="main"></div><!-- the hidden YouTube player goes here -->
</template>

<style>
/* The gear's 40px reach into the page's edge, so the symbol itself lines up with everything below. */
.top nav .gear { display: grid; place-items: center; width: 40px; margin-right: -10px; padding: 0; }
/* Three words and the gear have to fit beside the longest name on a phone. */
@media (max-width: 460px) {
  .top .in { gap: 4px; }
  .top nav button { padding: 0 4px; font-size: 14px; }
  .top .title { font-size: calc(var(--title-size) - 2px); }
}
@media (max-width: 384px) {
  .top .title i { display: none; }
}
@media (max-width: 359px) {
  .top nav button { padding: 0 2px; }
}
</style>
