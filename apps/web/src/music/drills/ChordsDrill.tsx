import { useCallback, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { pianoSynth, type ScheduledTone } from '../audio/pianoSynth';
import {
  INVERSION_NAMES,
  INVERSION_NUMERAL_LABELS,
  ROMAN_NUMERALS,
  chordSummary,
  formatRomanNumeral,
  generateChordQuestion,
  qualitiesForScope,
  type ChordInversion,
  type ChordQualityId,
  type ChordQualitySpec,
  type ChordQuestion,
  type ChordQuestionKind,
  type ChordScope,
} from '../theory/chords';
import { LETTERS, type Letter } from '../theory/pitch';
import { DrillShell } from '../ui/DrillShell';
import { ListenPanel } from '../ui/ListenPanel';
import { SplitPianoKeys, stepSplitPianoCursor } from '../ui/Piano';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

export function ChordsDrill(props: CommonDrillProps) {
  const { mode } = props;
  const [kind, setKind] = useState<ChordQuestionKind>('quality');
  const [chosenScope, setScope] = useState<ChordScope>('both');
  const scope: ChordScope =
    mode === 'timed'
      ? chosenScope
      : props.topic === 'Triads'
        ? 'triads'
        : props.topic
          ? 'sevenths'
          : 'both';
  const [question, setQuestion] = useState<ChordQuestion>(() =>
    generateChordQuestion({ kind: 'quality', scope: 'both' }),
  );

  // Multi-part answer state (Chord name & Roman numeral)
  const [activeSection, setActiveSection] = useState<0 | 1 | 2>(0);
  const [selRoot, setSelRoot] = useState<string | undefined>(undefined);
  const [rootCursor, setRootCursor] = useState('F');
  const [selDegree, setSelDegree] = useState<number | undefined>(undefined);
  const [selQuality, setSelQuality] = useState<ChordQualityId | undefined>(undefined);
  const [selInversion, setSelInversion] = useState<ChordInversion | undefined>(undefined);

  const [wrongRoots, setWrongRoots] = useState<ReadonlySet<string>>(() => new Set());
  const [wrongDegrees, setWrongDegrees] = useState<ReadonlySet<number>>(() => new Set());
  const [wrongQualities, setWrongQualities] = useState<ReadonlySet<ChordQualityId>>(
    () => new Set(),
  );
  const [wrongInversions, setWrongInversions] = useState<ReadonlySet<ChordInversion>>(
    () => new Set(),
  );

  const typePool = useMemo(() => qualitiesForScope(scope), [scope]);
  const [earCursor, setEarCursor] = useState(() => Math.floor(typePool.length / 2));

  const inversionCount = scope === 'triads' ? 3 : 4;
  const inversionLabels =
    kind === 'roman'
      ? INVERSION_NUMERAL_LABELS.slice(0, inversionCount)
      : INVERSION_NAMES.slice(0, inversionCount);

  const session = useDrillSession(props, 'chords', `${kind} · ${scope}`, 120, {
    retryOnWrong: true,
  });
  const { feedback, locked, reset, answer, nextSkill } = session;

  // Chord -> broken upward arpeggio -> chord again
  const playChordSequence = useCallback((q: ChordQuestion) => {
    const events: ScheduledTone[] = [{ midis: q.midis, atSec: 0, durationSec: 1.35, gain: 0.16 }];
    q.midis.forEach((m, i) => {
      events.push({ midis: [m], atSec: 1.5 + i * 0.36, durationSec: 0.45, gain: 0.2 });
    });
    const finalAt = 1.5 + q.midis.length * 0.36 + 0.2;
    events.push({ midis: q.midis, atSec: finalAt, durationSec: 1.45, gain: 0.16 });
    pianoSynth.playSequence(events);
  }, []);

  const loadNext = useCallback(
    async (excludeId?: string) => {
      pianoSynth.stopAll();
      const isCurrent = reset();
      setActiveSection(0);
      setSelRoot(undefined);
      setRootCursor('F');
      setSelDegree(undefined);
      setSelQuality(undefined);
      setSelInversion(undefined);
      setWrongRoots(new Set());
      setWrongDegrees(new Set());
      setWrongQualities(new Set());
      setWrongInversions(new Set());
      setEarCursor(Math.floor(qualitiesForScope(scope).length / 2));

      let nextQ: ChordQuestion;
      if (mode === 'fsrs' && kind !== 'roman') {
        const pool = qualitiesForScope(scope);
        const due = await nextSkill({
          excludeId,
          matches: (id) => pool.some((q) => q.skillId === id),
        });
        if (!isCurrent()) return;
        const forced = due ? pool.find((c) => c.skillId === due.skillId) : undefined;
        nextQ = generateChordQuestion({ kind, scope, quality: forced });
      } else {
        nextQ = generateChordQuestion({ kind, scope });
      }
      setQuestion(nextQ);
      if (kind === 'ear') playChordSequence(nextQ);
    },
    [reset, kind, mode, nextSkill, playChordSequence, scope],
  );

  const recordOutcome = useCallback(
    (correct: boolean, wrongDetail?: string, guess?: string) => {
      if (correct || mode === 'fsrs') {
        playChordSequence(question);
      }

      if (!correct && mode === 'timed') {
        answer(
          question.quality.skillId,
          {
            correct: false,
            review: {
              title: chordSummary(question),
              guess,
              example: (
                <>
                  <Stave
                    clef={question.clef}
                    fifths={question.key?.fifths ?? 0}
                    events={[{ pitches: question.pitches, beats: 4 }]}
                    ariaLabel="Missed chord"
                  />
                  <Button variant="secondary" size="sm" onClick={() => playChordSequence(question)}>
                    Replay chord
                  </Button>
                </>
              ),
            },
            summary: 'Try again',
            detail: wrongDetail,
          },
          () => void loadNext(question.quality.skillId),
        );
        return;
      }

      answer(
        question.quality.skillId,
        {
          correct,
          summary: chordSummary(question),
          detail: !correct ? wrongDetail : undefined,
        },
        () => void loadNext(question.quality.skillId),
      );
    },
    [answer, loadNext, mode, playChordSequence, question],
  );

  const canCheck =
    kind === 'quality'
      ? selRoot !== undefined && selQuality !== undefined && selInversion !== undefined
      : kind === 'roman'
        ? selDegree !== undefined && selQuality !== undefined && selInversion !== undefined
        : false;

  const handleCheck = useCallback(() => {
    if (locked || !canCheck) return;
    const wrongParts: string[] = [];

    if (kind === 'quality') {
      if (selRoot !== question.rootAscii) {
        wrongParts.push('the root');
        if (selRoot) setWrongRoots((prev) => new Set(prev).add(selRoot));
      }
    } else if (kind === 'roman') {
      if (selDegree !== question.degree) {
        wrongParts.push('the numeral');
        if (selDegree !== undefined) setWrongDegrees((prev) => new Set(prev).add(selDegree));
      }
    }

    if (selQuality !== question.quality.id) {
      wrongParts.push('the chord type');
      if (selQuality) setWrongQualities((prev) => new Set(prev).add(selQuality));
    }

    if (selInversion !== question.inversion) {
      wrongParts.push('the inversion');
      if (selInversion !== undefined) setWrongInversions((prev) => new Set(prev).add(selInversion));
    }

    if (wrongParts.length === 0) {
      recordOutcome(true);
      return;
    }

    const detail =
      wrongParts.length === 1
        ? `${wrongParts[0]![0]!.toUpperCase()}${wrongParts[0]!.slice(1)} is wrong`
        : `${wrongParts.slice(0, -1).join(', ')} and ${wrongParts.at(-1)} are wrong`;

    recordOutcome(
      false,
      detail,
      [
        kind === 'roman' ? ROMAN_NUMERALS[selDegree!] : selRoot,
        typePool.find((q) => q.id === selQuality)?.label,
        INVERSION_NAMES[selInversion!],
      ].join(' · '),
    );
  }, [
    canCheck,
    kind,
    locked,
    typePool,
    question.degree,
    question.inversion,
    question.quality.id,
    question.rootAscii,
    recordOutcome,
    selDegree,
    selInversion,
    selQuality,
    selRoot,
  ]);

  const handleEarSelect = useCallback(
    (spec: ChordQualitySpec, idx: number) => {
      if (locked) return;
      setEarCursor(idx);
      if (spec.id === question.quality.id) {
        recordOutcome(true);
        return;
      }
      setWrongQualities((prev) => new Set(prev).add(spec.id));
      recordOutcome(false, undefined, spec.label);
    },
    [locked, question.quality.id, recordOutcome],
  );

  const earCols = typePool.length === 4 ? 4 : 3;

  useMusicShortcuts(
    (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        playChordSequence(question);
        return;
      }
      if (locked) return;

      if (kind === 'ear') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setEarCursor((c) => Math.max(0, c - 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setEarCursor((c) => Math.min(typePool.length - 1, c + 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setEarCursor((c) => (c >= earCols ? c - earCols : c));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setEarCursor((c) => (c + earCols < typePool.length ? c + earCols : c));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const spec = typePool[earCursor];
          if (spec) handleEarSelect(spec, earCursor);
        }
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        setActiveSection((s) => ((s + (e.shiftKey ? 2 : 1)) % 3) as 0 | 1 | 2);
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        handleCheck();
        return;
      }

      // Section 0 on Chord name: SplitPianoKeys controls
      if (kind === 'quality' && activeSection === 0) {
        if (
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown'
        ) {
          e.preventDefault();
          const dir =
            e.key === 'ArrowLeft'
              ? 'left'
              : e.key === 'ArrowRight'
                ? 'right'
                : e.key === 'ArrowUp'
                  ? 'up'
                  : 'down';
          const next = stepSplitPianoCursor(rootCursor, dir);
          setRootCursor(next);
          setSelRoot(next);
          return;
        }
        const upper = e.key.toUpperCase() as Letter;
        if (LETTERS.includes(upper)) {
          e.preventDefault();
          setRootCursor(upper);
          setSelRoot(upper);
          if (selQuality === undefined) setActiveSection(1);
          return;
        }
      }

      // Up/Down switch sections on non-piano rows
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveSection((s) => Math.max(0, s - 1) as 0 | 1 | 2);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveSection((s) => Math.min(2, s + 1) as 0 | 1 | 2);
        return;
      }

      // 1-9 select on the active row
      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (kind === 'roman' && activeSection === 0 && idx < ROMAN_NUMERALS.length) {
          e.preventDefault();
          setSelDegree(idx);
          if (selQuality === undefined) setActiveSection(1);
        } else if (activeSection === 1 && idx < typePool.length) {
          e.preventDefault();
          setSelQuality(typePool[idx]!.id);
          if (selInversion === undefined) setActiveSection(2);
        } else if (activeSection === 2 && idx < inversionCount) {
          e.preventDefault();
          setSelInversion(idx as ChordInversion);
        }
      }
    },
    { enabled: session.active && !session.modalOpen && !locked },
  );

  return (
    <DrillShell
      question={
        kind === 'ear'
          ? 'Which type of chord is this?'
          : kind === 'roman' && question.key
            ? `Which chord is this in ${question.key.name}?`
            : 'Which chord is this?'
      }
      mode={mode}
      session={session}
      onStart={() => loadNext()}
      controls={
        <>
          <SegmentedPills
            value={kind}
            onChange={setKind}
            label="Chord task"
            size="sm"
            options={[
              { value: 'quality', label: 'Chord name' },
              { value: 'roman', label: 'Roman numeral' },
              { value: 'ear', label: 'By ear' },
            ]}
          />
          {mode === 'timed' && (
            <SegmentedPills
              value={scope}
              onChange={setScope}
              label="Chords"
              size="sm"
              options={[
                { value: 'triads', label: 'Triads' },
                { value: 'sevenths', label: '7th chords' },
                { value: 'both', label: 'Both' },
              ]}
            />
          )}
        </>
      }
      audioAction={
        (kind !== 'ear' || locked) && (
          <Button variant="secondary" onClick={() => playChordSequence(question)}>
            Play chord
          </Button>
        )
      }
      stage={
        kind === 'ear' && !locked ? (
          <ListenPanel onPlay={() => playChordSequence(question)} />
        ) : (
          <Stave
            clef={question.clef}
            fifths={question.key?.fifths ?? 0}
            width={600}
            height={168}
            events={[
              {
                pitches: question.pitches,
                beats: 4,
                state: locked ? (feedback?.correct ? 'correct' : 'wrong') : 'default',
              },
            ]}
            ariaLabel="Chord on stave"
          />
        )
      }
      answerArea={
        kind === 'ear' ? (
          <div className="ch-ear-grid" data-cols={earCols}>
            {typePool.map((spec, idx) => (
              <Button
                key={spec.id}
                data-correct={locked && spec.id === question.quality.id}
                data-cursor={!locked && earCursor === idx}
                data-wrong={wrongQualities.has(spec.id)}
                variant="secondary"
                disabled={locked}
                onClick={() => handleEarSelect(spec, idx)}
              >
                {spec.label}
              </Button>
            ))}
          </div>
        ) : (
          <div className="ks-board chords-board" data-kind={kind}>
            {kind === 'quality' ? (
              <>
                <div className="chords-top-row">
                  <div className="ks-row-wrap" data-active={activeSection === 0}>
                    <div className="ks-row-label">Root</div>
                    <SplitPianoKeys
                      selected={selRoot}
                      active={locked ? question.rootAscii : undefined}
                      cursor={!locked && activeSection === 0 ? rootCursor : undefined}
                      wrong={wrongRoots}
                      disabled={locked}
                      onSelect={(name) => {
                        setActiveSection(0);
                        setRootCursor(name);
                        setSelRoot(name);
                      }}
                    />
                  </div>

                  <div className="ks-row-wrap" data-active={activeSection === 1}>
                    <div className="ks-row-label">Chord type</div>
                    <div
                      className="ks-row chords-type-grid"
                      data-cols={typePool.length === 9 ? 3 : 2}
                      role="group"
                      aria-label="Chord type"
                    >
                      {typePool.map((spec) => (
                        <button
                          key={spec.id}
                          type="button"
                          className="ks-acc"
                          aria-pressed={selQuality === spec.id}
                          data-wrong={wrongQualities.has(spec.id)}
                          disabled={locked}
                          onClick={() => {
                            setActiveSection(1);
                            setSelQuality(spec.id);
                          }}
                        >
                          {spec.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ks-row-wrap" data-active={activeSection === 2}>
                  <div className="ks-row-label">Inversion</div>
                  <div
                    className="ks-row"
                    data-long
                    data-cols={inversionCount}
                    role="group"
                    aria-label="Inversion"
                  >
                    {inversionLabels.map((label, idx) => (
                      <button
                        key={label}
                        type="button"
                        className="ks-acc"
                        aria-pressed={selInversion === idx}
                        data-wrong={wrongInversions.has(idx as ChordInversion)}
                        disabled={locked}
                        onClick={() => {
                          setActiveSection(2);
                          setSelInversion(idx as ChordInversion);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="ks-row-wrap" data-active={activeSection === 0}>
                  <div className="ks-row-label">Numeral</div>
                  <div className="ks-row" data-cols={7} role="group" aria-label="Roman numeral">
                    {ROMAN_NUMERALS.map((num, idx) => (
                      <button
                        key={num}
                        type="button"
                        className="ks-acc"
                        aria-pressed={selDegree === idx}
                        data-wrong={wrongDegrees.has(idx)}
                        disabled={locked}
                        onClick={() => {
                          setActiveSection(0);
                          setSelDegree(idx);
                        }}
                      >
                        {selQuality ? formatRomanNumeral(idx, selQuality, 0) : num}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="chords-roman-row">
                  <div className="ks-row-wrap" data-active={activeSection === 1}>
                    <div className="ks-row-label">Chord type</div>
                    <div
                      className="ks-row chords-type-grid"
                      data-cols={typePool.length === 9 ? 3 : 2}
                      role="group"
                      aria-label="Chord type"
                    >
                      {typePool.map((spec) => (
                        <button
                          key={spec.id}
                          type="button"
                          className="ks-acc"
                          aria-pressed={selQuality === spec.id}
                          data-wrong={wrongQualities.has(spec.id)}
                          disabled={locked}
                          onClick={() => {
                            setActiveSection(1);
                            setSelQuality(spec.id);
                          }}
                        >
                          {spec.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="ks-row-wrap" data-active={activeSection === 2}>
                    <div className="ks-row-label">Inversion</div>
                    <div
                      className="ks-row chords-type-grid"
                      data-cols={inversionCount === 3 ? 1 : 2}
                      role="group"
                      aria-label="Inversion"
                    >
                      {inversionLabels.map((label, idx) => (
                        <button
                          key={label}
                          type="button"
                          className="ks-acc"
                          aria-pressed={selInversion === idx}
                          data-wrong={wrongInversions.has(idx as ChordInversion)}
                          disabled={locked}
                          onClick={() => {
                            setActiveSection(2);
                            setSelInversion(idx as ChordInversion);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="ks-actions">
              <Button variant="primary" disabled={locked || !canCheck} onClick={handleCheck}>
                Check
              </Button>
            </div>
          </div>
        )
      }
    />
  );
}
