import type { Observation } from '../../kernel/types.js';
import type { SessionTurn } from '../../session/types.js';

interface Moment {
  name: string;
  picture: string;
  said?: string;
  room?: string;
  see?: Record<string, string | undefined>;
  carry?: string;
}

/** The images and recorded cues for one adventure. */
export interface MediaPack {
  pictures: {
    rooms: Record<string, string>;
    moments: Moment[];
    end: Record<'success' | 'failure', { picture: string; said: string }>;
  };
  sounds: {
    brief: string;
    reads: Array<{ said: string; clip: string }>;
    sounds: Record<string, string[]>;
  };
}

/** A picture with the description announced by a screen reader. */
export interface Scene {
  path: string;
  alt: string;
}

/** Media for one turn, with effects and speech played in order at an ending. */
export interface TurnMedia {
  scene?: Scene;
  clips: string[];
  ending: boolean;
}

/** Choose the initial illustration for a room or the game's title. */
export function roomScene(observation: Observation, pack?: MediaPack): Scene {
  const path = pack?.pictures.rooms[observation.room.name];
  return path === undefined
    ? { path: 'art/title.jpg', alt: 'Adventure cover' }
    : { path, alt: observation.room.name };
}

function visibleTag(observation: Observation, name: string): string | undefined {
  const item = observation.visible.find(object => object.name === name);
  if (item === undefined) return undefined;
  if (item.container?.locked) return 'locked';
  if (item.container !== undefined) return item.container.open ? 'open' : 'closed';
  if (item.readable) return 'readable';
  return item.takeable ? 'takeable' : '';
}

function matchesState(moment: Moment, before: Observation, after: Observation): boolean {
  if (moment.carry !== undefined) {
    return after.inventory.some(item => item.name === moment.carry)
      && !before.inventory.some(item => item.name === moment.carry);
  }
  if (moment.see === undefined || moment.room !== after.room.name) return false;
  const tags = Object.entries(moment.see);
  return tags.every(([name, tag]) => tag !== undefined && visibleTag(after, name) === tag)
    && (before.room.id !== after.room.id || tags.some(([name, tag]) => visibleTag(before, name) !== tag));
}

function sceneForTurn(pack: MediaPack, before: Observation, turn: SessionTurn, lines: Set<string>): Scene | undefined {
  if (turn.status !== 'running') {
    return {
      path: pack.pictures.end[turn.status].picture,
      alt: turn.status === 'success' ? 'Mission complete' : 'Mission failed',
    };
  }
  const moment = pack.pictures.moments.find(cue =>
    (cue.said !== undefined && lines.has(cue.said)) || matchesState(cue, before, turn.observation));
  if (moment !== undefined) return { path: moment.picture, alt: moment.name.replaceAll('-', ' ') };
  if (before.room.id !== turn.observation.room.id) return roomScene(turn.observation, pack);
  return undefined;
}

/** Resolve a turn from its public observation and action message. */
export function mediaForTurn(pack: MediaPack, before: Observation, turn: SessionTurn): TurnMedia {
  const lines = new Set((turn.message ?? '').split('\n').map(line => line.trim()));
  const scene = sceneForTurn(pack, before, turn, lines);
  const outcome = turn.status !== 'running';
  const effects = scene === undefined ? [] : pack.sounds.sounds[scene.path] ?? [];
  const speech = outcome ? undefined : pack.sounds.reads.find(cue => lines.has(cue.said))?.clip;
  return { scene, clips: speech === undefined ? effects : [...new Set([...effects, speech])], ending: outcome };
}
