import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { createStoredValue } from '../../state/localSetting';
import { IGCSE_TERMS, IGCSE_TOPICS, type IgcseTerm } from '../curriculum/igcseTerms';
import { shuffle } from '../theory/pitch';
import { markTyped, termOptions } from '../theory/terminology';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

type Task = 'options' | 'typed' | 'define';
const labels = { options: 'Choose term', typed: 'Type term', define: 'Practise definitions' };
const topics = IGCSE_TOPICS.map((name, index) => ({
  index,
  name,
  count: IGCSE_TERMS.filter((t) => t.topicIndex === index).length,
}));
const all = topics.map((t) => t.index);
const savedTopics = createStoredValue<number[]>({
  key: 'lacuna.musicTermTopics',
  parse: (raw) => {
    const ids = all.filter((i) => raw?.split(',').includes(String(i)));
    return ids.length ? ids : all;
  },
  serialise: (ids) => ids.join(','),
});
function TopicPicker({
  chosen,
  change,
  count,
}: {
  chosen: number[];
  change: (ids: number[]) => void;
  count: number;
}) {
  function toggle(ids: number[], on: boolean) {
    const next = all.filter((i) => (ids.includes(i) ? on : chosen.includes(i)));
    change(next);
    savedTopics.write(next);
  }
  return (
    <details
      className="term-topics"
      onToggle={(e) => {
        if (e.currentTarget.open)
          e.currentTarget.closest('.setup-body')?.scrollIntoView({ block: 'nearest' });
      }}
    >
      <summary>
        {chosen.length === all.length
          ? 'All topics'
          : chosen.length + ' of ' + all.length + ' topics'}{' '}
        · {count} terms
      </summary>
      <div>
        {['Areas of study', 'Elements of music'].map((title, i) => {
          const group = topics.filter((t) => t.name.startsWith('AoS') === (i === 0));
          return (
            <section key={title}>
              <div>
                <strong>{title}</strong>
                {[true, false].map((on) => (
                  <button
                    type="button"
                    key={String(on)}
                    onClick={() =>
                      toggle(
                        group.map((t) => t.index),
                        on,
                      )
                    }
                  >
                    {on ? 'All' : 'None'}
                  </button>
                ))}
              </div>
              {group.map((t) => (
                <label key={t.index}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(t.index)}
                    onChange={(e) => toggle([t.index], e.target.checked)}
                  />
                  {t.name}
                  <span>{t.count}</span>
                </label>
              ))}
            </section>
          );
        })}
      </div>
    </details>
  );
}
interface Miss {
  term: IgcseTerm;
  answers: string[];
  attempts: number;
  gaveUp: boolean;
}
export function TerminologyDrill(props: CommonDrillProps) {
  const timed = props.mode === 'timed';
  const [task, setTask] = useState<Task>('options');
  const current = timed && task === 'define' ? 'options' : task;
  const define = current === 'define';
  const [chosen, setChosen] = useState(() => {
    const ids = savedTopics.read();
    const initial = IGCSE_TERMS.find((t) => t.id === props.initialSkillId);
    return initial && !ids.includes(initial.topicIndex)
      ? [...ids, initial.topicIndex].sort((a, b) => a - b)
      : ids;
  });
  const pool = IGCSE_TERMS.filter((t) => chosen.includes(t.topicIndex));
  const variant =
    labels[current] +
    ' · ' +
    (chosen.length === all.length ? 'All topics' : chosen.map((i) => IGCSE_TOPICS[i]).join(', '));
  const session = useDrillSession(props, 'terms', variant, 120, {
    retryOnWrong: true,
    retryForMastery: !define,
  });
  const [term, setTerm] = useState(IGCSE_TERMS[0]!);
  const [choices, setChoices] = useState<IgcseTerm[]>([]);
  const [text, setText] = useState('');
  const [close, setClose] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [history, setHistory] = useState<Miss[]>([]);
  const [stats, setStats] = useState({ done: 0, got: 0 });
  const [ready, setReady] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement | null>(null);
  // The outgoing question can unmount after the next text area takes focus.
  const attachArea = useCallback((node: HTMLTextAreaElement | null) => {
    if (node) area.current = node;
  }, []);
  const deck = useRef<IgcseTerm[]>([]);
  const queue = useRef<{ term: IgcseTerm; due: number }[]>([]);
  const [missed, setMissed] = useState(false);
  const locked = !ready || session.locked || pool.length < 4;
  async function draw(done: number) {
    const valid = session.reset();
    setReady(false);
    if (pool.length < 4) return;
    const revisit = queue.current[0];
    let next: IgcseTerm;
    if (revisit && revisit.due <= done) {
      queue.current.shift();
      next = revisit.term;
    } else {
      if (!deck.current.length) deck.current = shuffle(pool);
      const available = deck.current;
      let index = available.length - 1;
      if (!timed) {
        const ids = new Set(available.map((t) => t.id));
        const due = await selectNextDueSkill({ moduleId: 'terms', matches: (id) => ids.has(id) });
        if (!valid()) return;
        const initialIndex = available.findIndex((t) => t.id === props.initialSkillId);
        if (initialIndex >= 0 && available.length === pool.length) index = initialIndex;
        else if (due && !due.isNew) index = available.findIndex((t) => t.id === due.skillId);
      }
      next = available.splice(index, 1)[0]!;
    }
    setTerm(next);
    setChoices(current === 'options' ? termOptions(next) : []);
    setText('');
    setMissed(false);
    setRevealed(false);
    setClose(false);
    setReady(true);
  }
  function start() {
    deck.current = [];
    queue.current = [];
    setStats({ done: 0, got: 0 });
    setHistory([]);
    void draw(0);
  }
  useEffect(() => {
    if (locked || session.modalOpen || !session.active || revealed) return;
    if (define) area.current?.focus();
    else field.current?.focus();
  }, [locked, session.modalOpen, session.active, revealed, define, term, session.questionIndex]);
  function submit(correct: boolean, said = '', gaveUp = false) {
    if (locked) return;
    setClose(false);
    if (!correct) {
      setHistory((old) => {
        const previous = missed ? old[0] : undefined;
        const answers = previous?.answers ?? [];
        const item = {
          term,
          answers: said && !answers.includes(said) ? [...answers, said] : answers,
          attempts: (previous?.attempts ?? 0) + 1,
          gaveUp,
        };
        return [
          item,
          ...(define ? old.filter((r) => r.term !== term) : missed ? old.slice(1) : old),
        ];
      });
      setMissed(true);
    }
    const done = stats.done + 1;
    if (define) {
      setStats({ done, got: stats.got + Number(correct) });
      if (!correct) queue.current.push({ term, due: done + 4 });
    }
    session.answer(
      term.id,
      {
        correct,
        gaveUp,
        summary: gaveUp
          ? 'The answer was ' + term.term
          : correct
            ? 'Correct — ' + term.term
            : define
              ? 'Not quite'
              : 'Try again',
      },
      () => void draw(done),
    );
    if (define) void session.advance();
  }
  function choose(t: IgcseTerm) {
    if (missed && history[0]?.answers.includes(t.term)) return;
    submit(t === term, t.term);
  }
  function check() {
    const result = markTyped(text, term);
    if (result === 'empty') return;
    if (result === 'close') {
      session.clearFeedback();
      setClose(true);
    } else submit(result === 'right', text.trim());
    field.current?.select();
  }
  function reveal() {
    area.current?.blur();
    setRevealed(true);
  }
  useMusicShortcuts(
    (e) => {
      const key = e.key.toLowerCase();
      if (current === 'options' && /^[1-4]$/.test(key)) {
        e.preventDefault();
        choose(choices[Number(key) - 1]!);
      } else if (define && revealed && (key === 'y' || key === 'n')) {
        e.preventDefault();
        submit(key === 'y', text.trim());
      }
    },
    { enabled: session.active && !session.modalOpen && !locked },
  );
  const reviewable = !define && session.active && missed && !locked ? history.slice(1) : history;
  const review = reviewable.length > 0 && (
    <details className="term-review">
      <summary>
        {define ? 'To revisit' : 'Mistakes this round'} ({reviewable.length})
      </summary>
      {reviewable.map((r, i) => (
        <details key={reviewable.length - i}>
          <summary>
            {r.term.term}
            {timed ? ' · −' + 5 * r.attempts : ''}
          </summary>
          <p>{r.term.definition}</p>
          <p>{IGCSE_TOPICS[r.term.topicIndex]}</p>
          {timed && missed && !locked && i === 0 && !session.active && (
            <p>Unfinished when the round ended.</p>
          )}
          {r.answers.length > 0 ? (
            <p>
              Your answer{r.answers.length > 1 ? 's' : ''} — {r.answers.join(', ')}
            </p>
          ) : (
            define && <p>No answer written</p>
          )}
          {r.gaveUp && <p>Answer shown</p>}
        </details>
      ))}
    </details>
  );
  const tally = (
    <p className="text-sm text-ink-soft">
      {stats.done} marked · {stats.got} got it · {stats.done - stats.got} not quite
    </p>
  );
  return (
    <DrillShell
      title="Music terminology"
      subtitle={
        define ? 'Write the definition in your own words.' : 'Which term matches this definition?'
      }
      mode={props.mode}
      session={session}
      onStart={start}
      startDisabled={pool.length < 4}
      onFinishStudy={define ? session.configure : undefined}
      controls={
        <>
          <SegmentedPills<Task>
            label="Terminology mode"
            size="sm"
            value={current}
            onChange={(t) => {
              setTask(t);
              setHistory([]);
              setStats({ done: 0, got: 0 });
            }}
            options={(Object.keys(labels) as Task[])
              .filter((t) => !timed || t !== 'define')
              .map((value) => ({ value, label: labels[value] }))}
          />
          <TopicPicker chosen={chosen} change={setChosen} count={pool.length} />
          {pool.length < 4 && <p>Choose at least four terms.</p>}
          {define && !session.active && stats.done > 0 && (
            <>
              {tally}
              {review}
            </>
          )}
        </>
      }
      stage={
        <div className="term-question">
          {define && tally}
          <p className="text-ink-soft">{term.topic.replace(/^AoS (\d) /, 'Area of study $1 · ')}</p>
          <h2>{define ? term.term : term.definition}</h2>
          {define && (
            <>
              <textarea
                ref={attachArea}
                aria-label="Your definition"
                placeholder="Write your definition…"
                value={text}
                readOnly={revealed}
                disabled={locked}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    reveal();
                  }
                }}
              />
              {revealed && (
                <div aria-live="polite">
                  <strong>Model answer</strong>
                  <p>{term.definition}</p>
                  {term.aliases.length > 0 && <p>Also accepted — {term.aliases.join(', ')}</p>}
                </div>
              )}
            </>
          )}
        </div>
      }
      answerArea={
        current === 'options' ? (
          <div className="grid grid-cols-2 mx-auto">
            {choices.map((t, i) => {
              const wrong = missed && history[0]?.answers.includes(t.term);
              return (
                <Button
                  key={t.id}
                  variant="secondary"
                  disabled={locked || wrong}
                  data-wrong={wrong}
                  data-correct={session.feedback?.correct && t === term}
                  onClick={() => choose(t)}
                >
                  <kbd>{i + 1}</kbd>
                  {t.term}
                </Button>
              );
            })}
          </div>
        ) : define ? (
          <div className="term-actions">
            {revealed ? (
              <>
                <Button
                  variant="secondary"
                  disabled={locked}
                  onClick={() => submit(false, text.trim())}
                >
                  Not quite <kbd>N</kbd>
                </Button>
                <Button disabled={locked} onClick={() => submit(true)}>
                  Got it <kbd>Y</kbd>
                </Button>
              </>
            ) : (
              <Button disabled={locked} onClick={reveal}>
                Show model answer <kbd>Ctrl / ⌘ + Enter</kbd>
              </Button>
            )}
          </div>
        ) : (
          <form
            className="term-actions"
            onSubmit={(e) => {
              e.preventDefault();
              check();
            }}
          >
            <input
              ref={field}
              aria-label="Your answer"
              autoComplete="off"
              spellCheck={false}
              placeholder="Type the musical term…"
              disabled={locked}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setClose(false);
                session.clearFeedback();
              }}
            />
            <Button type="submit" disabled={locked || !text.trim()}>
              Check
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={locked}
              onClick={() => submit(false, '', true)}
            >
              Show answer
            </Button>
            {close && (
              <p role="status">
                Close — check the spelling and try again.{timed ? ' No points lost.' : ''}
              </p>
            )}
          </form>
        )
      }
      history={review}
    />
  );
}
