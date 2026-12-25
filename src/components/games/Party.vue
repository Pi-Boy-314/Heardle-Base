<script setup>
// Party mode: one phone, 2 to 6 players, a question each in turn; a miss can be stolen. Rules: party.js.
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue';
import music from '@/songs';
import { quizModes } from '@/modes';
import { SelectedMusic } from '@/game';
import { choiceFor } from '@/pool';
import { baseTitle, randomPart } from '@/rapid';
import { advance, answerPoints, double, give, NAME_MAX, newGame, partyDeck, player, playerName, PLAYERS, round, ROUNDS, SECONDS, setup, standings, stealPoints, turns } from '@/party';
import { readSaved, writeSaved } from '@/storage';
import { note } from '@/playtest';
import { calm } from '@/prefs';
import { finish } from '@/stats';
import * as sound from '@/sound';
import AnswerList from '@/components/ui/AnswerList.vue';
import ClockLine from '@/components/ui/ClockLine.vue';
import StartCard from '@/components/ui/StartCard.vue';
import FeedbackBox from '@/components/FeedbackBox.vue';
import NextUp from '@/components/NextUp.vue';

const NAME = 'Party';
const RULES = ['Take turns naming a song from six titles.', 'The quicker you are, the more points.', 'Miss it and the others can steal.'];
// Six of the theme's seven colors, in an order that keeps neighbors apart.
const color = (i) => ({ '--player': `var(--c${[0, 4, 3, 2, 6, 1][i]})` });

const saved = setup(readSaved('partyNames', null));
const names = reactive(saved.names);
const count = ref(saved.count), rounds = ref(ROUNDS[0]);
// Rapid's choice of songs from Settings: the party asks the way Rapid does.
const choice = computed(() => {
  const need = count.value * rounds.value;
  return choiceFor('rapid', (songs) => new Set(songs.map((s) => baseTitle(s.title))).size >= need);
});

const phase = ref('setup'); // setup, pass, ask, steal (who?), take (their pick), reveal, standings, podium
const game = shallowRef(null);
const question = shallowRef(null);
const picked = ref(null); // the title chosen, '' when time ran out, null while asking
const missed = ref(''); // what the first player chose
const stealer = ref(null), result = shallowRef(null), broken = ref(false);
const left = ref(SECONDS * 1000), grown = ref(false);
const root = ref();
const heard = new Set(); // across games, so that "Play again" brings new songs
let songs = [], deck = [], timer, later, until = 0, since = 0, failures = 0, mine;

const me = computed(() => game.value ? player(game.value) : 0);
const name = computed(() => game.value?.names[me.value] ?? '');
const last = computed(() => !!game.value && double(game.value) === 2);
const others = computed(() => (game.value?.names ?? []).map((n, i) => ({ n, i })).filter((o) => o.i !== me.value));
const five = computed(() => question.value.options.filter((o) => o.id !== missed.value));
const rows = computed(() => game.value ? standings(game.value.points) : []);
const most = computed(() => Math.max(1, ...(game.value?.points ?? [])));
const winners = computed(() => rows.value.filter((r) => r.place === 1));
// Second, first, third: as they stand on a podium.
const steps = computed(() => [rows.value[1], rows.value[0], rows.value[2]].filter(Boolean));
const song = computed(() => question.value?.song);
const progress = computed(() => game.value ? game.value.turn / turns(game.value) : 0);

/** Moves on. Focus follows to the main button, for the keyboard. */
function show(next) {
  phase.value = next;
  since = Date.now();
  scrollTo(0, 0);
  nextTick(() => root.value?.querySelector('[data-first]')?.focus({ preventScroll: true }));
}
/** A second tap of a double tap must not press whatever has just appeared under the finger. */
const ready = () => Date.now() - since > 350;
function hush() {
  clearInterval(timer);
  clearTimeout(later);
  sound.stop();
}

