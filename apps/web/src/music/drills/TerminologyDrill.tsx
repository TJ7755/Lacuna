import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { IGCSE_TERMS, IGCSE_TOPICS, type IgcseTerm } from '../curriculum/igcseTerms';
import { pickRandom, shuffle } from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

type TermTaskMode = 'options' | 'typed' | 'define';

function normaliseTerm(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchesTerm(input: string, item: IgcseTerm): boolean {
  const norm = normaliseTerm(input);
  if (!norm) return false;
  if (norm === normaliseTerm(item.term)) return true;
  return item.aliases.some((alias) => norm === normaliseTerm(alias));
}

function buildOptions(target: IgcseTerm, pool: readonly IgcseTerm[]): IgcseTerm[] {
  const sameTopic = shuffle(
    pool.filter((t) => t.id !== target.id && t.topicIndex === target.topicIndex),
  );
  const others = shuffle(
    pool.filter((t) => t.id !== target.id && t.topicIndex !== target.topicIndex),
  );
  const distractors = [...sameTopic, ...others].slice(0, 3);
  return shuffle([target, ...distractors]);
}

export function TerminologyDrill(props: CommonDrillProps) {
  const { mode, modalOpen } = props;
  const [taskMode, setTaskMode] = useState<TermTaskMode>('options');
  const [topicFilter, setTopicFilter] = useState<number | 'all'>('all');
  const [term, setTerm] = useState<IgcseTerm>(() => IGCSE_TERMS[0]!);
  const [options, setOptions] = useState<IgcseTerm[]>(() =>
    buildOptions(IGCSE_TERMS[0]!, IGCSE_TERMS),
  );
  const [typed, setTyped] = useState('');

  const inputRef = useRef<HTMLInputElement | null>(null);

  const session = useDrillSession(
    props,
    'terms',
    `${taskMode} · ${topicFilter === 'all' ? 'All topics' : IGCSE_TOPICS[topicFilter]}`,
    60,
  );
  const { sprint, feedback, reset, answer } = session;

  const loadNext = useCallback(
    async (nextTopic = topicFilter, excludeId?: string) => {
      const isCurrent = reset();
      setTyped('');

      const pool =
        nextTopic === 'all' ? IGCSE_TERMS : IGCSE_TERMS.filter((t) => t.topicIndex === nextTopic);

      let picked: IgcseTerm | undefined;
      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId: 'terms',
          excludeId,
          matches: nextTopic === 'all' ? undefined : (id) => pool.some((term) => term.id === id),
        });
        if (!isCurrent()) return;
        if (due) picked = IGCSE_TERMS.find((t) => t.id === due.skillId);
      }
      if (!picked) {
        const filtered = pool.filter((t) => t.id !== excludeId);
        picked = pickRandom(filtered.length ? filtered : pool);
      }

      setTerm(picked);
      setOptions(buildOptions(picked, IGCSE_TERMS));
    },
    [reset, mode, topicFilter],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (taskMode === 'typed' && !feedback && !modalOpen) inputRef.current?.focus();
  }, [taskMode, feedback, modalOpen, sprint.phase]);

  const finishAnswer = useCallback(
    (correct: boolean) => {
      const summary = correct ? `Correct — ${term.term}` : `Answer: ${term.term}`;

      answer(
        term.id,
        {
          correct,
          summary,
          detail: term.definition,
        },
        () => void loadNext(topicFilter, term.id),
      );
    },
    [answer, loadNext, term, topicFilter],
  );

  useMusicShortcuts(
    (e) => {
      if (feedback) return;
      if (taskMode !== 'typed') {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < options.length) {
          e.preventDefault();
          finishAnswer(options[idx]!.id === term.id);
        }
      }
    },
    { enabled: session.active && !modalOpen },
  );

  return (
    <DrillShell
      title="IGCSE Terminology"
      subtitle={
        taskMode === 'define'
          ? 'Which definition matches this term?'
          : 'Which term matches this definition?'
      }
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
            label="Terminology mode"
            size="sm"
            options={[
              { value: 'options', label: 'Choose term' },
              { value: 'typed', label: 'Type term' },
              { value: 'define', label: 'Choose definition' },
            ]}
          />
          <select
            aria-label="Filter by IGCSE topic"
            value={topicFilter === 'all' ? 'all' : String(topicFilter)}
            onChange={(e) => {
              e.currentTarget.blur();
              const next = e.target.value === 'all' ? 'all' : Number(e.target.value);
              setTopicFilter(next);
              void loadNext(next);
            }}
            className="lacuna-select max-w-[290px] truncate border bg-paper"
          >
            <option value="all">All 25 IGCSE topics (235 terms)</option>
            {IGCSE_TOPICS.map((t, idx) => (
              <option key={t} value={idx}>
                {t}
              </option>
            ))}
          </select>
        </>
      }
      stage={
        <div className="flex max-w-xl flex-col items-center gap-3 px-2 py-4 text-center">
          <div className="rounded-full border border-line bg-surface px-3 py-0.5 text-xs font-medium text-ink-soft">
            {term.topic}
          </div>
          <p className="font-display text-2xl leading-snug text-ink">
            {taskMode === 'define' ? term.term : term.definition}
          </p>
        </div>
      }
      answerArea={
        taskMode !== 'typed' ? (
          <div className="mx-auto grid grid-cols-2" data-definitions={taskMode === 'define'}>
            {options.map((opt) => (
              <Button
                key={opt.id}
                data-correct={Boolean(feedback) && opt.id === term.id}
                variant="secondary"
                disabled={Boolean(feedback)}
                onClick={() => finishAnswer(opt.id === term.id)}
              >
                <span className="text-balance">
                  {taskMode === 'define' ? opt.definition : opt.term}
                </span>
              </Button>
            ))}
          </div>
        ) : (
          <form
            className="mx-auto flex max-w-md items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!feedback) finishAnswer(matchesTerm(typed, term));
            }}
          >
            <input
              ref={inputRef}
              type="text"
              aria-label="Your answer"
              required
              value={typed}
              disabled={Boolean(feedback)}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Type the musical term…"
              className="h-11 flex-1 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-accent-ink focus:outline-none"
            />
            <Button variant="primary" type="submit" disabled={Boolean(feedback)}>
              Check
            </Button>
          </form>
        )
      }
    />
  );
}
