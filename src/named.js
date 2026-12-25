// Every song the player has ever named, in any game: { song id: day number }. "Your Songs" lists them.
import { readSaved, writeSaved } from '@/storage';
import { dayId } from '@/game';
import music from '@/songs';

export function allNamed() {
    const named = readSaved('named', {});
    // Daily puzzles won before this list existed count too.
    for (const g of readSaved('userStats', [])) if (g?.isFinished && g.song && g.guessed?.at?.(-1)?.isCorrect) named[g.song] ??= g.id;
    return named;
}

/** Call this whenever the player gets a song right. Returns true the first time. */
export function named(id) {
    if (!music.some((song) => song.id === id)) return false; // an extra version is not a song of its own
    const list = readSaved('named', {});
    if (id in list) return false;
    writeSaved('named', { ...list, [id]: dayId });
    return true;
}
