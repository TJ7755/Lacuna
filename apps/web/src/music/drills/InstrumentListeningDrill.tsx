import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { clipPlayer } from '../audio/clipPlayer';
import {
  instrumentsForCategory,
  type InstrumentCategory,
  type InstrumentClip,
  type InstrumentEntry,
} from '../curriculum/instruments';
import { pickRandom, shuffle } from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell, ListenPrompt } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

interface ListeningQuestion {
  readonly instrument: InstrumentEntry;
  readonly clip: InstrumentClip;
  readonly options: readonly InstrumentEntry[];
}

function buildListeningQuestion(
  pool: readonly InstrumentEntry[],
  allInCategory: readonly InstrumentEntry[],
  forced?: InstrumentEntry,
): ListeningQuestion {
  const instrument = forced ?? pickRandom(pool);
  const clip = pickRandom(instrument.clips);
  const sameFamily = shuffle(
    allInCategory.filter((e) => e.id !== instrument.id && e.family === instrument.family),
  );
  const others = shuffle(
    allInCategory.filter((e) => e.id !== instrument.id && e.family !== instrument.family),
  );
  const distractors = [...sameFamily, ...others].slice(0, 5);
  return {
    instrument,
    clip,
    options: shuffle([instrument, ...distractors]),
  };
}

export function InstrumentListeningDrill(
  props: CommonDrillProps & { category: InstrumentCategory },
) {
  const { mode, modalOpen, category } = props;
  const allInstruments = useMemo(() => instrumentsForCategory(category), [category]);
  const families = useMemo(
    () => [...new Set(allInstruments.map((i) => i.family))],
    [allInstruments],
  );
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [isPlaying, setIsPlaying] = useState(false);
  const [question, setQuestion] = useState<ListeningQuestion>(() =>
    buildListeningQuestion(allInstruments, allInstruments),
  );

  const moduleId = category;
  const session = useDrillSession(
    props,
    moduleId,
    familyFilter === 'all' ? 'All families' : familyFilter,
    60,
  );
  const { sprint, feedback, reset, answer } = session;

  useEffect(() => clipPlayer.subscribe(setIsPlaying), []);

  const loadNext = useCallback(
    async (nextFamily = familyFilter, excludeId?: string, autoPlay = true) => {
      clipPlayer.stop();
      const isCurrent = reset();

      const pool =
        nextFamily === 'all'
          ? allInstruments
          : allInstruments.filter((i) => i.family === nextFamily);

      let forced: InstrumentEntry | undefined;
      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId,
          excludeId,
          matches: (id) => pool.some((item) => item.id === id),
        });
        if (!isCurrent()) return;
        if (due) forced = allInstruments.find((i) => i.id === due.skillId);
      }

      const filtered = pool.filter((i) => i.id !== excludeId);
      const nextQ = buildListeningQuestion(
        filtered.length ? filtered : pool,
        allInstruments,
        forced,
      );
      setQuestion(nextQ);
      if (autoPlay) clipPlayer.play(nextQ.clip.url);
    },
    [reset, allInstruments, familyFilter, mode, moduleId],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext(familyFilter, undefined, false);
    return () => clipPlayer.stop();
  }, [category, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAnswer = useCallback(
    (chosen: InstrumentEntry) => {
      if (feedback) return;
      const correct = chosen.id === question.instrument.id;
      const summary = correct
        ? `Correct — ${question.instrument.name}`
        : `That was ${question.instrument.name}`;
      const detail = `${question.instrument.family} · ${question.clip.sourceTitle} (${question.clip.licence})`;

      answer(
        question.instrument.id,
        {
          correct,
          summary,
          detail,
        },
        () => void loadNext(familyFilter, question.instrument.id, true),
      );
    },
    [answer, familyFilter, feedback, loadNext, question],
  );

  useMusicShortcuts(
    (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        clipPlayer.play(question.clip.url);
        return;
      }
      if (feedback) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < question.options.length) {
        e.preventDefault();
        handleAnswer(question.options[idx]!);
      }
    },
    { enabled: session.active && !modalOpen },
  );

  const title = category === 'orchestral' ? 'Orchestral Instruments' : 'World Music Instruments';
  return (
    <DrillShell
      title={title}
      subtitle="Listen to the recording and identify the instrument."
      mode={mode}
      session={session}
      onStart={() => {
        sprint.start();
        void loadNext(familyFilter, undefined, true);
      }}
      controls={
        <select
          aria-label="Filter by instrument family"
          value={familyFilter}
          onChange={(e) => {
            e.currentTarget.blur();
            setFamilyFilter(e.target.value);
            if (mode === 'fsrs') void loadNext(e.target.value, undefined, true);
          }}
          className="lacuna-select border bg-paper"
        >
          <option value="all">All families ({allInstruments.length} instruments)</option>
          {families.map((fam) => (
            <option key={fam} value={fam}>
              {fam}
            </option>
          ))}
        </select>
      }
      audioAction={
        <Button
          variant="secondary"
          size="sm"
          data-playing={isPlaying}
          onClick={() => (isPlaying ? clipPlayer.stop() : clipPlayer.play(question.clip.url))}
        >
          {isPlaying ? 'Stop' : 'Play excerpt'}
        </Button>
      }
      stage={<ListenPrompt playing={isPlaying}>Which instrument is playing?</ListenPrompt>}
      answerArea={
        <div className="mx-auto grid max-w-xl grid-cols-2 gap-2 sm:grid-cols-3">
          {question.options.map((opt) => (
            <Button
              key={opt.id}
              data-correct={Boolean(feedback) && opt.id === question.instrument.id}
              variant="secondary"
              disabled={Boolean(feedback)}
              onClick={() => handleAnswer(opt)}
            >
              <span className="text-balance">{opt.name}</span>
            </Button>
          ))}
        </div>
      }
    />
  );
}