function start() {
  count.value = Math.min(PLAYERS.max, Math.max(PLAYERS.min, count.value));
  names.forEach((n, i) => { names[i] = playerName(n, i); });
  writeSaved('partyNames', names.slice(0, count.value));
  again();
}
/** A new game with the same players. */
function again() {
  hush();
  game.value = newGame(names.slice(0, count.value), rounds.value);
  mine = choice.value;
  // Never today's song, finished or not: the others in the room have not played it.
  const playable = music.filter((s) => s.id !== SelectedMusic.id);
  const chosen = mine.only(playable);
  songs = new Set(chosen.map((s) => baseTitle(s.title))).size >= turns(game.value) ? chosen : playable;
  deck = partyDeck(songs, { heard, lean: mine.first });
  pass();
}
function next() {
  const asked = deck.shift();
  deck.push(asked);
  question.value = quizModes.rapid.ask(asked, (round(game.value) - 1) * 4, songs, randomPart());
  fetch(question.value.url(question.value.part)).catch(() => {});
}
function pass() {
  picked.value = result.value = stealer.value = null;
  missed.value = '';
  next();
  show('pass');
}

/** Straight from the tap, so iPhones allow the sound. */
function listen() {
  const q = question.value;
  left.value = SECONDS * 1000;
  until = 0;
  // The countdown starts when the clip is heard, or after a moment if it never says so.
  const begin = () => {
    if (question.value !== q || until || picked.value !== null) return;
    until = Date.now() + SECONDS * 1000;
    clearInterval(timer);
    timer = setInterval(tick, 50);
  };
  clearTimeout(later);
  later = setTimeout(begin, 2500);
  sound.play(q.url, {
    part: q.part, next: q.next,
    onStart: () => { failures = 0; begin(); },
    onError: (e) => {
      if (question.value !== q || picked.value !== null || !['ask', 'steal', 'take'].includes(phase.value)) return;
      if (phase.value !== 'ask') return sound.stop();
      hush();
      next();
      if (e?.name === 'NotAllowedError' || ++failures >= 3) { failures = 0; broken.value = true; show('pass'); }
      else listen();
    },
  });
}
function turn() {
  if (!ready()) return;
  broken.value = false;
  heard.add(song.value.id);
  show('ask');
  listen();
}
function tick() {
  left.value = Math.max(0, until - Date.now());
  if (!left.value) answer('');
}
function answer(id) {
  if (picked.value !== null || !ready()) return;
  const now = Date.now(), ms = until ? now - (until - SECONDS * 1000) : 0;
  if (id && until && now > until) id = '';
  clearInterval(timer);
  clearTimeout(later);
  picked.value = id;
  const right = id === question.value.right;
  note(NAME, { song: song.value.title, right, ms });
  if (right) {
    const gain = answerPoints(ms, double(game.value));
    game.value = give(game.value, me.value, gain);
    result.value = { by: me.value, gain };
  } else missed.value = id;
  later = setTimeout(right ? reveal : () => show('steal'), 1000);
}
function claim(i) {
  if (!ready()) return;
  stealer.value = i;
  picked.value = null;
  show('take');
}
function take(id) {
  if (picked.value !== null || !ready()) return;
  picked.value = id;
  if (id === question.value.right) {
    const gain = stealPoints(game.value);
    game.value = give(game.value, stealer.value, gain);
    result.value = { by: stealer.value, gain, stolen: true };
  }
  later = setTimeout(reveal, 1000);
}
function reveal() {
  hush();
  show('reveal');
}
function onward() {
  if (!ready()) return;
  const step = advance(game.value);
  game.value = step.game;
  if (step.then === 'pass') return pass();
  if (step.then === 'podium') {
    finish('party', {});
    note(NAME, { result: `${game.value.names.length} players, ${game.value.rounds} rounds` });
    return show('podium');
  }
  grown.value = calm();
  show('standings');
  // Drawn once at last round's length, then they grow.
  requestAnimationFrame(() => requestAnimationFrame(() => { grown.value = true; }));
}
function onwardRound() { if (ready()) pass(); }
const share = (i) => `${(grown.value ? game.value.points[i] : game.value.before[i]) / most.value * 100}%`;
const replay = () => { if (ready()) again(); };
function change() { hush(); game.value = null; show('setup'); }

