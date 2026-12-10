import type { Observation } from '../../kernel/types.js';
import type { TerminalMedia } from '../ui.js';
import { ClipPlayer } from './audio.js';
import { mediaCatalog } from './catalog.js';
import { mediaForTurn, roomScene, type MediaPack, type Scene } from './cues.js';

/** The media actions shared by the page's current and next terminals. */
export interface AdventureMedia {
  /** Bind a terminal so stale results cannot change the next scenario's picture or audio. */
  bind(scenario: string): TerminalMedia;
  /** Pause immediately while the scenario chooser opens another session. */
  suspend(): void;
  /** Resume the current scenario if the switch was refused. */
  resume(): void;
  /** Hide media and stop audio while the player watches an agent. */
  show(isPlaying: boolean): void;
  /** Stop audio on tab exit. */
  stop(): void;
}

interface MediaElements {
  figure: HTMLElement;
  image: HTMLImageElement;
  brief: HTMLButtonElement;
  sound: HTMLButtonElement;
}

function elements(document: Document): MediaElements | undefined {
  const figure = document.querySelector<HTMLElement>('#adventure-picture');
  const image = document.querySelector<HTMLImageElement>('#adventure-picture img');
  const brief = document.querySelector<HTMLButtonElement>('#mission-brief');
  const sound = document.querySelector<HTMLButtonElement>('#adventure-sound');
  if (figure === null || image === null || brief === null || sound === null) return undefined;
  return { figure, image, brief, sound };
}

class MediaView implements AdventureMedia {
  private readonly audio = new ClipPlayer();
  private pack: MediaPack | undefined;
  private active = 0;
  private enabled = true;
  private playing = true;
  private suspended = false;

  constructor(private readonly ui: MediaElements, private readonly document: Document) {
    ui.sound.addEventListener('click', () => {
      this.enabled = !this.enabled;
      if (!this.enabled) this.audio.stop();
      this.controls();
    });
    ui.brief.addEventListener('click', () => {
      const brief = this.pack?.sounds.brief;
      if (brief !== undefined && this.canPlay()) this.audio.play([brief]);
    });
  }

  bind(scenario: string): TerminalMedia {
    const binding = ++this.active;
    const nextPack = mediaCatalog[scenario];
    let previous: Observation | undefined;
    let ended = false;
    return {
      reset: observation => {
        if (binding !== this.active) return;
        previous = observation;
        ended = false;
        this.start(observation, nextPack);
      },
      turn: result => {
        if (binding !== this.active || ended || previous === undefined || nextPack === undefined) return;
        const cue = mediaForTurn(nextPack, previous, result);
        previous = result.observation;
        ended = cue.ending;
        if (cue.scene !== undefined) this.paint(cue.scene);
        if (this.canPlay()) this.audio.play(cue.clips, cue.ending);
      },
    };
  }

  suspend(): void {
    this.suspended = true;
    this.audio.stop();
    this.controls();
  }

  resume(): void {
    this.suspended = false;
    this.controls();
  }

  show(isPlaying: boolean): void {
    this.playing = isPlaying;
    if (!isPlaying) this.audio.stop();
    this.controls();
  }

  stop(): void {
    this.audio.stop();
  }

  private start(observation: Observation, pack: MediaPack | undefined): void {
    this.pack = pack;
    this.suspended = false;
    this.audio.stop();
    this.paint(roomScene(observation, pack));
    this.controls();
  }

  private canPlay(): boolean {
    return this.playing && this.enabled && !this.suspended && !this.document.hidden;
  }

  private paint(scene: Scene): void {
    const { image } = this.ui;
    image.alt = scene.alt;
    if (image.getAttribute('src') !== scene.path) image.src = scene.path;
  }

  private controls(): void {
    const { figure, sound, brief } = this.ui;
    figure.hidden = !this.playing;
    sound.hidden = !this.playing || this.pack === undefined;
    brief.hidden = !this.playing || this.pack?.sounds.brief === undefined;
    brief.disabled = !this.enabled || this.suspended;
    sound.textContent = this.enabled ? 'Sound: on' : 'Sound: off';
    sound.setAttribute('aria-pressed', String(this.enabled));
  }
}

/** Mount scenario artwork and sound controls when the page supplies them. */
export function mountAdventureMedia(document: Document): AdventureMedia | undefined {
  const ui = elements(document);
  return ui === undefined ? undefined : new MediaView(ui, document);
}
