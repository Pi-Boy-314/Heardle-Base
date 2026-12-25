<script setup>
// Settings. Every change is saved at once (prefs.js). Daily and weekly games never look at the song choice.
import { computed, nextTick, onMounted, ref } from 'vue';
import music from '@/songs';
import extras from '@/settings/extras.json';
import settings from '@/settings/settings.json';
import theme from '@/settings/theme.json';
import { albumOn, albumsOf, GAMES, MIN, pack, prefs, restore, selection, setPrefs, summary, unpack, wipe } from '@/prefs';
import { games } from '@/games';
import { readSaved, writeSaved } from '@/storage';
import { copyText } from '@/share';
import { applyLook } from '@/prefs';
import { forgive, reportedCount } from '@/reported';
import { go } from '@/nav';

const site = `${settings['heardle-name']} Heardle`;
const choice = ref(prefs());
function set(change) {
  choice.value = setPrefs(change);
  applyLook();
}

// ---- Songs ----
const albums = albumsOf(music, extras.released);
const picked = computed(() => selection(music, choice.value, extras.released));
const toggleAlbum = (name) => {
  const { albums: list } = choice.value;
  set({ albums: list.includes(name) ? list.filter((other) => other !== name) : [...list, name] });
};
const drawing = games.filter((game) => GAMES.includes(game.key));
const on = computed(() => drawing.filter((game) => !choice.value.off.includes(game.key)).length);
const toggleGame = (key) => {
  const { off } = choice.value;
  set({ off: off.includes(key) ? off.filter((other) => other !== key) : [...off, key] });
};
const cover = (art) => art.replace(/\/\d+x\d+-/, '/120x120-');

// ---- Sound ----
// iPhones ignore a page's volume: set it and read it back.
const away = ref(reportedCount());
const canTurnDown = (() => {
  const probe = new Audio();
  probe.volume = .3;
  return Math.abs(probe.volume - .3) < .01;
})();

// ---- Look ----
const LOOKS = [['auto', 'Match device'], ['light', 'Light'], ['dark', 'Dark']];
const phoneIsCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- Playing ----
const hard = ref(!!readSaved('rapidHard', false));
function setHard() {
  hard.value = !hard.value;
  writeSaved('rapidHard', hard.value);
}

// ---- Your progress ----
const panel = ref(''); // '', 'bring' or 'over'
const said = ref(''), problem = ref(''), byHand = ref(''), pasted = ref(''), found = ref(null);
const keep = ref(), box = ref();
const copyNow = () => pack(localStorage, site);

function save() {
  try {
    const link = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([copyNow()], { type: 'application/json' })),
      download: `${site.toLowerCase().replaceAll(' ', '-')}-progress-${new Date().toISOString().slice(0, 10)}.json`,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    said.value = 'Saved to your downloads.';
  } catch { said.value = 'This device can’t save a file. Try Copy as text.'; }
}
async function copy() {
  let text = '';
  try { text = copyNow(); } catch { /* storage blocked */ }
  const done = !!text && await copyText(text);
  byHand.value = done ? '' : text;
  said.value = done ? 'Copied. Keep it somewhere safe, like a note to yourself.' : text ? 'Copy the text below by hand.' : 'This browser isn’t keeping anything to copy.';
}
async function open(which) {
  panel.value = panel.value === which ? '' : which;
  said.value = problem.value = byHand.value = pasted.value = '';
  found.value = null;
  await nextTick();
  (panel.value === 'over' ? keep.value : box.value)?.focus();
}
function check(text) {
  const result = unpack(text, site);
  problem.value = result.error ?? '';
  found.value = result.error ? null : result;
}
async function chosenFile(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try { check(file.size > 2e6 ? '' : await file.text()); } catch { problem.value = 'That file couldn’t be read.'; }
}
/** The page is loaded again, so that nothing still in memory writes the old progress back. */
function reload(note) {
  try { sessionStorage.setItem('progress', note); } catch { /* storage blocked */ }
  location.reload();
}
function replace() {
  if (restore(localStorage, found.value.data)) reload('Your copy is in.');
  else problem.value = 'This browser wouldn’t keep it. Nothing was changed.';
}
function startOver() {
  if (wipe(localStorage)) reload('Everything is cleared.');
  else problem.value = 'This browser wouldn’t clear it.';
}
const progress = ref();
onMounted(() => {
  let note;
  try { note = sessionStorage.getItem('progress'); sessionStorage.removeItem('progress'); } catch { return; }
  if (!note) return;
  said.value = note;
  setTimeout(() => progress.value?.scrollIntoView({ block: 'nearest' }), 300);
});
</script>

