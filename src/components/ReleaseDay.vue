<script setup>
// "Out today": shows only on the day a song or album comes out. Rules: releaseday.js.
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref } from 'vue';
import music from '@/settings/music.json';
import extras from '@/settings/extras.json';
import audioNames from '@/settings/audio.json';
import settings from '@/settings/settings.json';
import { outToday } from '@/releaseday';
import { dateIn } from '@/onthisday';
import { secret } from '@/pool';
import { moment } from '@/clips';
import { can } from '@/needs';
import { catalogue } from '@/catalogue';
import * as sound from '@/sound';

const FirstListen = defineAsyncComponent(() => import('@/components/games/FirstListen.vue'));

// On the test site only, #releaseday=<song id> (or ids with commas) shows them as if they came out today.
function askedFor() {
  if (import.meta.env.MODE !== 'playtest') return [];
  const ids = location.hash.match(/^#releaseday=([\w,-]+)/)?.[1];
  if (ids) sessionStorage.setItem('releaseday', ids);
  return sessionStorage.getItem('releaseday')?.split(',') ?? [];
}
const asked = ref(askedFor()), rehash = () => (asked.value = askedFor());
const out = computed(() => outToday({ music, released: extras.released, day: dateIn(settings.timezone), secret: secret(), asked: asked.value }));
// The one song to hear and to play with: the first the site has sound for.
// Without sound for any of them there is nothing to show.
const heard = computed(() => out.value?.songs.find((s) => audioNames[s.id]));
const cover = computed(() => out.value.songs[0].art?.replace(/\/\d+x\d+-/, '/250x250-'));

const playing = ref(false), playingGame = ref(false);
function hush() { sound.stop(); playing.value = false; }
function listen() {
  if (playing.value) return hush();
  playing.value = true;
  // Its middle, so that the opening is still to be put together in the game.
  sound.play(moment(heard.value.id, 2), { onEnd: hush, onError: hush });
}
function game() { hush(); playingGame.value = true; }
onMounted(() => addEventListener('hashchange', rehash));
onUnmounted(() => { removeEventListener('hashchange', rehash); if (playing.value) sound.stop(); });
</script>

<template>
  <section v-if="out && heard && can('releaseday', catalogue)" class="part out-today">
    <h2>Out today</h2>
    <div class="what">
      <img v-if="cover" :src="cover" alt="" width="96" height="96">
      <div>
        <h3>{{ out.title }}</h3>
        <p v-if="out.album">{{ out.songs.length }} songs</p>
      </div>
    </div>
    <ul class="links">
      <li v-for="song in out.songs" :key="song.id"><a :href="song.url" target="_blank" rel="noopener noreferrer">{{ out.songs.length > 1 ? song.title : 'Open on YouTube' }}</a></li>
    </ul>
    <p v-if="out.songs.length > 1">Play and First Listen: {{ heard.title }}</p>
    <FirstListen v-if="playingGame" :song="heard" @sound="playing = false"/>
    <div class="pair">
      <button class="btn" @click="listen">{{ playing ? 'Stop' : 'Play' }}</button>
      <button v-if="!playingGame" class="btn" @click="game">First Listen</button>
      <button v-else class="btn" @click="hush(); playingGame = false">Close game</button>
    </div>
  </section>
</template>

<style scoped>
.out-today { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
h2 { font-size: 22px; }
.what { display: flex; align-items: center; gap: 14px; }
.what img { flex: none; border: 1px solid var(--border); }
.what div { min-width: 0; }
h3 { margin: 0; font-size: 20px; overflow-wrap: anywhere; }
p { color: var(--quiet); font-size: 15px; }
.links { list-style: none; margin: 0; padding: 0; }
.links a { display: flex; align-items: center; min-height: 44px; color: var(--ink); overflow-wrap: anywhere; }
</style>
