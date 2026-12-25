// Addresses of the sound clips.
import audioNames from '@/settings/audio.json';
import { randomPart } from '@/rapid';

/** A 10-second moment of a song: part 1, 2 or 3 (from its first, middle or last third). */
export const moment = (id, part = randomPart()) => `/audio/${audioNames[id]}-${part}.m4a`;
/** The first 32 seconds of a song. */
export const opening = (id) => `/audio/${audioNames[id]}.m4a`;
/** A clip named in settings/game-audio.json. */
export const special = (name) => `/audio/${name}.m4a`;
