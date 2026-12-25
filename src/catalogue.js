// Everything the games are made from, in the shape needs.js reads.
import music, { everyVersion } from '@/songs';
import extras from '@/settings/extras.json';
import sound from '@/settings/audio.json';
import audio from '@/settings/game-audio.json';
import puzzles from '@/settings/connections.json';
import settings from '@/settings/settings.json';
import { dayId } from '@/game';
import { cupKinds } from '@/needs';

export const friend = settings['related-heardles'][0]?.name.replace(/ Heardle$/, '');
export const catalogue = {
    music, everyVersion, sound, puzzles, friend, day: dayId,
    albums: extras.albums, together: extras.together, released: extras.released,
    leaveOut: settings['leave-out'] ?? [],
    stems: audio.stems, drops: audio.drops, mashups: audio.mashups,
};
/** The rounds in Daily Cup on this site. */
export const cupRounds = cupKinds(catalogue);
