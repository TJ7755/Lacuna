import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { CadenceMelodyStave } from '../notation/CadenceMelodyStave';
import { pianoSynth, type ScheduledTone } from '../audio/pianoSynth';
import {
  CADENCE_MAJOR_KEYS,
  CADENCE_MINOR_KEYS,
  CADENCE_SPECS,
  generateCadenceQuestion,
  type CadenceId,
  type CadenceQuestion,
} from '../theory/cadences';
import type { KeyMode, KeySignature } from '../theory/keys';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

const TEMPO_BPM = 92;
const SEC_PER_BEAT = 60 / TEMPO_BPM;

type ActiveRow = 0 | 1 | 2;

function shortKeyLabel(key: KeySignature): string {
  return key.name.replace(/ (major|minor)$/, '');
}

export function CadencesDrill(props: CommonDrillProps) {
  const { mode } = props;
  const [modeFilter, setModeFilter] = useState<'both' | KeyMode>('both');
  const [harder, setHarder] = useState(false);
  const [question, setQuestion] = useState<CadenceQuestion>(() =>
    generateCadenceQuestion({ modeFilter: 'both', harder: false }),
  );
  const [selectedCadence, setSelectedCadence] = useState<CadenceId | null>(null);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [wrongCadences, setWrongCadences] = useState<readonly CadenceId[]>([]);
  const [wrongKeys, setWrongKeys] = useState<readonly string[]>([]);
  const [activeRow, setActiveRow] = useState<ActiveRow>(0);
  const [activeNoteIndex, setActiveNoteIndex] = useState<number | null>(null);

  const timersRef = useRef<number[]>([]);

  const clearPlayTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    setActiveNoteIndex(null);
  }, []);

  useEffect(() => clearPlayTimers, [clearPlayTimers]);

  const session = useDrillSession(
    props,
    'cadences',
    `${modeFilter} · ${harder ? 'Harder' : 'Standard'}`,
    180,
    { retryOnWrong: true },
  );
  const { feedback, locked, reset, answer } = session;

  const majorDisabled = !harder && modeFilter === 'minor';
  const minorDisabled = !harder && modeFilter === 'major';

  const enabledRows = useMemo<readonly ActiveRow[]>(() => {
    const rows: ActiveRow[] = [0];
    if (!majorDisabled) rows.push(1);
    if (!minorDisabled) rows.push(2);
    return rows;
  }, [majorDisabled, minorDisabled]);

  const playProgression = useCallback(
    (q: CadenceQuestion, highlight = true) => {
      clearPlayTimers();
      const events: ScheduledTone[] = [];
      for (let i = 0; i < q.chords.length; i++) {
        const chord = q.chords[i]!;
        const atSec = chord.startBeat * SEC_PER_BEAT;
        const durationSec = Math.max(0.25, chord.beats * SEC_PER_BEAT - 0.04);
        const [bass, tenor, alto, soprano] = chord.voices;
        events.push({
          midis: [bass, tenor, alto],
          atSec,
          durationSec,
          gain: 0.2,
        });
        events.push({
          midis: [soprano],
          atSec,
          durationSec,
          gain: 0.21,
        });

        if (!highlight) continue;
        const timerId = window.setTimeout(
          () => setActiveNoteIndex(i),
          Math.max(0, Math.round((atSec + 0.03) * 1000)),
        );
        timersRef.current.push(timerId);
      }

      const endTimer = window.setTimeout(
        () => setActiveNoteIndex(null),
        Math.round((16 * SEC_PER_BEAT + 0.25) * 1000),
      );
      timersRef.current.push(endTimer);

      pianoSynth.playSequence(events);
    },
    [clearPlayTimers],
  );

  const loadNext = useCallback(
    async (nextModeFilter = modeFilter, nextHarder = harder, excludeId?: string) => {
      pianoSynth.stopAll();
      clearPlayTimers();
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
      setSelectedCadence(null);
      setSelectedKeyId(null);
      setWrongCadences([]);
      setWrongKeys([]);
      setActiveRow(0);
      playProgression(nextQ);
    },
    [clearPlayTimers, reset, harder, mode, modeFilter, playProgression],
  );

  const skillId = `cad:${question.cadence.id}:${question.endKey.mode}`;

  const handleCheck = useCallback(() => {
    if (locked || !selectedCadence || !selectedKeyId) return;

    const cadOk = selectedCadence === question.cadence.id;
    const keyOk = selectedKeyId === question.endKey.id;
    const correct = cadOk && keyOk;

    if (!correct) {
      if (!cadOk) {
        setWrongCadences((prev) =>
          prev.includes(selectedCadence) ? prev : [...prev, selectedCadence],
        );
      }
      if (!keyOk) {
        setWrongKeys((prev) => (prev.includes(selectedKeyId) ? prev : [...prev, selectedKeyId]));
      }
    }

    const modDetail = question.modulates
      ? `Modulated from ${question.key.name} to the ${question.modulationTarget}${question.pivotSummary ? ` (${question.pivotSummary})` : ''}.`
      : `${question.key.name} · ${question.chords.map((c) => c.numeral).join(' – ')}`;

    const partHint =
      !cadOk && !keyOk
        ? 'Both the cadence and the ending key are wrong.'
        : !cadOk
          ? 'The key is right, but the cadence is wrong.'
          : 'The cadence is right, but the ending key is wrong.';

    const summary = correct
      ? `Correct — ${question.cadence.label} cadence (${question.cadenceRomans}) in ${question.endKey.name}`
      : mode === 'timed'
        ? partHint
        : `${question.cadence.label} cadence (${question.cadenceRomans}) in ${question.endKey.name}`;

    const detail = correct ? modDetail : mode === 'timed' ? undefined : `${partHint} ${modDetail}`;

    answer(
      skillId,
      {
        correct,
        review: correct
          ? undefined
          : {
              title:
                question.cadence.label +
                ' (' +
                question.cadenceRomans +
                ') · ' +
                question.endKey.name,
              guess:
                CADENCE_SPECS.find((c) => c.id === selectedCadence)?.label +
                ' · ' +
                [...CADENCE_MAJOR_KEYS, ...CADENCE_MINOR_KEYS].find((k) => k.id === selectedKeyId)
                  ?.name,
              example: (
                <>
                  <CadenceMelodyStave question={question} cadenceState="correct" />
                  <p>{modDetail}</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => playProgression(question, false)}
                  >
                    Replay phrase
                  </Button>
                </>
              ),
            },
        summary,
        detail,
      },
      () => void loadNext(modeFilter, harder, skillId),
    );
  }, [
    answer,
    harder,
    loadNext,
    locked,
    mode,
    modeFilter,
    question,
    playProgression,
    selectedCadence,
    selectedKeyId,
    skillId,
  ]);

  const chooseCadence = useCallback(
    (id: CadenceId) => {
      if (locked) return;
      setSelectedCadence(id);
      setWrongCadences((prev) => prev.filter((item) => item !== id));
    },
    [locked],
  );

  const chooseKey = useCallback(
    (keyId: string) => {
      if (locked) return;
      setSelectedKeyId(keyId);
      setWrongKeys((prev) => prev.filter((item) => item !== keyId));
    },
    [locked],
  );

  useMusicShortcuts(
    (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        playProgression(question);
        return;
      }
      if (locked) return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const currentIdx = enabledRows.indexOf(activeRow);
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (currentIdx + dir + enabledRows.length) % enabledRows.length;
        setActiveRow(enabledRows[nextIdx]!);
        return;
      }

      if (e.key === 'Enter') {
        if (selectedCadence && selectedKeyId) {
          e.preventDefault();
          handleCheck();
        }
        return;
      }

      const num = Number(e.key);
      if (!Number.isInteger(num) || num < 1 || num > 9) return;
      const idx = num - 1;

      if (activeRow === 0 && idx < CADENCE_SPECS.length) {
        e.preventDefault();
        chooseCadence(CADENCE_SPECS[idx]!.id);
        const nextKeyRow = enabledRows.find((r) => r !== 0);
        if (nextKeyRow !== undefined) setActiveRow(nextKeyRow);
      } else if (activeRow === 1 && !majorDisabled && idx < CADENCE_MAJOR_KEYS.length) {
        e.preventDefault();
        chooseKey(CADENCE_MAJOR_KEYS[idx]!.id);
      } else if (activeRow === 2 && !minorDisabled && idx < CADENCE_MINOR_KEYS.length) {
        e.preventDefault();
        chooseKey(CADENCE_MINOR_KEYS[idx]!.id);
      }
    },
    { enabled: session.active && !session.modalOpen },
  );

  const cadenceState = feedback ? (feedback.correct ? 'correct' : 'wrong') : null;

  return (
    <DrillShell
      title="Cadences"
      subtitle="Name the cadence at the end of the phrase, and its key."
      mode={mode}
      session={session}
      onStart={() => void loadNext()}
      controls={
        <>
          <SegmentedPills
            value={modeFilter}
            onChange={(v) => {
              setModeFilter(v);
              setSelectedKeyId(null);
              if (session.active) void loadNext(v, harder);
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
              const nextHarder = v === 'harder';
              setHarder(nextHarder);
              setSelectedKeyId(null);
              if (session.active) void loadNext(modeFilter, nextHarder);
            }}
            label="Difficulty"
            size="sm"
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'harder', label: 'Harder (modulations)' },
            ]}
          />
        </>
      }
      audioAction={
        <Button variant="secondary" size="sm" onClick={() => playProgression(question)}>
          Play phrase
        </Button>
      }
      stage={
        <div className="cadence-score w-full">
          <CadenceMelodyStave
            question={question}
            activeIndex={activeNoteIndex}
            cadenceState={cadenceState}
          />
        </div>
      }
      answerArea={
        <div className="ks-board cadences-board">
          <div className="ks-row-wrap" data-active={activeRow === 0}>
            <span className="ks-row-label">Cadence</span>
            <div className="ks-row" data-cols="4" role="group" aria-label="Cadence type">
              {CADENCE_SPECS.map((cad) => (
                <button
                  key={cad.id}
                  type="button"
                  className="ks-acc"
                  aria-pressed={selectedCadence === cad.id}
                  data-wrong={wrongCadences.includes(cad.id) || undefined}
                  disabled={locked}
                  onClick={() => {
                    setActiveRow(0);
                    chooseCadence(cad.id);
                  }}
                >
                  {cad.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ks-row-wrap" data-active={activeRow === 1}>
            <span className="ks-row-label">Major key</span>
            <div className="ks-row" data-cols="9" role="group" aria-label="Major ending key">
              {CADENCE_MAJOR_KEYS.map((key) => (
                <button
                  key={key.id}
                  type="button"
                  className="ks-acc"
                  aria-pressed={selectedKeyId === key.id}
                  data-wrong={wrongKeys.includes(key.id) || undefined}
                  disabled={locked || majorDisabled}
                  onClick={() => {
                    setActiveRow(1);
                    chooseKey(key.id);
                  }}
                >
                  {shortKeyLabel(key)}
                </button>
              ))}
            </div>
          </div>

          <div className="ks-row-wrap" data-active={activeRow === 2}>
            <span className="ks-row-label">Minor key</span>
            <div className="ks-row" data-cols="9" role="group" aria-label="Minor ending key">
              {CADENCE_MINOR_KEYS.map((key) => (
                <button
                  key={key.id}
                  type="button"
                  className="ks-acc"
                  aria-pressed={selectedKeyId === key.id}
                  data-wrong={wrongKeys.includes(key.id) || undefined}
                  disabled={locked || minorDisabled}
                  onClick={() => {
                    setActiveRow(2);
                    chooseKey(key.id);
                  }}
                >
                  {shortKeyLabel(key)}
                </button>
              ))}
            </div>
          </div>

          <div className="ks-actions">
            <Button
              variant="primary"
              size="sm"
              disabled={locked || !selectedCadence || !selectedKeyId}
              onClick={handleCheck}
            >
              Check
            </Button>
          </div>
        </div>
      }
    />
  );
}
