// What the quiz games ask. TimedGame.vue runs the one-minute ones (rules in round.js);
// StreakGame.vue gives every question its own countdown, and one miss ends the run.
//
// load()                        the songs to ask about (may come over the network)
// deck(pool, random)            those songs in the order they will be asked
// ask(song, score, pool, part, random)  { url(part), part, options: [{ id, label }], right, title?, reveal? }
//
// Runs that can be sent to a friend (challenge.js) load the full list, the same for everyone, and then:
// enough(songs)                 can it be played with only these (the player's choice of albums)?
// (`lean`, in deck, puts a shuffled list in the order to take from when newer songs are favored.)
// fits(song, out, pool)         may this song be asked when the ids in `out` may not be used?
// without(options, out, pool, random)  the choices without those ids
// For them `score` is the question's number, so that two players get the same choices.
// The streak game (Whose song?) loads everything too; `same` is this game's id for a song, or for its twin.
import settings from '@/settings/settings.json';
import audioNames from '@/settings/audio.json';
import extras from '@/settings/extras.json';
import music, { everyVersion } from '@/songs';
import { swapOut } from '@/challenge';
import { baseTitle, duelDeck, lookalikes, makeQuestion, nextPart, randomPart, shuffled, versionGroups, versionName } from '@/rapid';
import { titles } from '@/prefs';
import { siteUrl } from '@/playtest';

const own = (song) => (part) => `/audio/${audioNames[song.id]}-${part}.m4a`;
const me = settings['heardle-name'];
const friendSite = settings['related-heardles'][0];
const friend = friendSite?.name.replace(' Heardle', '');

const rapid = {
    key: 'rapid',
    name: 'Rapid mode',
    title: 'Rapid',
    lines: ['You hear a random moment of a song.', 'Pick its title from six.', 'A miss locks you out for 3 seconds.'],
    hardLines: ['You hear a random moment of a song.', 'Type its title.', 'A miss locks you out for 3 seconds.'],
    hard: true,
    load: async () => music,
    deck: (pool, random, lean = (list) => list) => lean(shuffled(pool, random)),
    enough: (songs) => titles(songs) >= 8,
    fits: (song, out) => !out.has(song.id),
    without: (options, out, pool, random) => swapOut(options, out, shuffled(pool, random)),
    ask(song, score, pool, part = randomPart(), random = Math.random) {
        const { answer, options } = makeQuestion(song, pool, { near: lookalikes(score), released: extras.released, random });
        return { url: own(answer), part, next: nextPart, options: options.map(({ id, title }) => ({ id, label: title })), right: answer.id, song: answer };
    },
};

const versions = {
    key: 'versions',
    name: 'Original or Remix?',
    title: 'Original or Remix?',
    lines: ["You see a song's name and hear one of its versions.", 'Pick which one it is.', 'A miss locks you out for 3 seconds.'],
    load: async () => versionGroups(everyVersion).flat(),
    enough: (songs) => versionGroups(songs).length >= 4,
    fits: (song, out, pool) => !out.has(song.id) && versionGroups(pool).find((g) => g.includes(song)).filter((s) => !out.has(s.id)).length > 1,
    without: (options, out) => options.filter((option) => !out.has(option.id)),
    // One version of each song before any song comes round again.
    deck: (pool, random, lean = (list) => list) => {
        const left = versionGroups(pool).map((group) => shuffled(group, random)), out = [];
        while (left.some((group) => group.length)) out.unshift(...lean(shuffled(left.filter((group) => group.length).map((group) => group.pop()), random)));
        return out;
    },
    ask(song, score, pool, part = randomPart()) {
        const group = versionGroups(pool).find((g) => g.some((s) => s.id === song.id));
        return {
            title: group[0].title.replace(/\s*[([].*$/, ''),
            url: own(song), part, next: nextPart, options: group.map(({ id, title }) => ({ id, label: versionName(title) })), right: song.id, song,
        };
    },
};

const duel = {
    key: 'duel',
    name: `${me.split(' ')[0]} or ${friend?.split(' ')[0]}?`,
    title: `${me.split(' ')[0]} or ${friend?.split(' ')[0]}?`,
    lines: [`You hear a moment from a song by ${me}, ${friend} or both.`, "Remixes of each other's songs count as both.", 'One miss ends your run, and the timer gets shorter.'],
    secondsFor: (score) => Math.max(4, 8 - Math.floor(score / 4)),
    async load() {
        // The other game's songs and clips come straight from its own site.
        const site = siteUrl(friendSite.url);
        const theirs = await fetch(`${site}songs.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
        const both = new Set(extras.together);
        const mine = music.map((song) => ({ ...song, by: both.has(song.id) ? 'both' : 'me', url: own(song), same: song.id }));
        // A song that is in both games is by both, whatever its credits say.
        const plain = (title) => baseTitle(title) + versionName(title.replace(/\s*\(from .*\)$/i, '')).toLowerCase();
        const here = new Map(mine.map((s) => [plain(s.title), s.id]));
        const others = theirs.map((song) => ({ ...song, by: song.together ? 'both' : 'friend', url: (part) => `${site}audio/${song.audio}-${part}.m4a`, same: here.get(plain(song.title)) }));
        const doubles = new Set(others.filter((s) => s.by === 'both' && here.has(plain(s.title))).map((s) => plain(s.title)));
        return [...mine, ...others.filter((s) => !(s.by === 'both' && doubles.has(plain(s.title))))];
    },
    deck: duelDeck,
    ask: (song, score, pool, part = randomPart()) => ({
        url: song.url, part, next: nextPart, song,
        options: [{ id: 'me', label: me }, { id: 'friend', label: friend }, { id: 'both', label: 'Both of them' }],
        right: song.by,
        reveal: `That was ${song.title}`,
    }),
};

export const quizModes = { rapid, versions, ...(friendSite && { duel }) };
