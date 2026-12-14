/**
 * Lightweight on-demand MP3 clip player for instrument listening drills.
 * Ensures only one clip plays at a time and stops immediately on skip or unmount.
 */
class ClipPlayer {
  private current: HTMLAudioElement | null = null;
  private listeners = new Set<(playing: boolean) => void>();
  private playing = false;

  private notify(next: boolean): void {
    this.playing = next;
    for (const listener of this.listeners) listener(next);
  }

  subscribe(listener: (playing: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.playing);
    return () => {
      this.listeners.delete(listener);
    };
  }

  stop(): void {
    if (this.current) {
      this.current.pause();
      this.current.currentTime = 0;
      this.current.onended = null;
      this.current.onerror = null;
      this.current = null;
    }
    this.notify(false);
  }

  play(url: string): void {
    this.stop();
    if (typeof Audio === 'undefined') return;
    const resolvedUrl =
      typeof window !== 'undefined' && window.electronAPI?.isElectron && url.startsWith('/audio/')
        ? `https://getlacuna.app${url}`
        : url;
    const audio = new Audio(resolvedUrl);
    this.current = audio;
    this.notify(true);
    audio.onended = () => {
      if (this.current === audio) {
        this.current = null;
        this.notify(false);
      }
    };
    audio.onerror = () => {
      if (this.current === audio) {
        this.current = null;
        this.notify(false);
      }
    };
    void audio.play().catch(() => {
      if (this.current === audio) {
        this.notify(false);
      }
    });
  }
}

export const clipPlayer = new ClipPlayer();
