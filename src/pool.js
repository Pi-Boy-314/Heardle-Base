// The songs the bonus games may use: all of them, except today's until the daily puzzle is done.
import music from '@/songs';
import extras from '@/settings/extras.json';
import { currentGameState, SelectedMusic } from '@/game';
import { choose } from '@/prefs';

export const secret = () => currentGameState.value.isFinished ? null : SelectedMusic;
export const playable = () => music.filter((song) => song.id !== secret()?.id);
/** The player's choice of songs as it applies to a replayable game (prefs.js). `fits(songs)`: can it be played with only these? */
export const choiceFor = (game, fits) => choose(game, { music, released: extras.released, playable: playable(), fits });