watch([count, rounds], () => writeSaved('partyNames', names.slice(0, count.value)));
const rename = () => writeSaved('partyNames', names.map(playerName).slice(0, count.value));

function keys(e) {
  if (e.key === 'Enter' && document.activeElement === document.body && !document.querySelector('dialog[open]'))
    root.value?.querySelector('[data-first]')?.click();
}
onMounted(() => document.addEventListener('keydown', keys));
onUnmounted(() => { document.removeEventListener('keydown', keys); hush(); });
</script>

<template>
  <main ref="root" class="game party" :class="{ 'play play-area': phase === 'ask' || phase === 'take', turnover: phase === 'pass' || phase === 'steal' }">
    <template v-if="phase === 'setup'">
      <StartCard :name="NAME" :lines="RULES" :songs="choice.note" @start="start">
        <div class="seats">
          <h3 id="seats">Players</h3>
          <button type="button" class="btn step" aria-label="One player fewer" :disabled="count <= PLAYERS.min" @click="count--">−</button>
          <b aria-live="polite">{{ count }}</b>
          <button type="button" class="btn step" aria-label="One player more" :disabled="count >= PLAYERS.max" @click="count++">+</button>
        </div>
        <ul class="names" aria-labelledby="seats">
          <li v-for="(_, i) in count" :key="i" :style="color(i)">
            <i class="chip" aria-hidden="true"/>
            <input v-model="names[i]" :maxlength="NAME_MAX" :aria-label="`Name of player ${i + 1}`" autocomplete="off" autocapitalize="words" enterkeyhint="done"
                   @focus="$event.target.select()" @change="rename" @blur="names[i] = playerName(names[i], i)" @keydown.enter="$event.target.blur()">
          </li>
        </ul>
        <h3 id="rounds">Rounds</h3>
        <div class="three" role="group" aria-labelledby="rounds">
          <button v-for="n in ROUNDS" :key="n" type="button" class="btn" :class="{ chosen: rounds === n }" :aria-pressed="rounds === n" @click="rounds = n">{{ n }}</button>
        </div>
      </StartCard>
    </template>

    <template v-else-if="phase === 'pass'">
      <div class="turn" :style="color(me)">
        <p class="quiet">Round {{ round(game) }} of {{ game.rounds }}</p>
        <i class="chip big" aria-hidden="true"/>
        <h1><span>Pass the phone to</span> <b>{{ name }}</b></h1>
        <p v-if="last" class="twice">Last round. Points count double.</p>
        <p v-if="broken" class="problem" role="alert">The clip didn’t load. Check your connection.</p>
        <button class="btn go" data-first @click="turn">Start</button>
      </div>
    </template>

    <template v-else-if="phase === 'ask' || phase === 'take'">
      <h1 class="sr">{{ NAME }}</h1>
      <ClockLine v-if="phase === 'ask'" key="ask" :score="last ? 'Double' : `Round ${round(game)}/${game.rounds}`" :seconds="Math.ceil(left / 1000)"
                 :best="`${game.points[me]} points`" :share="left / (SECONDS * 1000)" :hurry="left <= 5000"/>
      <ClockLine v-else key="take" score="Steal!" :seconds="stealPoints(game)" best="points" :hurry="false"/>
      <div class="view">
        <p v-if="picked !== null" class="said" role="status">{{ picked === question.right ? 'Right' : picked === '' ? 'Time’s up' : 'Not that one' }}</p>
      </div>
      <h2 class="about" :style="color(phase === 'ask' ? me : stealer)">
        <i class="chip" aria-hidden="true"/> {{ phase === 'ask' ? name : game.names[stealer] }}, which song?
      </h2>
      <AnswerList v-if="phase === 'ask'" key="six" :options="question.options" :right="picked === question.right ? question.right : null"
                  :picked="picked ?? ''" :locked="picked !== null" @pick="answer"/>
      <AnswerList v-else key="five" :options="five" :right="picked === question.right ? question.right : null"
                  :picked="picked ?? ''" :locked="picked !== null" @pick="take"/>
    </template>

    <template v-else-if="phase === 'steal'">
      <div class="turn">
        <p class="quiet">{{ picked === '' ? `${name} ran out of time.` : `${name} missed it.` }}</p>
        <h1><b>Steal!</b></h1>
        <p>Shout the title. Tap who said it first.</p>
        <div class="who" :class="{ two: others.length > 3 }">
          <button v-for="o in others" :key="o.i" class="btn" :style="color(o.i)" @click="claim(o.i)"><i class="chip" aria-hidden="true"/> {{ o.n }}</button>
        </div>
        <button class="btn nobody" data-first @click="ready() && reveal()">Nobody</button>
      </div>
    </template>

    <template v-else-if="phase === 'reveal'">
      <div class="answer-was">
        <img v-if="song.art" :src="song.art" alt="" width="160" height="160">
        <h1>{{ song.title }}</h1>
        <p class="quiet">{{ song.album === 'Single' ? 'Single' : song.album }}</p>
        <p class="gain" role="status" :style="result ? color(result.by) : null">
          <template v-if="result"><i class="chip" aria-hidden="true"/> {{ game.names[result.by] }} {{ result.stolen ? 'stole it' : 'got it' }}: +{{ result.gain }}</template>
          <template v-else>No points this time</template>
        </p>
      </div>
      <button class="btn go wide" data-first @click="onward">Next</button>
    </template>

    <template v-else-if="phase === 'standings'">
      <div class="table">
        <h1>After round {{ round(game) - 1 }}</h1>
        <ol class="ranks">
          <li v-for="r in rows" :key="r.i" :style="color(r.i)">
            <span class="place">{{ r.place }}</span><span class="who-is">{{ game.names[r.i] }}</span><b>{{ r.points }}</b>
            <span class="track" aria-hidden="true"><i :class="{ calm: calm() }" :style="{ width: share(r.i) }"/></span>
          </li>
        </ol>
        <p v-if="last" class="twice">Last round counts double.</p>
      </div>
      <button class="btn go wide" data-first @click="onwardRound">{{ last ? 'Last round' : 'Next round' }}</button>
    </template>

    <template v-else>
      <div class="table">
        <h1 class="winner">{{ winners.length === 1 ? `${game.names[winners[0].i]} wins` : 'It’s a tie' }}</h1>
        <ol class="podium">
          <li v-for="r in steps" :key="r.i" :style="color(r.i)" :data-place="r.place">
            <span class="who-is">{{ game.names[r.i] }}</span>
            <b>{{ r.points }}</b>
            <span class="block"><span class="sr">Place </span>{{ r.place }}</span>
          </li>
        </ol>
        <ol v-if="rows.length > 3" class="ranks rest">
          <li v-for="r in rows.slice(3)" :key="r.i" :style="color(r.i)">
            <span class="place">{{ r.place }}</span><span class="who-is">{{ game.names[r.i] }}</span><b>{{ r.points }}</b>
          </li>
        </ol>
      </div>
      <div class="actions">
        <button class="btn go" data-first @click="replay">Play again</button>
        <button class="btn" @click="change">Change players</button>
        <NextUp><FeedbackBox :game="NAME"/></NextUp>
      </div>
    </template>
  </main>
