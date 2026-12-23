import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { AppLink as Link } from '../components/ui/AppLink';
import { buttonClassName } from '../components/ui/buttonStyles';
import { SearchIcon } from '../components/ui/icons';
import { FeedbackSection } from '../components/feedback/FeedbackSection';
import { usePageShortcuts } from '../hooks/usePageShortcuts';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { HELP_ALIASES, HELP_GROUPS, helpTopics } from './help/helpTopics';
import { searchHelp } from './help/searchHelp';
import { HelpTopicRow } from './help/HelpTopicRow';
import '../components/course/coursePage.css';
import '../components/course/courseRows.css';
import './HelpPage.css';

function fragment() {
  try {
    return decodeURIComponent(window.location.hash.split('#').at(-1) ?? '');
  } catch {
    return '';
  }
}

export function HelpPage() {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  /** Results the reader has opened or closed; the best match starts open. */
  const [switched, setSwitched] = useState<ReadonlySet<string>>(() => new Set());
  const [target, setTarget] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const [speed] = useMotionSpeed();
  const multiplier = speedMultiplier(speed);
  const searching = query.trim() !== '';
  const topics = searchHelp(query);

  usePageShortcuts({ '/': () => search.current?.focus() });

  useEffect(() => {
    function reveal() {
      // HashRouter navigation uses pushState; native fragment changes still need a listener.
      const hash = fragment();
      const id = HELP_ALIASES[hash] ?? hash;
      if (!helpTopics.some((topic) => topic.id === id)) return;
      setQuery('');
      setExpanded((previous) => new Set([...previous, id]));
      setTarget(id);
    }
    reveal();
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, [location.key]);

  useEffect(() => {
    if (!target) return;
    document.getElementById(target)?.scrollIntoView({ block: 'start' });
    if (multiplier === 0) setTarget(null);
  }, [target, multiplier, location.key]);

  function find(text: string) {
    setQuery(text);
    setSwitched(new Set());
  }

  /** The arrow keys walk the questions, with the search field above the first. */
  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const inSearch = event.target === search.current;
    if (event.key === 'Escape' && inSearch && query) find('');
    else {
      const rows = [...(list.current?.querySelectorAll<HTMLElement>('.help-question') ?? [])];
      const at = rows.indexOf(event.target as HTMLElement);
      if (!inSearch && at < 0) return;
      if (event.key === 'ArrowDown' || (event.key === 'Enter' && inSearch)) rows[at + 1]?.focus();
      else if (event.key === 'ArrowUp' && !inSearch) (rows[at - 1] ?? search.current)?.focus();
      else return;
    }
    event.preventDefault();
  }

  function row(topic: (typeof helpTopics)[number], index: number) {
    return (
      <HelpTopicRow
        key={topic.id}
        topic={topic}
        open={searching ? switched.has(topic.id) !== (index === 0) : expanded.has(topic.id)}
        onRevealed={() => {
          if (target !== topic.id) return;
          document.getElementById(target)?.scrollIntoView({ block: 'start' });
          setTarget(null);
        }}
        onToggle={() => {
          setTarget(null);
          (searching ? setSwitched : setExpanded)((previous) => {
            const next = new Set(previous);
            if (!next.delete(topic.id)) next.add(topic.id);
            return next;
          });
        }}
      />
    );
  }

  return (
    <div className="course-column course-body" onKeyDown={onKeyDown}>
      <header className="course-head">
        <h1>Help</h1>
      </header>
      <label className="course-find">
        <SearchIcon width={20} height={20} />
        <input
          ref={search}
          type="search"
          aria-label="Search help"
          placeholder="What are you stuck on?"
          value={query}
          onChange={(event) => find(event.target.value)}
        />
      </label>
      <div ref={list}>
        {!searching ? (
          HELP_GROUPS.map((group) => (
            <section key={group}>
              <h2 className="course-heading">{group}</h2>
              {topics.filter((topic) => topic.group === group).map(row)}
            </section>
          ))
        ) : topics.length ? (
          <div className="pt-4">{topics.map(row)}</div>
        ) : (
          <p role="status" className="course-empty">
            No matching answers
          </p>
        )}
      </div>
      <footer className="mt-10 pb-10">
        <FeedbackSection />
        <nav aria-label="Related pages" className="-ml-3 mt-4 flex flex-wrap gap-2">
          <Link to="/settings" className={buttonClassName('ghost', 'sm')}>
            Settings
          </Link>
          <Link to="/analytics" className={buttonClassName('ghost', 'sm')}>
            Progress
          </Link>
        </nav>
      </footer>
    </div>
  );
}
