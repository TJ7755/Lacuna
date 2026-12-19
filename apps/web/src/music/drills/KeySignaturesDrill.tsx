import { useCallback, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { ALL_KEYS, describeFifths, keysForFilter, type KeySignature } from '../theory/keys';
import { LETTERS, pickRandom, type ClefId, type Letter } from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { SplitPianoKeys, stepSplitPianoCursor } from '../ui/Piano';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

type KeyTaskMode = 'write' | 'name';

const SHARPS = ['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#'] as const;
const FLATS = ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb'] as const;

function prettyAcc(name: string): string {
  return name.replace('#', '♯').replace(/(?<=[A-G])b/, '♭');
}

function tonicAscii(key: KeySignature): string {
  const acc = key.tonicAccidental === 1 ? '#' : key.tonicAccidental === -1 ? 'b' : '';
  return `${key.tonicLetter}${acc}`;
}

function expectedAccidentals(fifths: number): readonly string[] {
  if (fifths > 0) return SHARPS.slice(0, fifths);
  if (fifths < 0) return FLATS.slice(0, -fifths);
  return [];
}

function formatAccList(list: readonly string[]): string {
  return list.length ? list.map(prettyAcc).join(' ') : 'No sharps or flats';
}

interface KeyQuestion {
  readonly key: KeySignature;
  readonly clef: ClefId;
}

function buildKeyQuestion(pool: readonly KeySignature[], forcedKey?: KeySignature): KeyQuestion {
  const key = forcedKey ?? pickRandom(pool);
  const clef: ClefId = Math.random() < 0.5 ? 'treble' : 'bass';
  return { key, clef };
}

export function KeySignaturesDrill(props: CommonDrillProps) {
  const { mode } = props;
  const [taskMode, setTaskMode] = useState<KeyTaskMode>('write');
  const [modeFilter, setModeFilter] = useState<'both' | 'major' | 'minor'>('both');
  const [includeSeven, setIncludeSeven] = useState(() =>
    ALL_KEYS.some((k) => k.id === props.initialSkillId && Math.abs(k.fifths) === 7),
  );

  const pool = useMemo(
    () => keysForFilter({ modeFilter, includeSeven }),
    [modeFilter, includeSeven],
  );
  const [question, setQuestion] = useState<KeyQuestion>(() => buildKeyQuestion(pool));

  // Write mode state
  const [selectedAccs, setSelectedAccs] = useState<ReadonlySet<string>>(() => new Set());
  const [activeRow, setActiveRow] = useState<0 | 1>(0);

  // Name mode state
  const [cursor, setCursor] = useState('F');
  const [wrongKeys, setWrongKeys] = useState<ReadonlySet<string>>(() => new Set());

  const validTonics = useMemo(() => {
    const keysInMode = keysForFilter({ modeFilter: question.key.mode, includeSeven });
    return new Set(keysInMode.map(tonicAscii));
  }, [includeSeven, question.key.mode]);

  const session = useDrillSession(
    props,
    'key-signatures',
    taskMode === 'name' ? 'Name' : 'Write',
    60,
    { retryOnWrong: true },
  );
  const { locked, reset, answer } = session;

  const loadNext = useCallback(
    async (nextModeFilter = modeFilter, nextIncludeSeven = includeSeven, excludeId?: string) => {
      const isCurrent = reset();
      setSelectedAccs(new Set());
      setActiveRow(0);
      setCursor('F');
      setWrongKeys(new Set());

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

  const submitResult = useCallback(
    (correct: boolean, wrongTonic?: string, given: readonly string[] = []) => {
      if (!correct && mode === 'timed') {
        if (wrongTonic) {
          setWrongKeys((prev) => new Set(prev).add(wrongTonic));
        }
        answer(
          question.key.id,
          {
            correct: false,
            review: {
              title: question.key.name,
              guess: wrongTonic
                ? prettyAcc(wrongTonic) + ' ' + question.key.mode
                : formatAccList(given),
              example: (
                <>
                  <Stave
                    clef={wrongTonic ? question.clef : 'treble'}
                    fifths={question.key.fifths}
                    ariaLabel="Correct key signature"
                  />
                  {!wrongTonic && (
                    <>
                      <p>Your first answer</p>
                      <Stave
                        clef="treble"
                        signatureSigns={[...SHARPS, ...FLATS]
                          .filter((n) => given.includes(n))
                          .map((n) => ({
                            sharp: n.endsWith('#'),
                            index: (n.endsWith('#') ? SHARPS : FLATS).findIndex(
                              (sign) => sign === n,
                            ),
                          }))}
                        ariaLabel="Your first key signature"
                      />
                    </>
                  )}
                  <p>
                    {describeFifths(question.key.fifths)} ·{' '}
                    {formatAccList(expectedAccidentals(question.key.fifths))}
                  </p>
                </>
              ),
            },
            summary: 'Incorrect (−5) — try again',
          },
          () => void loadNext(modeFilter, includeSeven, question.key.id),
        );
        return;
      }

      const expected = expectedAccidentals(question.key.fifths);
      const summary = correct ? `Correct — ${question.key.name}` : `Expected ${question.key.name}`;
      const detail =
        taskMode === 'write'
          ? `${describeFifths(question.key.fifths)}${expected.length ? `: ${formatAccList(expected)}` : ''}`
          : describeFifths(question.key.fifths);

      answer(
        question.key.id,
        {
          correct,
          summary,
          detail,
        },
        () => void loadNext(modeFilter, includeSeven, question.key.id),
      );
    },
    [answer, includeSeven, loadNext, mode, modeFilter, question, taskMode],
  );

  const toggleAcc = useCallback(
    (name: string, row: 0 | 1) => {
      if (locked) return;
      setActiveRow(row);
      setSelectedAccs((prev) => {
        const next = new Set(prev);
        if (next.has(name)) next.delete(name);
        else next.add(name);
        return next;
      });
    },
    [locked],
  );

  const handleCheckWrite = useCallback(
    (forceNone = false) => {
      if (locked) return;
      const expected = expectedAccidentals(question.key.fifths);
      const given = forceNone ? [] : [...selectedAccs];
      const correct = given.length === expected.length && expected.every((n) => given.includes(n));
      submitResult(correct, undefined, given);
    },
    [locked, question.key.fifths, selectedAccs, submitResult],
  );

  const handleNameSelect = useCallback(
    (tonic: string) => {
      if (locked) return;
      setCursor(tonic);
      const correct = tonic === tonicAscii(question.key);
      submitResult(correct, correct ? undefined : tonic);
    },
    [locked, question.key, submitResult],
  );

  useMusicShortcuts(
    (e) => {
      if (locked) return;
      if (taskMode === 'write') {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveRow(0);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveRow(1);
        } else if (e.key >= '1' && e.key <= '7') {
          e.preventDefault();
          const idx = Number(e.key) - 1;
          const rowItems = activeRow === 0 ? SHARPS : FLATS;
          toggleAcc(rowItems[idx]!, activeRow);
        } else if (e.key === '0') {
          e.preventDefault();
          handleCheckWrite(true);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleCheckWrite(false);
        }
      } else {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setCursor((c) => stepSplitPianoCursor(c, 'left', validTonics));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setCursor((c) => stepSplitPianoCursor(c, 'right', validTonics));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setCursor((c) => stepSplitPianoCursor(c, 'up', validTonics));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setCursor((c) => stepSplitPianoCursor(c, 'down', validTonics));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (validTonics.has(cursor)) handleNameSelect(cursor);
        } else {
          const upper = e.key.toUpperCase() as Letter;
          if (LETTERS.includes(upper) && validTonics.has(upper)) {
            e.preventDefault();
            handleNameSelect(upper);
          }
        }
      }
    },
    { enabled: session.active && !session.modalOpen && !locked },
  );

  return (
    <DrillShell
      title="Key Signatures"
      subtitle={
        taskMode === 'write'
          ? 'Select the sharps or flats for this key.'
          : `Which ${question.key.mode} key has this signature?`
      }
      mode={mode}
      session={session}
      optionsKey={`${session.variant}:${includeSeven}`}
      onStart={() => void loadNext()}
      controls={
        <>
          <SegmentedPills
            value={taskMode}
            onChange={setTaskMode}
            label="Task"
            size="sm"
            options={[
              { value: 'write', label: 'Write signature' },
              { value: 'name', label: 'Name key' },
            ]}
          />
          <SegmentedPills
            value={modeFilter}
            onChange={setModeFilter}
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
            onClick={() => setIncludeSeven((v) => !v)}
          >
            7♯ / 7♭
          </Button>
        </>
      }
      stage={
        taskMode === 'write' ? (
          <div className="font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
            {question.key.name}
          </div>
        ) : (
          <div className="flex w-full max-w-md flex-col items-center gap-2">
            <Stave
              clef={question.clef}
              fifths={question.key.fifths}
              ariaLabel="Key signature to identify"
            />
          </div>
        )
      }
      answerArea={
        taskMode === 'write' ? (
          <div className="ks-board">
            <div className="ks-row-wrap" data-active={activeRow === 0}>
              <div className="ks-row-label">Sharps</div>
              <div className="ks-row" role="group" aria-label="Sharps">
                {SHARPS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="ks-acc"
                    aria-pressed={selectedAccs.has(name)}
                    disabled={locked}
                    onClick={() => toggleAcc(name, 0)}
                  >
                    {prettyAcc(name)}
                  </button>
                ))}
              </div>
            </div>
            <div className="ks-row-wrap" data-active={activeRow === 1}>
              <div className="ks-row-label">Flats</div>
              <div className="ks-row" role="group" aria-label="Flats">
                {FLATS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="ks-acc"
                    aria-pressed={selectedAccs.has(name)}
                    disabled={locked}
                    onClick={() => toggleAcc(name, 1)}
                  >
                    {prettyAcc(name)}
                  </button>
                ))}
              </div>
            </div>
            <div className="ks-actions">
              <Button variant="secondary" disabled={locked} onClick={() => handleCheckWrite(true)}>
                None
              </Button>
              <Button variant="primary" disabled={locked} onClick={() => handleCheckWrite(false)}>
                Check
              </Button>
            </div>
          </div>
        ) : (
          <SplitPianoKeys
            validNames={validTonics}
            active={locked ? tonicAscii(question.key) : undefined}
            cursor={locked ? undefined : cursor}
            wrong={wrongKeys}
            disabled={locked}
            onSelect={handleNameSelect}
          />
        )
      }
    />
  );
}
