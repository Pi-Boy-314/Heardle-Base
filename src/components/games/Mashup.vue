<script setup>
// Mashup: two songs play at once, name both. Rules: mashup.js.
// After Check each song plays on its own for a moment.
// A shared link (#mashup?m=<file>) plays that one pair, with no score, best or record.
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import extras from '@/settings/extras.json';
import audio from '@/settings/game-audio.json';
import { BEST, ROUND, deal, offered, points, shareText, toggle } from '@/mashup';
import { go } from '@/nav';
import { moment, special } from '@/clips';
import { choiceFor, playable } from '@/pool';
import { without } from '@/reported';
import { seeded } from '@/today';
import { useFriend } from '@/friend';
import { note } from '@/playtest';
import { named } from '@/named';
import { readSaved, writeSaved } from '@/storage';
import { shareOrCopy } from '@/share';
import * as sound from '@/sound';
import Icon from '@/components/ui/Icon.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import StartCard from '@/components/ui/StartCard.vue';
import EndCard from '@/components/ui/EndCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import MixButtons from '@/components/MixButtons.vue';
import SongReport from '@/components/SongReport.vue';
import { finish as record } from '@/stats';

// Settings. Mashups need both of their songs, so a choice is enough only if it always makes a whole game.
const choice = choiceFor('mashup', (songs) => Array.from({ length: 20 }, (_, i) => i).every((i) => deal(audio.mashups, songs, seeded(`fits${i}`)).length >= ROUND));
const SOLO = 3000; // how long each song is heard on its own
const ROLES = ['The beat', 'The voice'];
const WRONG = ['One drowns the other', 'They clash', 'Beats don’t line up', 'Cut off or broken'];
const LINES = ['Two songs play at once: the beat of one, the voice of the other.', 'Pick both titles from six.', 'Eight rounds, one point a song.'];

const phase = ref('ready'); // ready, play, over, error
const round = shallowRef(null);
const picks = ref([]), checked = ref(false), on = ref(false), solo = ref(-1);
const scores = ref([]), history = shallowRef([]), heard = ref(-1);
const best = ref(0);
const friend = useFriend('mashup', { name: 'Mashup', said: (n) => `got ${n} points`, choice, arrive,
  ids: () => [...music.map((s) => s.id), ...audio.mashups.map((m) => m.file)] });
const isNew = ref(false), copied = ref(false), held = ref(false); // held: the player is busy with this pair, so wait for Next
const upcoming = shallowRef(null); // the next mashup, loaded and ready
let songs = [], draw, from, coming, timer, checkedAt = 0, shownAt = 0, turn = 0, alive = true;
const urls = new Set();

/** The clip as an address held in memory, so it starts at once and loops without loading again. */
async function load(address) {
  const reply = await fetch(address);
  if (!reply.ok) throw new Error(String(reply.status));
  const url = URL.createObjectURL(await reply.blob());
  if (!alive) URL.revokeObjectURL(url);
  else urls.add(url);
  return url;
}
function drop(...list) {
  list.forEach((url) => { URL.revokeObjectURL(url); urls.delete(url); });
}

/** Loads the next mashup early. One that will not load is swapped for a spare. */
function prepare() {
  upcoming.value = null;
  const mine = ++turn;
  coming = (async () => {
    for (let failed = 0; mine === turn && failed < 3; failed++) {
      const { song: { ids, file }, number } = draw();
      try {
        const item = { ids, file, number, url: await load(special(file)) };
        if (mine === turn) upcoming.value = item;
        return item;
      } catch { from.left = true; /* try a spare */ }
    }
    if (mine === turn && alive) phase.value = 'error';
    return null;
  })();
}
function newDeck() {
  const run = from = friend.next;
  songs = run.challenge ? music : choice.only(music);
  const kept = new Set(without('mashup', audio.mashups, (m) => m.file, ROUND * 3));
  draw = friend.deal(run, (lap) => {
    const list = deal(audio.mashups, songs, run.rng('deck', lap)).reverse();
    return run.challenge ? list : choice.last(list, (mashup) => mashup.ids);
  }, (mashup) => mashup.ids, (mashup) => kept.has(mashup));
  prepare();
}

