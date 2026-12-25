<script setup>
// The Stats dialog: totals, today's song, then a row for every other game, which opens for its details.
// Props: at (the page the dialog was opened on; that game's row starts open).
import { nextTick, onMounted, ref } from 'vue';
import { games, groups } from '@/games';
import { getStats, loadRecord, now } from '@/stats';
import { readSaved } from '@/storage';
import { allNamed } from '@/named';
import { kindOf, running, sinceText, stats, totals } from '@/record';
import music from '@/songs';
import extras from '@/settings/extras.json';
import DailyStats from '@/components/DailyStats.vue';
import Tally from '@/components/Tally.vue';
import GameIcon from '@/components/ui/GameIcon.vue';

const props = defineProps({ at: String });

const record = loadRecord(), today = now();
const date = sinceText(record.since), since = `Counting since ${date}.`;
const saved = readSaved('userStats', []);
const puzzles = (Array.isArray(saved) ? saved : []).filter((g) => g?.isFinished).map((g) => g.id);
const all = totals(record, puzzles);
const top = [[all.rounds, 'Rounds'], [all.days, 'Days'], [Object.keys(allNamed()).length, 'Songs named'], [getStats().streak, 'Daily streak']];

const plural = (n, word, words = `${word}s`) => `${n} ${n === 1 ? word : words}`;
const songName = (id) => music.find((s) => s.id === id)?.title;
const clock = (ms) => {
  const s = ms / 1000;
  return s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};

/** An album run's key is its name, with "|A" or "|B" for half of a long one. */
function albumName(key) {
  const [name, side] = key.split('|');
  const long = extras.albums.find((a) => a.name === name)?.songs.length > 10;
  return side ? `${name}, side ${side}` : long ? `${name}, full album` : name;
}

/** The last scores as little bars, the best of them marked with its number. */
function spark(e, low) {
  if (e.last.length < 2) return null;
  const most = Math.max(...e.last, 1), best = (low ? Math.min : Math.max)(...e.last), mark = e.last.lastIndexOf(best);
  return {
    label: `Last ${e.last.length} scores, oldest first: ${e.last.join(', ')}. Best of them: ${best}.`,
    bars: e.last.map((n, i) => ({ height: Math.max(4, n / most * 100), best: n === best, mark: i === mark ? n : null })),
    title: `Last ${e.last.length} scores`,
  };
}

function scorePart(key, e) {
  const { low } = kindOf(key);
  return {
    numbers: [[e.n, 'Rounds'], [e.best ?? '–', low ? 'Fewest turns' : 'Best'], [e.c ? Math.round(e.sum / e.c * 10) / 10 : '–', 'Average']],
    spark: spark(e, low),
    notes: e.own ? ['Rounds with your own choice of songs don’t count toward best or average.'] : [],
  };
}

/** What a row says, and what it shows when open. */
function describe(game) {
  const key = game.key, { kind, low, tries } = kindOf(key), e = stats(record, key);
  if (kind === 'daily' || kind === 'weekly') {
    const weekly = kind === 'weekly', played = e.day === (weekly ? today.week : today.day);
    const at = e.dist.findLastIndex((n) => n);
    // Which bar is today's: read from today's save.
    const s = played ? readSaved(key, null) : null;
    const mine = !s ? -1 : !s.won ? tries : weekly ? s.guesses?.length - s.found?.length : s.tries?.length - 1;
    return {
      told: e.n ? `Won ${e.won} of ${e.n}` : 'New',
      parts: e.n && at >= 0 ? [{
        numbers: [[e.n, 'Played'], [Math.round(e.won / e.n * 100), 'Won %'], [e.run, 'Streak'], [e.max, 'Best streak']],
        title: weekly ? 'Mistakes when solved' : 'Guess distribution',
        bars: e.dist.map((n, i) => ({ label: i === tries ? 'Missed' : weekly ? i : i + 1, n, today: i === mine })),
      }] : [],
      counted: true,
    };
  }
  if (kind === 'time') {
    const glass = key === 'glass';
    const rows = Object.entries(e.items).filter(([, item]) => item.best)
      .sort(([a], [b]) => (glass ? a - b : a.localeCompare(b)))
      .map(([name, item]) => ({ name: glass ? `${name} pieces` : albumName(name), value: glass ? plural(item.best, 'swap') : clock(item.best) }));
    return {
      told: rows.length ? plural(rows.length, 'record') : e.n ? plural(e.n, 'round') : 'New',
      parts: rows.length || e.n ? [{ numbers: [[e.n, 'Rounds'], [rows.length, 'Records'], ...(glass ? [[e.mended, 'Covers mended']] : [])], rows }] : [],
      counted: true,
    };
  }
  if (kind === 'showdown') {
    const rows = e.wins.slice(0, 5).map(([id, n]) => ({ name: songName(id), value: plural(n, 'win') })).filter((r) => r.name);
    const last = songName(e.lastWon.id) ?? e.lastWon.name;
    return {
      told: e.n ? `Played ${e.n === 1 ? 'once' : `${e.n} times`}` : 'New',
      parts: e.n ? [{ numbers: [[e.n, 'Played'], [e.wins.length, 'Winners']], title: 'Most often the winner', rows, notes: last ? [`Last winner: ${last}`] : [] }] : [],
    };
  }
  if (kind === 'played') return { told: e.n ? plural(e.n, 'game') : 'New', parts: e.n ? [{ numbers: [[e.n, 'Games']] }] : [], counted: true };
  if (kind === 'found') {
    return {
      told: e.total ? `${e.total} found` : 'Not found yet',
      parts: e.total ? [{ numbers: [[e.total, 'Found'], [running(e, today.day), 'Days in a row'], [e.max, 'Most in a row']] }] : [],
      counted: true,
    };
  }
  // Rapid has a second record for hard mode.
  const hard = key === 'rapid' ? stats(record, 'rapidHard') : null;
  const played = (x) => x && (x.n || x.best !== undefined);
  const best = e.best ?? hard?.best;
  return {
    told: best > 0 ? `Best ${best}${low ? ' turns' : ''}` : e.n + (hard?.n ?? 0) ? plural(e.n + (hard?.n ?? 0), 'round') : 'New',
    parts: [...(played(e) ? [scorePart(key, e)] : []), ...(played(hard) ? [{ head: 'Hard mode', ...scorePart('rapidHard', hard) }] : [])],
    counted: true,
  };
}

