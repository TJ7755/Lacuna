import { useEffect, useMemo, useRef, useState } from 'react';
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
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

interface Question {
  instrument: InstrumentEntry;
  clip: InstrumentClip;
  guesses: string[];
  number: number;
}

export function InstrumentListeningDrill(
  props: CommonDrillProps & { category: InstrumentCategory },
) {
  const { category, mode } = props;
  const pool = useMemo(() => instrumentsForCategory(category), [category]);
  const families = useMemo(() => [...new Set(pool.map((i) => i.family))], [pool]);
  const session = useDrillSession(props, category, 'All instruments', 120, {
    retryOnWrong: true,
    retryForMastery: true,
  });
  const [failed, setFailed] = useState(false);
  function play(clip: InstrumentClip) {
    setFailed(false);
    clipPlayer.play(clip.url, () => setFailed(true));
  }
  const [playing, setPlaying] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [history, setHistory] = useState<Question[]>([]);
  const bags = useRef(new Map<string, InstrumentClip[]>());
  const board = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(0);
  const timed = mode === 'timed';

  useEffect(() => {
    const unsubscribe = clipPlayer.subscribe(setPlaying);
    return () => {
      unsubscribe();
      clipPlayer.stop();
    };
  }, []);

  async function draw(previous?: Question) {
    const current = session.reset();
    clipPlayer.stop();
    setQuestion(null);
    const options = pool.filter((i) => i !== previous?.instrument);
    let instrument = previous
      ? undefined
      : options.find((i) => i.id === props.initialSkillId && !timed);
    if (!timed && !instrument) {
      const due = await selectNextDueSkill({
        moduleId: category,
        excludeId: previous?.instrument.id,
        matches: (id) => options.some((i) => i.id === id),
      });
      if (!current()) return;
      instrument = options.find((i) => i.id === due?.skillId);
    }
    instrument ??= pickRandom(options);
    let bag = bags.current.get(instrument.id);
    if (!bag?.length) {
      bag = shuffle(instrument.clips);
      bags.current.set(instrument.id, bag);
    }
    const clip = bag.pop()!;
    setQuestion({ instrument, clip, guesses: [], number: (previous?.number ?? 0) + 1 });
    play(clip);
  }

  function choose(entry: InstrumentEntry) {
    if (!question || session.locked) return;
    const correct = entry === question.instrument;
    if (!correct) setQuestion({ ...question, guesses: [...question.guesses, entry.name] });
    else {
      clipPlayer.stop();
      if (question.guesses.length) setHistory((items) => [question, ...items]);
    }
    session.answer(
      question.instrument.id,
      { correct, summary: correct ? 'Correct — ' + entry.name : 'Try again' },
      () => void draw(question),
    );
  }

  useMusicShortcuts(
    (e) => {
      if (!question) return;
      if (e.key === ' ') {
        e.preventDefault();
        play(question.clip);
        return;
      }
      if (session.locked) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        choose(pool[cursor]!);
        return;
      }
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      if (e.target instanceof HTMLButtonElement) e.target.blur();
      const buttons = Array.from(board.current!.querySelectorAll('button'));
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        setCursor((cursor + (e.key === 'ArrowLeft' ? -1 : 1) + buttons.length) % buttons.length);
        return;
      }
      const from = buttons[cursor]!;
      const direction = e.key === 'ArrowUp' ? -1 : 1;
      let nearest = Infinity;
      buttons.forEach((b, index) => {
        const distance = direction * (b.offsetTop - from.offsetTop);
        const cost = distance * 10000 + Math.abs(b.offsetLeft - from.offsetLeft);
        if (distance > 0 && cost < nearest) {
          nearest = cost;
          setCursor(index);
        }
      });
    },
    { enabled: session.active && !session.modalOpen },
  );

  const mistakes =
    !session.active && question?.guesses.length && !session.locked
      ? [question, ...history]
      : history;
  return (
    <DrillShell
      title={category === 'orchestral' ? 'Orchestral instruments' : 'World music instruments'}
      subtitle="Which instrument is playing?"
      mode={mode}
      session={session}
      onStart={() => {
        bags.current.clear();
        setHistory([]);
        setCursor(0);
        void draw();
      }}
      instructions="Use the arrow keys to move, Enter to answer and Space to replay."
      onFinishStudy={session.configure}
      stage={
        <Button
          variant="secondary"
          disabled={!question}
          onClick={(event) => {
            event.currentTarget.blur();
            if (question) play(question.clip);
          }}
        >
          <span className="instrument-level" data-playing={playing} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          {failed ? 'Playback failed. Retry' : playing ? 'Replay' : 'Play excerpt'}
        </Button>
      }
      answerArea={
        <div
          className="instrument-board"
          ref={board}
          onKeyDown={(e) => {
            if (e.key === ' ' && question) {
              e.preventDefault();
              play(question.clip);
            }
          }}
        >
          {families.map((family) => (
            <div className="instrument-family" key={family} role="group" aria-label={family}>
              <h2>{family}</h2>
              <div>
                {pool
                  .filter((i) => i.family === family)
                  .map((entry) => (
                    <Button
                      key={entry.id}
                      variant="secondary"
                      disabled={!question || session.locked}
                      data-cursor={pool[cursor] === entry}
                      data-wrong={question?.guesses.includes(entry.name)}
                      data-correct={session.locked && entry === question?.instrument}
                      onFocus={() => setCursor(pool.indexOf(entry))}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        choose(entry);
                      }}
                    >
                      {entry.name}
                    </Button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      }
      history={
        mistakes.length > 0 && (
          <details className="instrument-history">
            <summary>Mistakes ({mistakes.length})</summary>
            {failed && !session.active && (
              <p role="alert">Playback failed. Try replaying the clip.</p>
            )}
            {mistakes.map((item) => (
              <details key={item.number}>
                <summary>
                  Clip {item.number} · {item.instrument.name}
                  {timed ? ' · −' + item.guesses.length * 5 : ''}
                </summary>
                <p>
                  You chose {Array.from(new Set(item.guesses)).join(', ')}.
                  {item === question && !session.locked
                    ? ' The round ended before you answered correctly.'
                    : ''}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    play(item.clip);
                  }}
                >
                  Replay clip
                </Button>{' '}
                <a
                  className="underline"
                  href={item.clip.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.clip.sourceTitle}
                </a>{' '}
                · {item.clip.licence}
              </details>
            ))}
          </details>
        )
      }
    />
  );
}
