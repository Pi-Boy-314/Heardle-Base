// Game state, daily song selection, and persistence.
//
// This lives outside main.js on purpose. main.js is the entry point that mounts
// App.vue, and nearly every component needs `currentGameState` -- so when this
// code lived in main.js, main.js -> App.vue -> component -> main.js formed an
// import cycle. It happened to work on a cold load but broke Vite's HMR, so any
// edit during development required a hard reload ("Cannot access 'App' before
// initialization"). Keeping state in its own leaf module removes the cycle.

import { ref, watch } from 'vue'

import settings from '@/settings/settings.json'
import music from '@/songs';
import schedule from '@/settings/schedule.json'
import { dayNumber, songIdForDay } from '@/daily'
import { readSaved, writeSaved } from '@/storage'

const today = () => dayNumber(settings["start-date"], settings["timezone"]);

/** Day number of the puzzle on screen; also the key used in saved stats. */
export const dayId = settings["infinite"] ? 0 : today();

/** Number shown to players. Counts days, so it never repeats or jumps when songs are added. */
export const puzzleNumber = dayId + 1;

/** True once a newer puzzle than the one on screen is available. */
export const isStale = () => !settings["infinite"] && today() !== dayId;

const savedGames = () => {
    const games = readSaved("userStats", []);
    return Array.isArray(games) ? games : [];
};
const savedToday = settings["infinite"] ? undefined : savedGames().find((game) => game?.id === dayId);

const songById = (id) => music.find((song) => song.id === id);

// Someone who has already started today keeps the song they started with, even
// if an update to the song list ships in the middle of the day.
export const SelectedMusic = settings["infinite"]
    ? music[Math.floor(Math.random() * music.length)]
    : songById(savedToday?.song) ?? songById(songIdForDay(schedule, dayId));

export const currentGameState = ref({
    guess: savedToday?.guess ?? 0,
    guessed: savedToday?.guessed ?? [],
    isFinished: savedToday?.isFinished ?? false,
});

// Saved by a watcher, so there is one write per actual change.
watch(currentGameState, ({ guess, guessed, isFinished }) => {
    if (settings["infinite"]) return;
    const game = { id: dayId, song: SelectedMusic.id, guess, guessed, isFinished };
    writeSaved("userStats", [...savedGames().filter((other) => other?.id !== dayId), game]);
}, { deep: true });
