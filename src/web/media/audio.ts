/** Plays the active adventure's recordings and stops them on cue or scenario changes. */
export class ClipPlayer {
  private active = new Map<HTMLAudioElement, () => void>();
  private generation = 0;

  /** Replace the current clips, playing an ending's effect before its narrator. */
  play(files: string[], inOrder = false): void {
    if (files.length === 0) return;
    this.stop();
    if (inOrder) void this.playInOrder(files, this.generation);
    else for (const path of files) void this.start(path);
  }

  /** Pause every active clip and cancel any clips waiting for them to finish. */
  stop(): void {
    this.generation += 1;
    for (const [audio, finish] of this.active) {
      audio.pause();
      finish();
    }
  }

  private async playInOrder(files: string[], generation: number): Promise<void> {
    for (const path of files) {
      if (this.generation !== generation) return;
      await this.start(path);
    }
  }

  private start(path: string): Promise<void> {
    const audio = new Audio(path);
    const speech = /(?:\/read-|\/mission-brief\.mp3$|-voice\.mp3$)/.test(path);
    audio.volume = speech ? 1 : 0.65;
    return new Promise(resolve => {
      const finish = (): void => {
        audio.removeEventListener('ended', finish);
        audio.removeEventListener('error', finish);
        this.active.delete(audio);
        resolve();
      };
      this.active.set(audio, finish);
      audio.addEventListener('ended', finish);
      audio.addEventListener('error', finish);
      void audio.play().catch(finish);
    });
  }
}
