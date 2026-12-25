// Every bonus game. To add one: a component in components/games/ and one entry here.
// Daily games also say whether today's is `finished`, which fills a square on the games page.
// `key` is its address (#key) and picks its symbol in symbols.js.
import { quizModes } from '@/modes';
import { currentGameState, dayId } from '@/game';
import { allNamed } from '@/named';
import { badges, unseen } from '@/badges';
import { getStats, loadRecord } from '@/stats';
import music from '@/songs';
import { readSaved } from '@/storage';
import { weekId } from '@/today';
import { read } from '@/ghost';
import { read as cupRead, status as cupStatus } from '@/cup';
import { hider } from '@/hider';
import { reviewYear } from '@/year';
import settings from '@/settings/settings.json';
import { can } from '@/needs';
import { catalogue, cupRounds, friend } from '@/catalogue';

const best = (key) => () => { const n = readSaved(key, 0); return n ? `Best ${n}` : 'New'; };
/** Daily games save { day, tries, done, won } under their key. */
const daily = (key) => () => { const s = readSaved(key, null); return s?.day !== dayId ? 'Ready today' : !s.done ? 'In progress' : s.won ? `Got it in ${s.tries.length}` : 'Missed today'; };
const done = (key) => () => { const s = readSaved(key, null); return s?.day === dayId && !!s.done; };
const first = (name) => name?.split(' ')[0];
const timed = () => import('@/components/games/TimedGame.vue');

/** The headings of the replayable games on the Games page. */
export const groups = { ear: 'By ear', mind: 'By heart', play: 'Just for fun' };

