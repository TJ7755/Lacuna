import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { pianoSynth } from '../audio/pianoSynth';
import {
  CADENCE_SPECS,
  generateCadenceQuestion,
  type CadenceId,
  type CadenceQuestion,
} from '../theory/cadences';
import type { KeyMode } from '../theory/keys';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell, ListenPrompt } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

export function CadencesDrill(props: CommonDrillProps) {
  const { mode, modalOpen } = props;
  const [modeFilter, setModeFilter] = useState<'both' | KeyMode>('both');
  const [harder, setHarder] = useState(false);
  const [question, setQuestion] = useState<CadenceQuestion>(() =>
    generateCadenceQuestion({ modeFilter: 'both', harder: false }),
  );

  const session = useDrillSession(
    props,
    'cadences',
    `${modeFilter} · ${harder ? 'Harder' : 'Standard'}`,
    60,
  );
  const { sprint, feedback, reset, answer } = session;

  const playProgression = useCallback((q: CadenceQuestion) => {
    pianoSynth.playSequence(
      q.chords.map((chord, i) => ({
        midis: chord.allMidi,
        atSec: i * 0.85,
        durationSec: i === q.chords.length - 1 ? 1.4 : 0.82,
      })),
    );
  }, []);

  const loadNext = useCallback(
    async (nextModeFilter = modeFilter, nextHarder = harder, excludeId?: string) => {
      pianoSynth.stopAll();
      const isCurrent = reset();
      let nextQ: CadenceQuestion;

      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId: 'cadences',
          excludeId,
          matches: (id) => nextModeFilter === 'both' || id.endsWith(':' + nextModeFilter),
        });
        if (!isCurrent()) return;
        if (due) {
          const [, cadId, keyMode] = due.skillId.split(':') as [string, CadenceId, KeyMode];
          nextQ = generateCadenceQuestion({
            cadenceId: cadId,
            modeFilter: keyMode,
            harder: nextHarder,
          });
        } else {
          nextQ = generateCadenceQuestion({ modeFilter: nextModeFilter, harder: nextHarder });
        }
      } else {
        nextQ = generateCadenceQuestion({ modeFilter: nextModeFilter, harder: nextHarder });
      }

      setQuestion(nextQ);
      playProgression(nextQ);
    },
    [reset, harder, mode, modeFilter, playProgression],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext();
    return () => pianoSynth.stopAll();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const skillId = `cad:${question.cadence.id}:${question.key.mode}`;

  const handleAnswer = useCallback(
    (chosen: CadenceId) => {
      if (feedback) return;
      const correct = chosen === question.cadence.id;
      const formula =
        question.key.mode === 'major'
          ? question.cadence.formulaMajor
          : question.cadence.formulaMinor;
      const summary = correct
        ? `Correct — ${question.cadence.label} cadence`
        : `That was a ${question.cadence.label.toLowerCase()} cadence`;
      const detail = `${question.key.name} · ${question.chords.map((c) => c.numeral).join(' – ')} (${formula})`;

      answer(
        skillId,
        {
          correct,
          summary,
          detail,
        },
        () => void loadNext(modeFilter, harder, skillId),
      );
    },
    [answer, feedback, harder, loadNext, modeFilter, question, skillId],
  );

  useMusicShortcuts(
    (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        playProgression(question);
        return;
      }
      if (feedback) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < CADENCE_SPECS.length) {
        e.preventDefault();
        handleAnswer(CADENCE_SPECS[idx]!.id);
      }
    },
    { enabled: session.active && !modalOpen },
  );

  return (
    <DrillShell
      title="Cadences"
      subtitle="Listen for the last two chords of the progression."
      mode={mode}
      session={session}
      onStart={() => {
        sprint.start();
        void loadNext();
      }}
      controls={
        <>
          <SegmentedPills
            value={modeFilter}
            onChange={(v) => {
              setModeFilter(v);
              if (mode === 'fsrs') void loadNext(v, harder);
            }}
            label="Tonality"
            size="sm"
            options={[
              { value: 'both', label: 'Major & minor' },
              { value: 'major', label: 'Major only' },
              { value: 'minor', label: 'Minor only' },
            ]}
          />
          <SegmentedPills
            value={harder ? 'harder' : 'standard'}
            onChange={(v) => {
              const isHard = v === 'harder';
              setHarder(isHard);
              if (mode === 'fsrs') void loadNext(modeFilter, isHard);
            }}
            label="Keys"
            size="sm"
            options={[
              { value: 'standard', label: 'Up to 3♯/♭' },
              { value: 'harder', label: 'Up to 5♯/♭' },
            ]}
          />
        </>
      }
      audioAction={
        <Button variant="secondary" size="sm" onClick={() => playProgression(question)}>
          Play progression
        </Button>
      }
      stage={
        feedback ? (
          <div className="cadence-score w-full">
            <Stave
              clef="treble"
              fifths={question.key.fifths}
              events={question.chords.map((c, idx) => ({
                pitches: c.treble,
                beats: 2,
                state: idx >= 2 ? (feedback.correct ? 'correct' : 'active') : 'default',
              }))}
              bassEvents={question.chords.map((c, idx) => ({
                pitches: c.bass,
                beats: 2,
                label: c.numeral,
                state: idx >= 2 ? (feedback.correct ? 'correct' : 'active') : 'default',
              }))}
              ariaLabel={`Cadence progression in ${question.key.name}`}
            />
          </div>
        ) : (
          <ListenPrompt>Which cadence ends the phrase in {question.key.name}?</ListenPrompt>
        )
      }
      answerArea={
        <div className="mx-auto grid max-w-xl grid-cols-2 gap-2 sm:grid-cols-4">
          {CADENCE_SPECS.map((cad) => (
            <Button
              key={cad.id}
              data-correct={Boolean(feedback) && cad.id === question.cadence.id}
              variant="secondary"
              disabled={Boolean(feedback)}
              onClick={() => handleAnswer(cad.id)}
            >
              <span>{cad.label}</span>
            </Button>
          ))}
        </div>
      }
    />
  );
}