<template>
  <main class="games-screen settings">
    <h1>Settings</h1>

    <section class="part" aria-labelledby="set-songs">
      <h2 id="set-songs">Songs</h2>
      <p class="about-it">For the games you can replay. Daily games are the same for everyone.</p>
      <button class="switch" role="switch" :aria-checked="choice.newer" @click="set({ newer: !choice.newer })">
        <span><b>Favor newer songs</b><span>Newer ones come up more often. Older ones still do.</span></span><i/>
      </button>

      <details class="fold">
        <summary><b>Albums</b><span>{{ picked.count }} of {{ music.length }} songs</span></summary>
        <div class="pair">
          <button class="btn" @click="set({ only: false, albums: [] })">All</button>
          <button class="btn" @click="set({ only: true, albums: [] })">None</button>
        </div>
        <ul class="albums">
          <li v-for="album in albums" :key="album.name">
            <label>
              <img :src="cover(album.art)" alt="" width="40" height="40" loading="lazy">
              <span><b>{{ album.name }}</b><small>{{ album.songs.length }} songs</small></span>
              <input type="checkbox" :checked="albumOn(album.name, choice)" @change="toggleAlbum(album.name)">
            </label>
          </li>
        </ul>
      </details>
      <p v-if="picked.short" class="warning" role="status">Pick {{ picked.short }} more {{ picked.short === 1 ? 'song' : 'songs' }} (at least {{ MIN }}). Until then every song stays in.</p>

      <details class="fold">
        <summary><b>Use my choice in</b><span>{{ on === drawing.length ? `All ${on}` : `${on} of ${drawing.length}` }}</span></summary>
        <button v-for="game in drawing" :key="game.key" class="switch one" role="switch" :aria-checked="!choice.off.includes(game.key)" @click="toggleGame(game.key)">
          <span><b>{{ game.name }}</b></span><i/>
        </button>
      </details>
      <div v-if="away" class="away"><p>{{ away === 1 ? 'One song or clip you reported stays' : `${away} songs and clips you reported stay` }} away.</p><button class="btn" @click="forgive(); away = 0">Bring back</button></div>
    </section>

    <section class="part" aria-labelledby="set-sound">
      <h2 id="set-sound">Sound</h2>
      <template v-if="canTurnDown">
        <label class="volume" for="volume"><b>Volume</b><span>{{ Math.round(choice.volume * 100) }}%</span></label>
        <input id="volume" type="range" min="0" max="100" step="5" :value="Math.round(choice.volume * 100)" @input="set({ volume: $event.target.value / 100 })">
      </template>
      <p v-else class="about-it">Use your phone’s volume buttons. This browser doesn’t let a page change it.</p>
    </section>

    <section class="part" aria-labelledby="set-look">
      <h2 id="set-look">Look</h2>
      <div v-if="theme.light" class="looks" role="group" aria-label="Colors">
        <button v-for="[key, name] in LOOKS" :key="key" class="btn" :class="{ chosen: choice.look === key }" :aria-pressed="choice.look === key" @click="set({ look: key })">{{ name }}</button>
      </div>
      <button class="switch" role="switch" :aria-checked="phoneIsCalm || choice.still" :disabled="phoneIsCalm" @click="set({ still: !choice.still })">
        <span><b>Less movement</b><span>{{ phoneIsCalm ? 'On, because your device asks for it.' : 'No sliding, shaking or turning.' }}</span></span><i/>
      </button>
    </section>

    <section class="part" aria-labelledby="set-play">
      <h2 id="set-play">Playing</h2>
      <button class="switch" role="switch" :aria-checked="hard" @click="setHard">
        <span><b>Hard mode in Rapid</b><span>Type the title yourself.</span></span><i/>
      </button>
      <button class="switch" role="switch" :aria-checked="choice.rate" @click="set({ rate: !choice.rate })">
        <span><b>Ask how it was</b><span>The question after a round.</span></span><i/>
      </button>
      <button class="switch" role="switch" :aria-checked="choice.link" @click="set({ link: !choice.link })">
        <span><b>Link in what I share</b><span>This site’s address under your result.</span></span><i/>
      </button>
    </section>

    <section ref="progress" class="part" aria-labelledby="set-progress">
      <h2 id="set-progress">Your progress</h2>
      <p class="about-it">It is kept on this device only. A copy can move it to another one.</p>
      <div class="stack">
        <div class="pair narrow">
          <button class="btn" @click="save">Save a copy</button>
          <button class="btn" @click="copy">Copy as text</button>
        </div>
        <button class="btn" :aria-expanded="panel === 'bring'" @click="open('bring')">Bring in a copy</button>
        <div v-if="panel === 'bring'" class="panel">
          <template v-if="!found">
            <label class="btn file">Choose the file<input type="file" accept=".json,application/json,text/plain" @change="chosenFile"></label>
            <textarea ref="box" v-model="pasted" rows="3" aria-label="Or paste the copied text here" placeholder="Or paste the copied text here"></textarea>
            <button class="btn" :disabled="!pasted.trim()" @click="check(pasted)">Look at it</button>
          </template>
          <template v-else>
            <p>This copy<template v-if="found.saved"> from {{ found.saved }}</template> holds:</p>
            <ul class="holds"><li v-for="line in summary(found.data)" :key="line">{{ line }}</li></ul>
            <p>It replaces what is on this device now.</p>
            <button class="btn" @click="replace">Replace my progress</button>
            <button class="btn" @click="open('')">Keep mine</button>
          </template>
        </div>
        <button class="btn" :aria-expanded="panel === 'over'" @click="open('over')">Start over</button>
        <div v-if="panel === 'over'" class="panel">
          <p>This clears your results, streak, best scores, the songs you have named, unfinished games and these settings. It can’t be undone, so save a copy first if you might want them back.</p>
          <button ref="keep" class="btn" @click="open('')">Keep everything</button>
          <button class="btn gone" @click="startOver">Delete my progress</button>
        </div>
        <p v-if="said" role="status">{{ said }}</p>
        <p v-if="problem" class="warning" role="alert">{{ problem }}</p>
        <textarea v-if="byHand" :value="byHand" readonly rows="4" aria-label="Your progress, to copy"></textarea>
      </div>
    </section>

    <div class="below">
      <button class="btn" @click="go('about')">About this site</button>
      <button class="btn" @click="go('games')">All games</button>
    </div>
  </main>
