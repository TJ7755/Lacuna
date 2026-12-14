import { useCallback, useEffect, useRef, useState } from 'react';
import { recordHighScore } from '../store/musicDb';
import type { MusicModuleId } from '../store/musicCourse';
import { pianoSynth } from '../audio/pianoSynth';
import { clipPlayer } from '../audio/clipPlayer';

const empty = { score: 0, streak: 0, answered: 0, correctCount: 0 };

export function useTimedSprint(
  moduleId: MusicModuleId,
  variant: string,
  durationSec: number,
  onFinished: () => void,
) {
  const [phase, setPhase] = useState<'ready' | 'active' | 'summary'>('ready');
  const [secondsLeft, setSecondsLeft] = useState(durationSec);
  const [stats, setStats] = useState(empty);
  const [isNewBest, setIsNewBest] = useState(false);
  const deadline = useRef(0);
  const totals = useRef(empty);

  const end = useCallback(() => {
    if (!deadline.current) return;
    deadline.current = 0;
    pianoSynth.stopAll();
    clipPlayer.stop();
    setPhase('summary');
    const { score, answered, correctCount } = totals.current;
    if (score > 0) {
      void recordHighScore(moduleId, variant, score, correctCount / answered).then((best) => {
        if (!deadline.current) setIsNewBest(best);
        onFinished();
      });
    }
  }, [moduleId, variant, onFinished]);

  useEffect(() => {
    if (phase !== 'active') return;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (!remaining) end();
    }, 200);
    return () => window.clearInterval(id);
  }, [phase, end]);

  function start() {
    totals.current = empty;
    deadline.current = Date.now() + durationSec * 1000;
    setStats(empty);
    setIsNewBest(false);
    setSecondsLeft(durationSec);
    setPhase('active');
  }

  function resetToReady() {
    pianoSynth.stopAll();
    clipPlayer.stop();
    deadline.current = 0;
    setPhase('ready');
  }

  function recordAnswer(correct: boolean) {
    if (Date.now() >= deadline.current) return;
    const { score, streak, answered, correctCount } = totals.current;
    totals.current = {
      score: correct ? score + 10 + Math.min(20, streak * 2) : Math.max(0, score - 5),
      streak: correct ? streak + 1 : 0,
      answered: answered + 1,
      correctCount: correctCount + Number(correct),
    };
    setStats(totals.current);
  }

  return {
    phase,
    secondsLeft,
    durationSec,
    ...stats,
    isNewBest,
    start,
    end,
    recordAnswer,
    resetToReady,
  };
}
