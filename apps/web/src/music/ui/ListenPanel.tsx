import { useEffect, useRef } from 'react';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { pianoSynth } from '../audio/pianoSynth';

/** The whole panel plays the question again, and fills as far as the sound has got. */
export function ListenPanel({ onPlay }: { onPlay: () => void }) {
  const along = useRef<HTMLSpanElement>(null);
  const [speed] = useMotionSpeed();
  const still = speedMultiplier(speed) === 0;
  useEffect(() => {
    let filling: Animation | undefined;
    const unsubscribe = pianoSynth.subscribe((phrase) => {
      filling?.cancel();
      if (!phrase || still) return;
      filling = along.current?.animate(
        [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
        phrase.seconds * 1000,
      );
      if (filling) filling.currentTime = performance.now() - phrase.startedAt;
    });
    return () => {
      unsubscribe();
      filling?.cancel();
    };
  }, [still]);
  return (
    <button type="button" className="listen" onClick={onPlay}>
      <span ref={along} className="listen-along" aria-hidden="true" />
      <b>Listen</b>
    </button>
  );
}