</template>

<style scoped>
.about-it { margin-top: 6px; font-size: 15px; color: var(--quiet); }
h2 + .switch, .about-it + .switch { margin-top: 14px; }
.switch:disabled { opacity: .7; }
.fold { margin-top: 16px; border-top: 1px solid var(--border); }
.fold + .fold { margin-top: 0; }
summary { display: flex; align-items: center; gap: 12px; min-height: 56px; cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary b { font-size: 17px; }
summary span { margin-left: auto; font-size: 15px; color: var(--quiet); text-align: right; }
/* The arrow says it opens. */
summary::after { content: ''; flex: none; width: 9px; height: 9px; margin-right: 4px; border: solid var(--text); border-width: 0 2px 2px 0; transform: rotate(45deg); }
details[open] summary::after { transform: rotate(-135deg); }
.albums { margin-top: 10px; }
.albums label { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 0; border-top: 1px solid var(--border); cursor: pointer; }
.albums img { flex: none; border-radius: 3px; background: var(--filled); }
.albums span { flex: 1; min-width: 0; line-height: 1.3; overflow-wrap: anywhere; }
.albums b { display: block; font-size: 15px; font-weight: 600; }
.albums small { font-size: 14px; color: var(--quiet); }
input[type=checkbox] { appearance: none; flex: none; display: grid; place-content: center; width: 28px; height: 28px; margin-right: 2px; border: 1px solid var(--field); border-radius: 3px; background: var(--well); cursor: pointer; }
input[type=checkbox]:checked { background: var(--main); border-color: var(--main); }
input[type=checkbox]:checked::after { content: ''; width: 7px; height: 14px; margin-top: -3px; border: solid var(--on-main); border-width: 0 3px 3px 0; transform: rotate(45deg); }
.switch.one { margin-top: 0; padding-top: 0; min-height: 52px; }
.switch.one b { font-size: 15px; font-weight: 600; }
.looks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 12px 0 4px; }
.looks .btn { padding: 0 4px; font-size: 16px; }
.warning { margin-top: 8px; font-size: 15px; color: var(--wrong-light); }
.away { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 14px; font-size: 15px; }
.away .btn { flex: none; width: auto; padding: 0 16px; }
.volume { display: flex; justify-content: space-between; margin-top: 14px; font-size: 17px; }
.volume span { font-size: 15px; color: var(--quiet); }
.stack { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; font-size: 15px; }
.panel { display: flex; flex-direction: column; gap: 10px; padding: 12px; border: 1px solid var(--border); border-radius: 3px; }
.holds { padding-left: 20px; list-style: disc; }
.file { position: relative; cursor: pointer; }
.file input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; font-size: 0; }
.file:focus-within { outline: 2px solid var(--text); outline-offset: 2px; }
.btn.gone { background: var(--wrong); border-color: var(--wrong); color: #fff; }
@media (max-width: 359px) { .pair.narrow { grid-template-columns: 1fr; } }
</style>
