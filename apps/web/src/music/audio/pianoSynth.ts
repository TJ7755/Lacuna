import { freqOfMidi } from '../theory/pitch';

export interface ScheduledTone {
  readonly midis: readonly number[];
  /** Start offset in seconds from now. */
  readonly atSec: number;
  /** Note duration in seconds. */
  readonly durationSec: number;
  readonly gain?: number;
}

interface PlayingPhrase {
  readonly startedAt: number;
  readonly seconds: number;
}

/**
 * Shared Web Audio synthesised piano voice for aural drills.
 * Tracks active nodes so switching questions or leaving a drill stops audio immediately.
 */
class PianoSynth {
  private ctx: AudioContext | null = null;
  private activeNodes = new Set<AudioNode>();
  private listeners = new Set<(playing: PlayingPhrase | null) => void>();
  private playing: PlayingPhrase | null = null;

  private notify(next: PlayingPhrase | null): void {
    this.playing = next;
    for (const listener of this.listeners) listener(next);
  }

  /** Hears about each phrase as it starts, including one already under way, and when it is cut off. */
  subscribe(listener: (playing: PlayingPhrase | null) => void): () => void {
    this.listeners.add(listener);
    if (this.playing) listener(this.playing);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  prepare(): void {
    this.ensureContext();
  }

  timeUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    for (const offset of [0, 0.18, 0.36]) {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + offset;
      tone.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
      tone.connect(gain).connect(ctx.destination);
      // The drill stops its playback on transition to the summary. Let this short cue finish.
      tone.onended = () => {
        tone.disconnect();
        gain.disconnect();
      };
      tone.start(start);
      tone.stop(start + 0.16);
    }
  }

  stopAll(): void {
    this.notify(null);
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const node of this.activeNodes) {
      try {
        if ('gain' in node && node.gain instanceof AudioParam) {
          node.gain.cancelScheduledValues(now);
          node.gain.setTargetAtTime(0.0001, now, 0.015);
        } else if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop(now + 0.04);
        }
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.activeNodes.clear();
  }

  playSequence(events: readonly ScheduledTone[]): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopAll();

    this.notify({
      startedAt: performance.now(),
      seconds: Math.max(0, ...events.map((event) => event.atSec + event.durationSec)),
    });

    const baseTime = ctx.currentTime + 0.03;
    for (const event of events) {
      const voiceGain = (event.gain ?? 0.22) / Math.max(1, Math.sqrt(event.midis.length));
      for (const midi of event.midis) {
        this.schedulePianoVoice(
          ctx,
          freqOfMidi(midi),
          baseTime + event.atSec,
          event.durationSec,
          voiceGain,
        );
      }
    }
  }

  playNote(midi: number, durationSec = 0.75): void {
    this.playSequence([{ midis: [midi], atSec: 0, durationSec }]);
  }

  playChord(midis: readonly number[], durationSec = 1.2, arpeggiateSec = 0): void {
    if (arpeggiateSec <= 0) {
      this.playSequence([{ midis, atSec: 0, durationSec }]);
      return;
    }
    this.playSequence(
      midis.map((midi, i) => ({
        midis: [midi],
        atSec: i * arpeggiateSec,
        durationSec,
      })),
    );
  }

  private schedulePianoVoice(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
  ): void {
    const master = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4800, freq * 6.5), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(420, freq * 2.2),
      startTime + durationSec,
    );

    master.gain.setValueAtTime(0.0001, startTime);
    master.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    master.gain.exponentialRampToValueAtTime(peakGain * 0.42, startTime + 0.16);
    master.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec + 0.18);

    filter.connect(master);
    master.connect(ctx.destination);
    this.activeNodes.add(master);

    const harmonics: readonly [number, OscillatorType, number][] = [
      [1, 'triangle', 0.72],
      [2, 'sine', 0.22],
      [3, 'sine', 0.08],
    ];

    for (const [mult, type, level] of harmonics) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * mult, startTime);
      g.gain.setValueAtTime(level, startTime);
      osc.connect(g);
      g.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.22);
      this.activeNodes.add(osc);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        this.activeNodes.delete(master);
      };
    }
  }
}

export const pianoSynth = new PianoSynth();
