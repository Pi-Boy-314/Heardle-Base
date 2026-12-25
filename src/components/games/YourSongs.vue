<script setup>
// Your Songs: every album with its cover and how many of its songs you have named, in any game.
// Tap an album for its titles; the ones you have not named stay hidden.
import { onUnmounted, ref } from 'vue';
import music from '@/songs';
import extras from '@/settings/extras.json';
import settings from '@/settings/settings.json';
import { albumsOf, SINGLES } from '@/prefs';
import { allNamed } from '@/named';
import { moment } from '@/clips';
import { shareOrCopy } from '@/share';
import { go } from '@/nav';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import GhostSpot from '@/components/GhostSpot.vue';
import Badges from '@/components/Badges.vue';
import SongStory from '@/components/SongStory.vue';

const named = allNamed();
const when = (id) => extras.released?.[id] ?? '9999';
const order = new Map((extras.albums ?? []).flatMap((a) => a.songs.map((id, i) => [id, i])));

// The nearest to whole first; the singles stay at the end.
const albums = albumsOf(music, extras.released).map(({ name, songs, art }) => {
  const list = [...songs].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99) || when(a.id).localeCompare(when(b.id)));
  return { name, songs: list, art: art?.replace(/\/\d+x\d+-/, '/250x250-'), got: list.filter((s) => s.id in named).length };
}).sort((a, b) => (a.name === SINGLES) - (b.name === SINGLES) || b.got / b.songs.length - a.got / a.songs.length);
const total = music.filter((s) => s.id in named).length;
const whole = albums.filter((a) => a.name !== SINGLES && a.got === a.songs.length).length;

const open = ref(''), chosen = ref(''), copied = ref(false);
function toggle(name) {
  sound.stop();
  chosen.value = '';
  open.value = open.value === name ? '' : name;
}
function choose(id) {
  sound.stop();
  chosen.value = chosen.value === id ? '' : id;
  if (chosen.value) sound.play(moment(id));
}
async function share() {
  copied.value = await shareOrCopy(`My ${settings['heardle-name']} songs: ${total} of ${music.length} named${whole ? `, ${whole} whole ${whole === 1 ? 'album' : 'albums'}` : ''} ✨\n${settings['site-url']}`);
}
onUnmounted(sound.stop);
</script>

<template>
  <main class="games-screen">
    <div class="title"><h1>Your Songs</h1><GhostSpot place="songs"/></div>
    <p class="count"><b>{{ total }}</b> of {{ music.length }} songs named</p>
    <ul class="albums">
      <li v-for="album in albums" :key="album.name">
        <button class="album" :aria-expanded="open === album.name" @click="toggle(album.name)">
          <img :src="album.art" alt="" width="56" height="56" loading="lazy">
          <span class="words"><b>{{ album.name }}</b><span class="bar-line" aria-hidden="true"><i :style="{ width: `${album.got / album.songs.length * 100}%` }"/></span></span>
          <span class="got">{{ album.got }} of {{ album.songs.length }}</span>
        </button>
        <ol v-if="open === album.name" class="titles">
          <li v-for="(song, i) in album.songs" :key="song.id">
            <span class="n">{{ i + 1 }}</span>
            <template v-if="song.id in named">
              <button class="song" :aria-pressed="chosen === song.id" @click="choose(song.id)"><span>{{ song.title }}</span><Icon :name="chosen === song.id ? 'stop' : 'play'"/></button>
              <SongStory v-if="chosen === song.id" :id="song.id" class="story-of"/>
            </template>
            <span v-else class="hidden">Not named yet</span>
          </li>
        </ol>
      </li>
    </ul>
    <Badges/>
    <div class="below">
      <button class="btn go" @click="share">{{ copied ? 'Copied' : 'Share my songs' }}</button>
      <FeedbackBox game="Your Songs" keepsake/>
      <button class="btn" @click="go('games')">All games</button>
    </div>
  </main>
</template>

<style scoped>
.title { position: relative; }
.count { display: flex; align-items: baseline; gap: 8px; margin-top: -12px; font-size: 17px; font-weight: 700; }
.count b { font-size: 44px; font-weight: 800; line-height: 1.1; }
.albums > li + li { border-top: 1px solid var(--border); }
.album { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 76px; padding: 10px 0; text-align: left; }
.album img { flex: none; object-fit: cover; border-radius: 3px; background: var(--filled); }
.words { flex: 1; min-width: 0; }
.words b { display: block; font-size: 17px; line-height: 1.3; overflow-wrap: anywhere; }
.bar-line { display: block; height: 8px; margin-top: 8px; background: var(--filled); }
.bar-line i { display: block; height: 100%; background: var(--right); }
.got { flex: none; font-size: 14px; color: var(--quiet); }
.titles { padding-bottom: 10px; }
.titles li { display: flex; flex-wrap: wrap; align-items: center; column-gap: 10px; min-height: 40px; font-size: 15px; font-weight: 600; }
.n { flex: none; min-width: 22px; font-weight: 400; color: var(--quiet); }
.song { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 10px; min-width: 0; min-height: 40px; text-align: left; font-weight: 600; overflow-wrap: anywhere; }
.song .icon { width: 16px; height: 16px; }
.story-of { flex-basis: 100%; padding-left: 32px; font-weight: 400; }
.hidden { font-weight: 400; color: var(--quiet); }
</style>
