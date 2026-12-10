import kestrel from './manifest/martian-storm.json';
import nightingale from './manifest/mission-impossible.json';
import type { MediaPack } from './cues.js';

/** The installed media packs, indexed by the game's scenario identifiers. */
export const mediaCatalog: Readonly<Record<string, MediaPack | undefined>> = {
  'martian-storm': { pictures: kestrel.pictures, sounds: kestrel.sounds },
  'mission-impossible': { pictures: nightingale.pictures, sounds: nightingale.sounds },
};