// The same order and headings as the Games page. Keepsakes have nothing to count.
const shown = games.filter((g) => g.key !== 'daily' && !g.keepsake);
const sections = [
  ['Today', shown.filter((g) => g.daily || g.weekly)],
  ...Object.entries(groups).map(([key, name]) => [name, shown.filter((g) => g.group === key)]),
  ['More', shown.filter((g) => !g.daily && !g.weekly && !groups[g.group])],
].filter(([, list]) => list.length).map(([name, list]) => [name, list.map((g) => ({ key: g.key, name: g.name, ...describe(g) }))]);

const open = ref(shown.some((g) => g.key === props.at) ? props.at : '');
const root = ref();
const row = (key) => root.value?.querySelector(`[data-game="${key}"]`);

// Closing the row above must not carry the tapped one out of sight.
async function toggle(key) {
  open.value = open.value === key ? '' : key;
  await nextTick();
  row(key)?.scrollIntoView({ block: 'nearest' });
}
// The dialog opens after this is drawn, so wait a moment before scrolling it.
onMounted(() => { if (open.value) setTimeout(() => row(open.value)?.scrollIntoView({ block: 'center' })); });
</script>

<template>
  <div ref="root" class="all-stats">
    <div class="numbers totals"><div v-for="[n, name] in top" :key="name"><b>{{ n }}</b><span>{{ name }}</span></div></div>
    <p class="note">Other games are counted since {{ date }}.</p>

    <h3 class="head">Today’s song</h3>
    <DailyStats/>

    <template v-for="[heading, list] in sections" :key="heading">
      <h3 class="head">{{ heading }}</h3>
      <ul>
        <li v-for="game in list" :key="game.key" :data-game="game.key" :class="{ open: open === game.key }">
          <button :aria-expanded="open === game.key" :aria-controls="`stats-${game.key}`" @click="toggle(game.key)">
            <GameIcon :game="game.key"/>
            <span class="words"><span class="what">{{ game.name }}</span><span class="told">{{ game.told }}</span></span>
            <svg class="turn" viewBox="0 0 12 8" width="12" height="8" aria-hidden="true"><path d="M1 1.5 6 6.5l5-5"/></svg>
          </button>
          <div v-if="open === game.key" :id="`stats-${game.key}`" class="detail">
            <p v-if="!game.parts.length">Finish a round and it shows here.</p>
            <section v-for="(part, i) in game.parts" :key="i">
              <h4 v-if="part.head">{{ part.head }}</h4>
              <Tally :numbers="part.numbers" :title="part.title" :bars="part.bars"/>
              <template v-if="part.spark">
                <h3>{{ part.spark.title }}</h3>
                <div class="spark" role="img" :aria-label="part.spark.label">
                  <span v-for="(bar, n) in part.spark.bars" :key="n" :class="{ best: bar.best }" :style="{ height: `${bar.height}%` }"><b v-if="bar.mark !== null">{{ bar.mark }}</b></span>
                </div>
              </template>
              <template v-if="part.rows?.length">
                <h3 v-if="part.title">{{ part.title }}</h3>
                <ul class="records"><li v-for="r in part.rows" :key="r.name"><span>{{ r.name }}</span><b>{{ r.value }}</b></li></ul>
              </template>
              <p v-for="line in part.notes" :key="line" class="note">{{ line }}</p>
            </section>
            <p v-if="game.counted" class="note">{{ since }}</p>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.totals { padding: 12px 0; border-block: 1px solid var(--border); }
.totals b { font-size: 22px; }
.note { margin-top: 8px; font-size: 14px; line-height: 1.35; color: var(--quiet); }
.head { margin: 26px 0 12px; font-size: 18px; }
ul { display: flex; flex-direction: column; }
li[data-game] { scroll-margin: 8px; border-bottom: 1px solid var(--border); }
button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 8px 0; text-align: left; }
.words { display: flex; flex: 1; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 10px; min-width: 0; }
.what { font-size: 17px; font-weight: 700; line-height: 1.3; }
.told { margin-left: auto; font-size: 14px; font-weight: 600; color: var(--ink); white-space: nowrap; }
.turn { flex: none; fill: none; stroke: var(--quiet); stroke-width: 2; }
li.open .turn { transform: rotate(180deg); }
.detail { padding: 4px 0 14px; }
.detail > p:first-child { font-size: 15px; }
section + section { margin-top: 20px; }
h4 { margin-bottom: 10px; font-size: 16px; }
.detail :deep(.numbers) { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: 1fr; }
.spark { display: flex; align-items: flex-end; gap: 3px; height: 52px; margin-top: 22px; border-bottom: 1px solid var(--border); }
.spark span { position: relative; flex: 1; max-width: 16px; background: var(--border); }
.spark span.best { background: var(--ink); }
.spark b { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); font-size: 14px; line-height: 1.4; }
.records { gap: 0; margin-top: 12px; }
.detail h3 + .records { margin-top: 0; }
.records li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 15px; line-height: 1.35; }
.records li:last-child { border-bottom: 0; }
.records span { min-width: 0; overflow-wrap: anywhere; }
.records b { flex: none; }
</style>