function silence() {
  clearTimeout(timer);
  sound.stop();
  on.value = false;
  solo.value = heard.value = -1;
}
function loop() {
  silence();
  on.value = true;
  sound.play(round.value.url, {
    next: () => 0,
    onError: (e) => { on.value = false; if (e?.name !== 'NotAllowedError' && phase.value === 'play') phase.value = 'error'; },
  });
}
const flip = () => on.value ? silence() : loop();

function ask(item) {
  // Each song's own clip for the reveal is fetched now; until it arrives, the plain address does.
  const solos = item.ids.map((id) => moment(id, 2));
  solos.forEach((address, i) => load(address).then((url) => { solos[i] = url; }, () => {}));
  const { out, rng } = friend.now;
  round.value = { ...item, solos, options: offered(item.ids, songs, item.number, { released: extras.released, out, rng }) };
  picks.value = [];
  checked.value = false;
  held.value = false;
  shownAt = Date.now();
  loop();
  if (scores.value.length < ROUND - 1) prepare();
}

function forget() {
  drop(...history.value.map((r) => r.url));
  history.value = [];
}
function start() {
  if (!upcoming.value) return;
  friend.begin();
  best.value = readSaved(friend.key('mashupBest'), 0);
  forget();
  scores.value = [];
  isNew.value = copied.value = false;
  phase.value = 'play';
  ask(upcoming.value);
}

function choose(id) {
  if (!checked.value) picks.value = toggle(picks.value, id);
}

function check() {
  if (checked.value || picks.value.length !== 2) return;
  const { ids, file, url, options } = round.value;
  const got = points(picks.value, ids);
  checked.value = true;
  checkedAt = Date.now();
  scores.value = [...scores.value, got];
  history.value = [...history.value, { url, got, clip: file, titles: ids.map((id) => options.find((s) => s.id === id).title) }];
  ids.filter((id) => picks.value.includes(id)).forEach(named);
  note('Mashup', { songs: history.value.at(-1).titles, said: picks.value.map((id) => options.find((s) => s.id === id).title), right: got, ms: Date.now() - shownAt });
  reveal(0);
}

/** The beat by itself, then the voice, then on to the next round. */
function reveal(i) {
  silence();
  if (i === 2) return document.hidden || held.value ? undefined : next(true);
  solo.value = i;
  const then = (ms) => { clearTimeout(timer); timer = setTimeout(reveal, ms, i + 1); };
  then(SOLO * 2); // in case it never starts
  sound.play(round.value.solos[i], { onStart: () => then(SOLO), onError: () => then(SOLO / 2) });
}

let moving = false;
async function next(auto) {
  // A double tap on "Check" must not skip the reveal.
  if (!checked.value || moving || phase.value !== 'play' || (!auto && Date.now() - checkedAt < 400)) return;
  if (scores.value.length === ROUND) return finish();
  moving = true;
  silence();
  const item = upcoming.value ?? await coming;
  moving = false;
  if (item && alive && phase.value === 'play') ask(item);
}

function finish() {
  silence();
  phase.value = 'over';
  note('Mashup', { result: `${total.value} of ${BEST}, ${perfect.value} perfect pairs` });
  record('mashup', { score: total.value, own: friend.own });
  isNew.value = total.value > best.value;
  if (isNew.value) writeSaved(friend.key('mashupBest'), total.value);
  friend.again();
  newDeck();
}

/** A clean start, for whatever the address asks for now. */
function arrive() {
  silence();
  forget();
  scores.value = [];
  isNew.value = copied.value = false;
  phase.value = 'ready';
  friend.open();
  best.value = readSaved(friend.key('mashupBest', friend.next), 0);
  newDeck();
}

/** Plays a mashup again from the end card. */
function again(i) {
  const was = heard.value;
  silence();
  if (was === i) return;
  heard.value = i;
  sound.play(history.value[i].url, { onError: () => { heard.value = -1; } });
  timer = setTimeout(silence, 10500);
}