</template>

<style scoped>
main.party > :is(.table, .turn, .answer-was, .wide) { width: calc(100% - 32px); max-width: 560px; margin-inline: auto; flex: none; }
.wide { margin-top: 10px; }
.quiet { color: var(--quiet); font-size: 15px; }
.twice { font-weight: 700; }
/* A player's color: a small square, always beside the name */
.chip { display: inline-block; flex: none; width: 16px; height: 16px; border-radius: 3px; background: var(--player); vertical-align: -2px; }
.chip.big { width: 80px; height: 80px; }

.seats { display: flex; align-items: center; gap: 10px; }
.seats h3 { margin: 0 auto 0 0; }
.seats b { min-width: 20px; font-size: 22px; text-align: center; }
.step { width: 48px; font-size: 24px; }
.names { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; }
.names li { display: flex; align-items: center; gap: 10px; }
.names input { flex: 1; min-width: 0; height: 48px; padding: 0 12px; background: var(--page); border: 1px solid var(--field); border-radius: 3px; font-size: 17px; }
.three .btn.chosen { border-color: var(--text); }

/* The two cards that change hands fill the screen */
main.party > .turn { flex: 1 0 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; text-align: center; }
.turn h1 { font-size: 22px; line-height: 1.3; max-width: 100%; }
.turn h1 span { display: block; font-weight: 600; }
.turn h1 b { display: block; font-size: 40px; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
.turn > .btn { align-self: stretch; }
.turn > .btn.go { height: 64px; margin-top: 12px; font-size: 20px; }
.who { display: grid; align-self: stretch; gap: 10px; }
.who.two { grid-template-columns: 1fr 1fr; }
.who .btn { height: 56px; min-width: 0; overflow: hidden; }
.nobody { margin-top: 8px; }

.answer-was { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
.answer-was img { width: 160px; height: 160px; margin-bottom: 8px; border-radius: 3px; }
.answer-was h1 { max-width: 100%; overflow-wrap: anywhere; }
.gain { align-self: stretch; margin-top: 10px; padding-top: 14px; border-top: 1px solid var(--border); font-size: 18px; font-weight: 700; }

.ranks { display: flex; flex-direction: column; gap: 14px; margin-top: 16px; }
.ranks li { display: grid; grid-template-columns: 22px 1fr auto; gap: 4px 8px; align-items: baseline; font-size: 17px; font-weight: 700; }
.place { color: var(--quiet); font-size: 15px; }
.who-is { min-width: 0; overflow-wrap: anywhere; }
.track { grid-column: 2 / -1; height: 14px; background: var(--well); }
.track i { display: block; height: 100%; background: var(--player); transition: width 1.2s ease-out; }
.track i.calm { transition: none; }
.ranks + .twice { margin-top: 16px; }

.winner { text-align: center; overflow-wrap: anywhere; }
.podium { display: flex; align-items: flex-end; justify-content: center; gap: 8px; margin-top: 18px; }
.podium li { display: flex; flex-direction: column; align-items: center; flex: 1; max-width: 150px; min-width: 0; text-align: center; }
.podium .who-is { max-width: 100%; font-size: 14px; font-weight: 700; line-height: 1.25; }
.podium b { font-size: 22px; font-weight: 800; }
.block { display: flex; justify-content: center; align-self: stretch; height: 40px; padding-top: 6px; border-radius: 3px 3px 0 0; background: var(--player); color: #fff; font-size: 22px; font-weight: 800; }
[data-place="1"] .block { height: 104px; }
[data-place="2"] .block { height: 68px; }
.rest { gap: 10px; }
@media (max-width: 359px) { .podium { gap: 4px; margin-inline: -12px; } }
.actions { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; width: calc(100% - 32px); max-width: 560px; margin-inline: auto; }

@media (max-height: 600px) {
  .turn { gap: 10px; }
  main.party > .turn { padding: 14px; gap: 10px; }
  .chip.big { width: 56px; height: 56px; }
  .answer-was img { width: 120px; height: 120px; }
  .who .btn { height: 48px; }
  .nobody { margin-top: 0; }
}
/* Cards in one column on a phone on its side too */
@media (max-height: 500px) and (min-width: 560px) {
  main.party:not(.play) { display: flex; }
}
</style>
