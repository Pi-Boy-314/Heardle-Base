// The song list every game draws from. Songs marked "extra" in music.json (live, acoustic and such)
// are left out of it: only Original or Remix? plays them, from everyVersion.
import all from '@/settings/music.json';
import { mainSongs } from '@/rapid';

export default mainSongs(all);
export const everyVersion = all;