// Every game there is, in the order the Games page shows them.
const all = [
    { key: 'daily', name: "Today’s song", pitch: 'Six tries to name it.', daily: true, page: true, finished: () => currentGameState.value.isFinished,
        status: () => currentGameState.value.isFinished ? 'Done' : currentGameState.value.guessed.length ? 'In progress' : 'Ready today' },
    { key: 'cup', name: 'Daily Cup', pitch: 'A few quick rounds from other games.', daily: true, finished: () => cupRead(readSaved('cup', null), dayId, cupRounds.length).done,
        status: () => cupStatus(readSaved('cup', null), dayId, cupRounds.length), component: () => import('@/components/games/DailyCup.vue') },
    { key: 'rapid', group: 'ear', name: 'Rapid', pitch: 'Name as many songs as you can.', status: best('rapidBest'), component: timed, props: { mode: quizModes.rapid } },
    { key: 'backwards', name: 'Backwards', pitch: 'One song a day, played in reverse.', daily: true, finished: () => { const s = readSaved('backwards', null); return s?.day === dayId && (s.won || s.tries.length >= 4); },
        status: () => { const s = readSaved('backwards', null); return s?.day !== dayId || !s.tries.length ? 'Ready today' : s.won ? `Got it in ${s.tries.length}` : s.tries.length < 4 ? 'In progress' : 'Missed today'; },
        component: () => import('@/components/games/BackwardsGame.vue') },
    { key: 'speedrun', group: 'mind', name: 'Album Speedrun', pitch: 'Tap an album in track order, fast.',
        status: () => { const n = Object.keys(readSaved('albumBests', {})).length; return n ? `${n} ${n === 1 ? 'record' : 'records'}` : 'New'; },
        component: () => import('@/components/games/AlbumRun.vue') },
    { key: 'versions', group: 'ear', name: 'Original or Remix?', pitch: 'Which version are you hearing?', status: best('versionsBest'), component: timed, props: { mode: quizModes.versions } },
    ...(quizModes.duel ? [{ key: 'duel', group: 'ear', name: `${first(settings['heardle-name'])} or ${first(friend)}?`, pitch: 'Whose song is it? One miss ends it.', status: best('duelBest'),
        component: () => import('@/components/games/StreakGame.vue'), props: { mode: quizModes.duel } }] : []),
    { key: 'cover', name: 'Blurry Cover', pitch: 'It gets sharper with each try.', daily: true, finished: done('cover'), status: daily('cover'), component: () => import('@/components/games/BlurryCover.vue') },
    { key: 'stems', name: 'Stems', pitch: 'Drums first, then bass, then melody.', daily: true, finished: done('stems'), status: daily('stems'), component: () => import('@/components/games/Stems.vue') },
    { key: 'connections', name: 'Weekly Connections', pitch: 'Sort 16 songs into 4 groups.', weekly: true, finished: () => { const s = readSaved('connections', null); return s?.week === weekId && !!s.done; },
        status: () => { const s = readSaved('connections', null); return s?.week !== weekId ? 'New this week' : s.done ? (s.won ? 'Solved' : 'Finished') : 'In progress'; },
        component: () => import('@/components/games/Connections.vue') },
    { key: 'ghost', symbol: hider.symbol, name: hider.name, pitch: hider.pitch, daily: true,
        finished: () => read(readSaved('ghost', null), dayId).found, status: () => read(readSaved('ghost', null), dayId).found ? 'Found' : 'Ready today',
        component: () => import('@/components/games/GhostHunt.vue') },
    { key: 'timeline', group: 'mind', name: 'Timeline', pitch: 'Put songs in the order they came out.', status: best('timelineBest'), component: () => import('@/components/games/Timeline.vue') },
    { key: 'misses', group: 'ear', name: 'Songs You Miss', pitch: 'Practice the ones that get past you.',
        status: () => { const n = Object.keys(readSaved('misses', {})).length; return n ? `${n} to learn` : 'New'; }, component: () => import('@/components/games/SongsYouMiss.vue') },
    { key: 'blip', group: 'ear', name: 'Blip', pitch: 'Name a song from half a second.', status: best('blipBest'), component: () => import('@/components/games/Blip.vue') },
    { key: 'oddone', group: 'mind', name: 'Odd One Out', pitch: 'Three belong together. One doesn’t.', status: best('oddoneBest'), component: () => import('@/components/games/OddOne.vue') },
    { key: 'mashup', group: 'ear', name: 'Mashup', pitch: 'Two songs at once. Name both.', status: best('mashupBest'), component: () => import('@/components/games/Mashup.vue') },
    { key: 'match', group: 'ear', name: 'Same Song', pitch: 'Two snippets, one song. Find the pair.', status: best('matchBest'), component: () => import('@/components/games/SameSong.vue') },
    { key: 'drop', group: 'ear', name: 'Call the Drop', pitch: 'It builds. Tap when the drop should hit.', status: best('dropBest'), component: () => import('@/components/games/CallDrop.vue') },
    { key: 'pairs', group: 'play', name: 'Pairs', pitch: 'A memory game you play by ear.', status: () => { const n = readSaved('pairsBest', 0); return n ? `Best ${n} turns` : 'New'; }, component: () => import('@/components/games/Pairs.vue') },
    { key: 'party', group: 'play', name: 'Party', pitch: 'One phone, a room full of friends.', status: () => '2 to 6', component: () => import('@/components/games/Party.vue') },
    { key: 'glass', group: 'play', name: 'Broken Glass', pitch: 'Put a shattered cover back together.', status: () => { const n = Object.keys(readSaved('glassDone', {})).length; return n ? `${n} mended` : 'New'; }, component: () => import('@/components/games/BrokenGlass.vue') },
    { key: 'boss', group: 'play', name: 'Boss Album', pitch: 'A whole album. Turn every tile.',
        status: () => { const n = Object.keys(readSaved('bossRecords', {})).length; return n ? `${n} beaten` : 'New'; }, component: () => import('@/components/games/BossAlbum.vue') },
    { key: 'albumnight', group: 'play', name: 'Album Night', pitch: 'An album in order, a new game each song.',
        status: () => { const n = Object.values(readSaved('albumNights', {})).find((x) => x.results.length < x.rounds.length); return n ? `Track ${n.results.length + 1} of ${n.rounds.length}` : 'New'; }, component: () => import('@/components/games/AlbumNight.vue') },
    { key: 'mixduel', group: 'play', name: 'Mashup Duel', pitch: 'Two mashups. Which is better?',
        status: () => { const n = readSaved('mixDuels', []).length; return n ? `${n} picked` : 'New'; }, component: () => import('@/components/games/MashupDuel.vue') },
    { key: 'showdown', group: 'play', name: 'Showdown', pitch: 'Sixteen songs. Only your favorite is left.', status: () => { const s = readSaved('showdownLast', null); return s?.name ?? 'New'; }, component: () => import('@/components/games/Showdown.vue') },
    ...(reviewYear() ? [{ key: 'year', name: 'Year in Review', pitch: 'Your year of songs, on one page.', keepsake: true,
        status: () => String(reviewYear()), component: () => import('@/components/games/YearReview.vue') }] : []),
    { key: 'songs', name: 'Your Songs', pitch: 'Every song you have named, by album.', keepsake: true,
        status: () => { const n = unseen(myBadges(), readSaved('badges', {})).length; return n ? `${n} new ${n === 1 ? 'badge' : 'badges'}` : `${Object.keys(allNamed()).length} of ${music.length}`; }, component: () => import('@/components/games/YourSongs.vue') },
    { key: 'shelfmix', name: 'Mashup Shelf', pitch: 'Mashups to play, love and share.', keepsake: true,
        status: () => { const n = readSaved('mashupHearts', []).length; return n ? `${n} loved` : 'New'; }, component: () => import('@/components/games/MashupShelf.vue') },
];

/** The games this site has: those with enough to work with (needs.js). */
export const games = all.filter((game) => can(game.key, catalogue));
// A green symbol: a game of the day (or week) that is still open.
for (const game of games) game.live = () => !!(game.daily || game.weekly) && !game.finished();

/** The badges as they stand, for Your Songs and its line on the Games page. */
export const myBadges = () => badges({
    music, hider, named: allNamed(), userStats: readSaved('userStats', []), streak: getStats().maxStreak, record: loadRecord(),
    games: games.filter((g) => !g.keepsake).map((g) => g.key), seen: readSaved('badges', {}),
});