async function share() {
  copied.value = await shareOrCopy(shareText(settings['heardle-name'], scores.value, settings['site-url']), friend.own ? choice.mark : '');
}

const total = computed(() => scores.value.reduce((a, b) => a + b, 0));
const perfect = computed(() => scores.value.filter((s) => s === 2).length);
const last = computed(() => scores.value.at(-1));
const number = computed(() => Math.min(ROUND, scores.value.length + (checked.value ? 0 : 1)));
const rows = computed(() => !round.value ? [] : round.value.options.map((song) => {
  const role = round.value.ids.indexOf(song.id), chosen = picks.value.includes(song.id);
  const kind = !checked.value ? (chosen ? 'chosen' : '') : role < 0 ? (chosen ? 'wrong' : 'dim') : chosen ? 'right' : 'unpicked';
  return { id: song.id, title: song.title, kind, chosen, role: checked.value && role >= 0 ? ROLES[role] : '', sounding: role >= 0 && role === solo.value };
}));

watch(phase, (p) => { if (p !== 'play') silence(); });

function keys(e) {
  if (phase.value !== 'play' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  const song = round.value.options[Number(e.key) - 1];
  if (song) return choose(song.id);
  // Enter on a title (or on nothing) checks or moves on; other buttons keep their own Enter.
  const at = document.activeElement;
  if (e.key !== 'Enter' || (at !== document.body && !at?.closest('.choices'))) return;
  if (checked.value) { e.preventDefault(); next(); }
  else if (picks.value.length === 2) { e.preventDefault(); check(); }
}
const EVENTS = ['popstate', 'hashchange'];
onMounted(() => { document.addEventListener('keydown', keys); arrive(); });
onUnmounted(() => {
  alive = false;
  silence();
  drop(...urls);
  document.removeEventListener('keydown', keys);
});
function retry() { silence(); phase.value = 'ready'; newDeck(); }
</script>

<template>
  <main class="game mashup" :class="{ 'play play-area has-button': phase === 'play' }">
    <template v-if="phase === 'play'">
      <h1 class="sr">Mashup</h1>
      <ClockLine :score="`${total} ${total === 1 ? 'point' : 'points'}`" :seconds="`${number}/${ROUND}`" :hurry="false" :best="friend.aim(best)" :share="scores.length / ROUND"/>
      <div class="view">
        <div v-if="checked" class="count">
          <p role="status"><span>{{ ['Not this time', 'One song', 'Both songs'][last] }}</span><b v-if="last">+{{ last }}</b></p>
          <SongReport :key="round.file" game="Mashup" :song="history.at(-1).titles.join(' + ')" from="mashup" :clip="round.file" :about="round.file" :reasons="WRONG"/>
        </div>
        <button v-else class="play" :class="{ on }" :aria-label="on ? 'Stop' : 'Play'" @click="flip"><Icon :name="on ? 'stop' : 'play'"/></button>
      </div>
      <div class="choices" role="group" aria-label="Pick two songs">
        <button v-for="(r, i) in rows" :key="r.id" :class="[r.kind, { sounding: r.sounding }]" :aria-pressed="checked ? undefined : r.chosen" :aria-disabled="checked || undefined" @click="choose(r.id)">
          <kbd aria-hidden="true">{{ i + 1 }}</kbd>
          <span class="text">{{ r.title }}</span>
          <small v-if="r.role" class="role">{{ r.role }}</small>
          <template v-if="r.kind === 'right' || r.kind === 'wrong'">
            <Icon :name="r.kind === 'right' ? 'tick' : 'cross'"/>
            <span class="sr">{{ r.kind === 'right' ? 'Right answer' : 'Your answer, wrong' }}</span>
          </template>
          <template v-else-if="r.kind === 'unpicked'"><Icon name="tick"/><span class="sr">Right answer, not picked</span></template>
        </button>
      </div>
      <div v-if="checked" class="under">
        <MixButtons :key="round.file" :file="round.file" :titles="history.at(-1).titles" @used="held = true"/>
        <button class="btn go" @click="next(false)">{{ scores.length === ROUND ? 'See your score' : 'Next' }}</button>
      </div>
      <button v-else class="btn go" :disabled="picks.length !== 2" @click="check">Check</button>
    </template>

    <template v-else-if="phase === 'over'">
      <EndCard :title="friend.title(total, 'Eight mashups')" :number="total" :word="`of ${BEST} points`" :best="best ? `Best ${best}` : ''" :is-new="isNew" @again="start">
        <p>{{ perfect }} perfect {{ perfect === 1 ? 'pair' : 'pairs' }}</p>
        <p v-if="friend.theirs">{{ friend.theirs }}</p>
        <p v-if="friend.blocked">{{ friend.blocked }}</p>
        <template #actions><button v-if="!friend.blocked" class="btn" @click="friend.send(total)">{{ friend.sent ? 'Copied' : 'Challenge a friend' }}</button><button class="btn" @click="share">{{ copied ? 'Copied' : 'Share score' }}</button></template>
        <template #after>
          <FeedbackBox game="Mashup"/>
          <section class="part">
            <h3>Your eight mashups</h3>
            <ol class="song-rows">
              <li v-for="(r, i) in history" :key="i" class="mix-row">
                <span class="name">{{ r.titles[0] }} + {{ r.titles[1] }}</span>
                <small>{{ r.got }} of 2</small>
                <button class="hear" :aria-label="`${heard === i ? 'Stop' : 'Play'} mashup ${i + 1}`" @click="again(i)"><Icon :name="heard === i ? 'stop' : 'play'"/></button>
                <MixButtons :file="r.clip" :titles="r.titles"/>
                <SongReport game="Mashup" :song="r.titles.join(' + ')" from="mashup" :clip="r.clip" :about="r.clip" :reasons="WRONG"/>
              </li>
            </ol>
          </section>
          <button class="btn" @click="go('shelfmix')">Mashup Shelf</button>
        </template>
      </EndCard>
    </template>

    <template v-else>
      <div v-if="phase === 'error'" class="intro">
        <h1>Mashup</h1>
        <p>The clips aren't loading. Check your connection and try again.</p>
        <button class="btn go" @click="retry">Try again</button>
      </div>
      <StartCard v-else name="Mashup" :lines="friend.lines(LINES)" :best="best ? `Best ${best}` : ''" keys :waiting="!upcoming" :songs="friend.next?.challenge ? '' : choice.note" @start="start"/>
    </template>
  </main>
</template>

<style scoped>
/* Room for the points and the flag under them */
.view{height:clamp(96px,16dvh,132px)}
/* Only what picking two songs needs: the song playing on its own, and the one that was not picked */
.choices .sounding{border:2px solid var(--text);padding:0 13px}
.choices .unpicked{border:2px solid var(--right);padding:0 13px}
.choices .unpicked.sounding{border-color:var(--text)}
.count p{display:contents}
.count .flag{margin:-8px -8px -8px -4px}
/* Heart and share stand beside the main button */
.under{flex:none;display:flex;gap:10px;width:calc(100% - 32px);max-width:560px;margin:8px auto 0}
.under .go{flex:1;min-width:0}
/* As the hint on a puzzle row */
.role{flex:none;font-size:14px;font-weight:400;white-space:nowrap}
/* On a short screen the result is smaller, so it stays inside the picture */
@media (max-height:600px){
  .mashup .view .count{gap:0;font-size:15px}
  .mashup .view .count b{font-size:24px}
  .under{margin-top:6px}
}
/* Phone on its side: the long end page starts at the top, so the score is seen first */
@media (max-height:500px) and (min-width:560px){
  .under{grid-column:1;grid-row:3;width:100%;margin:0}
  main.game.mashup:not(.play):has(.song-rows){align-content:start;align-items:start;padding-top:8px}
}
</style>
