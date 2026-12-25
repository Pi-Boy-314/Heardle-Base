import settings from '@/settings/settings.json'
import { readSaved } from '@/storage'
import { dayId } from '@/game'
import { weekId } from '@/today'
import * as record from '@/record'

/** Totals from every finished daily game. A streak ends on a loss, not on a missed day. */
export function getStats() {
    const saved = readSaved('userStats', []);
    const games = (Array.isArray(saved) ? saved : []).filter((g) => g?.isFinished).sort((a, b) => a.id - b.id);
    const distribution = Array(settings['guess-number'] + 1).fill(0);
    let won = 0, streak = 0, maxStreak = 0;

    for (const game of games) {
        const isWin = !!game.guessed?.at?.(-1)?.isCorrect;
        distribution[isWin ? game.guess : settings['guess-number']] += 1;
        won += isWin ? 1 : 0;
        streak = isWin ? streak + 1 : 0;
        maxStreak = Math.max(maxStreak, streak);
    }
    return { played: games.length, won, streak, maxStreak, distribution };
}

/** The day and week a round belongs to, by the puzzle's clock. */
export function now() {
    const d = new Date(), two = (n) => String(n).padStart(2, '0');
    return { day: dayId, week: weekId, date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` };
}

/** Call once when a round of a game ends: finish(key, { score, won, tries, seconds, album, size, own }). */
export const finish = (key, result) => record.finish(key, result, now());
export const loadRecord = () => record.load(now());
