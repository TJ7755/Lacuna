import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { ALL_KEYS, describeFifths, keysForFilter, type KeySignature } from '../theory/keys';
import { pickRandom, shuffle, type ClefId } from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

type KeyTaskMode = 'name' | 'write';

interface KeyQuestion {
  readonly key: KeySignature;
  readonly clef: ClefId;
  readonly options: readonly KeySignature[];
}

function buildKeyQuestion(pool: readonly KeySignature[], forcedKey?: KeySignature): KeyQuestion {
  const key = forcedKey ?? pickRandom(pool);
  const clef: ClefId = Math.random() < 0.7 ? 'treble' : 'bass';
  const distractors = shuffle(pool.filter((k) => k.id !== key.id && k.mode === key.mode)).slice(
    0,
    5,
  );
  return {
    key,
    clef,
    options: shuffle([key, ...distractors]),
  };
}

export function KeySignaturesDrill(props: CommonDrillProps) {
  const { mode, modalOpen } = props;
  const [taskMode, setTaskMode] = useState<KeyTaskMode>('name');
  const [modeFilter, setModeFilter] = useState<'both' | 'major' | 'minor'>('both');
  const [includeSeven, setIncludeSeven] = useState(() =>
    ALL_KEYS.some((k) => k.id === props.initialSkillId && Math.abs(k.fifths) === 7),
  );

  const pool = keysForFilter({ modeFilter, includeSeven });
  const [question, setQuestion] = useState<KeyQuestion>(() => buildKeyQuestion(pool));
  const [writtenFifths, setWrittenFifths] = useState(0);

  const session = useDrillSession(
    props,
    'key-signatures',
    `${taskMode === 'name' ? 'Name' : 'Write'} · ${modeFilter}`,
    60,
  );
  const { sprint, feedback, reset, answer } = session;

  const loadNext = useCallback(
    async (nextModeFilter = modeFilter, nextIncludeSeven = includeSeven, excludeId?: string) => {
      const isCurrent = reset();
      setWrittenFifths(0);
      const currentPool = keysForFilter({
        modeFilter: nextModeFilter,
        includeSeven: nextIncludeSeven,
      });

      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId: 'key-signatures',
          matches: (id) => currentPool.some((key) => key.id === id),
          excludeId,
        });
        if (!isCurrent()) return;
        const forced = due ? currentPool.find((k) => k.id === due.skillId) : undefined;
        if (forced) {
          setQuestion(buildKeyQuestion(currentPool, forced));
          return;
        }
      }
      const filtered = currentPool.filter((k) => k.id !== excludeId);
      setQuestion(buildKeyQuestion(filtered.length ? filtered : currentPool));
    },
    [reset, includeSeven, mode, modeFilter],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishAnswer = useCallback(
    (correct: boolean) => {
      const summary = correct
        ? `Correct — ${question.key.name}`
        : `The key was ${question.key.name}`;

      answer(
        question.key.id,
        {
          correct,
          summary,
          detail: describeFifths(question.key.fifths),
        },
        () => void loadNext(modeFilter, includeSeven, question.key.id),
      );
    },
    [answer, includeSeven, loadNext, modeFilter, question],
  );

  const handleCheckWrite = useCallback(() => {
    if (feedback) return;
    finishAnswer(writtenFifths === question.key.fifths);
  }, [feedback, finishAnswer, question.key.fifths, writtenFifths]);

  useMusicShortcuts(
    (e) => {
      if (feedback) return;
      if (taskMode === 'name') {
        const num = Number(e.key);
        if (num >= 1 && num <= question.options.length) {
          e.preventDefault();
          const chosen = question.options[num - 1]!;
          finishAnswer(chosen.id === question.key.id);
        }
      } else {
        const maxF = includeSeven ? 7 : 6;
        if (e.key === 'ArrowRight' || e.key === '#') {
          e.preventDefault();
          setWrittenFifths((f) => Math.min(maxF, f + 1));
        } else if (e.key === 'ArrowLeft' || e.key === 'b') {
          e.preventDefault();
          setWrittenFifths((f) => Math.max(-maxF, f - 1));
        } else if (e.key === '0' || e.key.toLowerCase() === 'n') {
          e.preventDefault();
          setWrittenFifths(0);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleCheckWrite();
        }
      }
    },
    { enabled: session.active && !modalOpen },
  );

  const maxFifths = includeSeven ? 7 : 6;

  return (
    <DrillShell
      title="Key Signatures"
      subtitle="Identify the key or write its signature on the stave."
      mode={mode}
      session={session}
      onStart={() => {
        sprint.start();
        void loadNext();
      }}
      controls={
        <>
          <SegmentedPills
            value={taskMode}
            onChange={(v) => {
              setTaskMode(v);
              void loadNext();
            }}
            label="Task"
            size="sm"
            options={[
              { value: 'name', label: 'Name key' },
              { value: 'write', label: 'Write signature' },
            ]}
          />
          <SegmentedPills
            value={modeFilter}
            onChange={(v) => {
              setModeFilter(v);
              void loadNext(v, includeSeven);
            }}
            label="Tonality"
            size="sm"
            options={[
              { value: 'both', label: 'Both' },
              { value: 'major', label: 'Major' },
              { value: 'minor', label: 'Minor' },
            ]}
          />
          <Button
            aria-pressed={includeSeven}
            aria-label="Include seven sharps or flats"
            variant={includeSeven ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              const next = !includeSeven;
              setIncludeSeven(next);
              void loadNext(modeFilter, next);
            }}
          >
            7♯ / 7♭
          </Button>
        </>
      }
      stage={
        <div className="flex w-full max-w-md flex-col items-center gap-2">
          {taskMode === 'write' && (
            <div className="font-display text-2xl font-medium text-ink">{question.key.name}</div>
          )}
          <Stave
            clef={question.clef}
            fifths={taskMode === 'name' ? question.key.fifths : writtenFifths}
            ariaLabel={
              taskMode === 'name'
                ? 'Key signature to identify'
                : `Your key signature: ${describeFifths(writtenFifths)}`
            }
          />
          {taskMode === 'write' && (
            <div className="text-xs font-medium text-ink-soft">{describeFifths(writtenFifths)}</div>
          )}
        </div>
      }
      answerArea={
        taskMode === 'name' ? (
          <div className="mx-auto grid max-w-lg grid-cols-2 gap-2 sm:grid-cols-3">
            {question.options.map((opt) => (
              <Button
                key={opt.id}
                data-correct={Boolean(feedback) && opt.id === question.key.id}
                variant="secondary"
                disabled={Boolean(feedback)}
                onClick={() => finishAnswer(opt.id === question.key.id)}
              >
                <span>{opt.name}</span>
              </Button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="secondary"
              disabled={Boolean(feedback) || writtenFifths <= -maxFifths}
              onClick={() => setWrittenFifths((f) => Math.max(-maxFifths, f - 1))}
            >
              Add ♭ / Remove ♯
            </Button>
            <Button
              variant="secondary"
              disabled={Boolean(feedback)}
              onClick={() => setWrittenFifths(0)}
            >
              None
            </Button>
            <Button
              variant="secondary"
              disabled={Boolean(feedback) || writtenFifths >= maxFifths}
              onClick={() => setWrittenFifths((f) => Math.min(maxFifths, f + 1))}
            >
              Add ♯ / Remove ♭
            </Button>
            <Button disabled={Boolean(feedback)} variant="primary" onClick={handleCheckWrite}>
              Check
            </Button>
          </div>
        )
      }
    />
  );
}
