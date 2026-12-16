import { useCallback, useEffect, useRef, useState } from 'react';
import { recordSprintScore, recordHighScore } from '../store/musicDb';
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
    const ranked = moduleId === 'dictation' || moduleId === 'terms';
    if (score > 0 || (ranked && (answered || score))) {
      const save = ranked
        ? recordSprintScore(moduleId, variant, {
            score,
            answered,
            correctCount,
            achievedAt: Date.now(),
          })
        : recordHighScore(moduleId, variant, score, correctCount / answered);
      void save.then((best) => {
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

  function recordAnswer(correct: boolean, { firstTry = true, completed = true } = {}) {
    if (Date.now() >= deadline.current) return;
    const { score, streak, answered, correctCount } = totals.current;
    totals.current = {
      score: correct ? score + 10 : score - 5,
      streak: correct ? streak + 1 : 0,
      answered: answered + Number(completed),
      correctCount: correctCount + Number(correct && firstTry),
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
