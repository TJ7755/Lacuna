import { recordUsageAction } from '../../usage/actions';
import { ModalBackdrop } from '../ui/ModalBackdrop';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AppLink as Link } from '../ui/AppLink';
import { useSearchData } from '../../state/useSearchData';
import { searchCardsInScope } from '@lacuna/core/db/search';
import type { Card, Course, Lesson } from '@lacuna/core/db/types';
import { useMotionSpeed, speedMultiplier } from '../../state/motionSpeed';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { SearchResultOption } from './SearchResultOption';
import { globalSearch } from './globalSearch';
import { searchPages, usePalettePages } from './palettePages';
import { hitKey, hitPath, type PalettePage, type SearchHit } from './searchPresentation';
import './CommandPalette.css';

/** A single ordered list of page, Help, navigation, Card and Question hits. */
type PaletteHit = SearchHit;

const MAX_RESULTS = 40;
const NO_PAGES: PalettePage[] = [];
const pageHit = (page: PalettePage): PaletteHit => ({ kind: 'page', page });

/** The visible sidebar's search button, which the palette opens out of and folds back into. */
function searchButton() {
  const button = document.querySelector('.today-sidebar:not([data-drawer]) .today-search');
  const box = button?.getBoundingClientRect();
  return box?.width ? box : undefined;
}
const place = (box: DOMRect, origin = { left: 0, top: 0 }) => ({
  left: `${box.left - origin.left}px`,
  top: `${box.top - origin.top}px`,
  width: `${box.width}px`,
  height: `${box.height}px`,
});

/** Quick search: a keyboard-summoned overlay for jumping straight to content. */
export function CommandPalette({
  open,
  onClose,
  onShortcuts,
  returnFocusTarget,
}: {
  open: boolean;
  onClose: () => void;
  onShortcuts?: () => void;
  returnFocusTarget?: RefObject<HTMLElement | null>;
}) {
  if (!open) return null;
  return (
    <GlobalPaletteDialog
      onClose={onClose}
      onShortcuts={onShortcuts}
      returnFocusTarget={returnFocusTarget}
    />
  );
}

function GlobalPaletteDialog({
  onClose,
  onShortcuts,
  returnFocusTarget,
}: {
  onClose: () => void;
  onShortcuts?: () => void;
  returnFocusTarget?: RefObject<HTMLElement | null>;
}) {
  const searchData = useSearchData();
  const pages = usePalettePages(searchData?.courses, onShortcuts);
  // Rank the complete list before applying the palette's result cap.
  const search = useCallback(
    (query: string): PaletteHit[] => [
      ...searchPages(query, pages).map(pageHit),
      ...globalSearch(query, searchData),
    ],
    [searchData, pages],
  );
  return (
    <CommandPaletteDialog
      onClose={onClose}
      returnFocusTarget={returnFocusTarget}
      label="Quick search"
      inputLabel="Search all content"
      placeholder="Search…"
      search={search}
      pages={pages}
      limit={MAX_RESULTS}
    />
  );
}

/**
 * Quick search narrowed to one lesson's cards, primary and linked, for Ctrl/Cmd+F on a
 * lesson. Portalled, as page-owned dialogs are, so the page's transforms cannot clip it.
 */
export function LessonCardsPalette({
  cards,
  course,
  lesson,
  navigationState,
  onClose,
  returnFocusTarget,
}: {
  cards: Card[];
  course: Course;
  lesson: Lesson;
  /** Router state for an opened card, so its editor returns to the lesson. */
  navigationState?: unknown;
  onClose: () => void;
  returnFocusTarget?: RefObject<HTMLElement | null>;
}) {
  const search = useCallback(
    (query: string) =>
      searchCardsInScope(
        query,
        { cards, courses: [course], lessons: [lesson] },
        { parseQuery: true },
      ),
    [cards, course, lesson],
  );
  return createPortal(
    <CommandPaletteDialog
      onClose={onClose}
      returnFocusTarget={returnFocusTarget}
      label="Find cards"
      inputLabel="Find cards in this lesson"
      placeholder="Find cards in this lesson…"
      search={search}
      navigationState={navigationState}
      scoped
    />,
    document.body,
  );
}

function CommandPaletteDialog({
  onClose,
  returnFocusTarget,
  label,
  inputLabel,
  placeholder,
  search,
  pages = NO_PAGES,
  limit,
  navigationState,
  scoped = false,
}: {
  onClose: () => void;
  returnFocusTarget?: RefObject<HTMLElement | null>;
  label: string;
  inputLabel: string;
  placeholder: string;
  search: (query: string) => PaletteHit[];
  /** Listed before anything is typed. */
  pages?: PalettePage[];
  /** Caps the list and offers the full results page beyond it. */
  limit?: number;
  navigationState?: unknown;
  /** Ctrl/Cmd+F reselects the field; Ctrl/Cmd+K hands over to Quick search. */
  scoped?: boolean;
}) {
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(
    returnFocusTarget?.current ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null),
  );
  const trapRef = useFocusTrap(true, { autoFocusSelector: 'input', returnFocus: false });

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [active, setActive] = useState(0);

  // Deferring the search keeps input updates urgent without imposing a fixed delay.
  const searching = query.trim() !== '';
  const found = useMemo(() => search(deferredQuery), [search, deferredQuery]);
  const start = useMemo(() => pages.map(pageHit), [pages]);
  const allResults = searching ? found : start;
  const results = limit === undefined ? allResults : allResults.slice(0, limit);
  const hasVisibleResults = results.length > 0;
  const opened = useRef(false);
  const searched = useRef(false);
  const resultList = useRef<HTMLUListElement>(null);
  const selectionChanged = useRef(false);
  useEffect(() => {
    if (!selectionChanged.current) return;
    resultList.current
      ?.querySelector<HTMLElement>(`#palette-option-${active}`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    selectionChanged.current = false;
  }, [active]);

  // Reset and focus when the palette mounts.
  useEffect(() => {
    if (!opened.current) recordUsageAction('search-opened');
    opened.current = true;
    setQuery('');
    setActive(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (searching && !searched.current) recordUsageAction('search-used');
    searched.current = searching;
  }, [searching]);

  // AppShell removes `inert` from the page after this dialog unmounts. Return
  // focus on the next frame so the browser can accept focus on the trigger.
  useEffect(
    () => () => {
      const trigger = returnFocusRef.current;
      requestAnimationFrame(() => {
        if (trigger?.isConnected) trigger.focus();
      });
    },
    [],
  );

  useEffect(() => setActive(results.length > 0 ? 0 : -1), [results.length, query, deferredQuery]);

  const panel = useRef<HTMLDivElement>(null);
  const skin = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = panel.current;
    if (m === 0 || !box?.animate) return;
    const from = scoped ? undefined : searchButton();
    if (!from) {
      box.animate([{ opacity: 0, transform: 'translateY(-10px) scale(0.97)' }, {}], {
        duration: 220 * m,
        easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)',
      });
      return;
    }
    const to = box.getBoundingClientRect();
    skin.current!.animate(
      [
        { ...place(from, to), borderRadius: '18px' },
        { ...place(to, to), borderRadius: '26px' },
      ],
      { duration: 320 * m, easing: 'cubic-bezier(0.3, 1.2, 0.4, 1)' },
    );
    body.current!.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 160 * m,
      delay: 120 * m,
      fill: 'backwards',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);

  function dismiss() {
    const box = panel.current?.getBoundingClientRect();
    const to = scoped ? undefined : searchButton();
    onClose();
    if (m === 0 || !box?.width || !to || !skin.current?.animate) return;
    // The dialog has already gone, so nothing waits for its surface to fold away.
    const ghost = document.createElement('div');
    ghost.className = 'palette-skin';
    ghost.dataset.closing = '';
    ghost.setAttribute('aria-hidden', 'true');
    document.body.append(ghost);
    void ghost
      .animate(
        [
          { ...place(box), borderRadius: '26px', opacity: 1 },
          { ...place(to), borderRadius: '18px', opacity: 0 },
        ],
        { duration: 200 * m, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' },
      )
      .finished.finally(() => ghost.remove());
  }

  function closeForNavigation() {
    // The destination owns focus; dismissal alone returns it to the opener.
    returnFocusRef.current = null;
    onClose();
  }

  function go(index: number) {
    const hit = results[index];
    if (!hit) return;
    if (hit.kind === 'page' && hit.page.run) {
      onClose();
      hit.page.run();
      return;
    }
    recordUsageAction('search-result-opened');
    closeForNavigation();
    void navigate(
      hitPath(hit),
      navigationState === undefined ? undefined : { state: navigationState },
    );
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === 'Escape') {
      // Dismissal belongs to the dialog, not to the page beneath it.
      e.stopPropagation();
      dismiss();
    } else if (scoped && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
      const key = e.key.toLowerCase();
      if (key === 'f') {
        e.preventDefault();
        inputRef.current?.select();
      } else if (key === 'k') {
        // AppShell's Quick search takes over and returns focus to this dialog's opener.
        returnFocusRef.current?.focus();
        returnFocusRef.current = null;
        onClose();
      }
    } else if (e.target !== inputRef.current) {
      return;
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectionChanged.current = true;
      setActive((a) => (results.length > 0 ? Math.min(a + 1, results.length - 1) : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectionChanged.current = true;
      setActive((a) => (results.length > 0 ? Math.max(a - 1, 0) : -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (hasVisibleResults && query === deferredQuery) go(active);
    }
  }

  return (
    <div
      ref={trapRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="visible-viewport palette-overlay fixed inset-x-0 z-50 flex items-start justify-center pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
    >
      <ModalBackdrop shade={30} onClick={dismiss} />
      <div ref={panel} className="relative w-full max-w-[520px]" onKeyDown={onKeyDown}>
        <div ref={skin} aria-hidden="true" className="palette-skin" />
        <div
          ref={body}
          className="palette-body relative flex flex-col overflow-hidden rounded-[26px] p-2"
        >
          <input
            ref={inputRef}
            role="combobox"
            aria-label={inputLabel}
            aria-controls={hasVisibleResults ? 'palette-listbox' : undefined}
            aria-expanded={hasVisibleResults}
            aria-autocomplete="list"
            aria-activedescendant={
              hasVisibleResults && active >= 0 && active < results.length
                ? `palette-option-${active}`
                : undefined
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="w-full flex-none bg-transparent px-3.5 pb-3.5 pt-2.5 text-[1.1875rem] text-ink outline-none focus-visible:shadow-none placeholder:text-ink-faint"
          />
          <div aria-live="polite" aria-atomic="true" className="sr-only">
            {!searching
              ? 'Type to search'
              : results.length === 0
                ? `No results for ${deferredQuery}`
                : `${results.length < allResults.length ? `${results.length} of ` : ''}${allResults.length} ${allResults.length === 1 ? 'result' : 'results'} available`}
          </div>
          {results.length > 0 ? (
            <ul
              ref={resultList}
              id="palette-listbox"
              role="listbox"
              className="min-h-0 overflow-y-auto"
            >
              {results.map((hit, i) => (
                <li key={hitKey(hit)} role="presentation">
                  <SearchResultOption
                    index={i}
                    hit={hit}
                    query={searching ? deferredQuery : ''}
                    id={`palette-option-${i}`}
                    selected={i === active}
                    onSelect={() => setActive(i)}
                    onOpen={() => go(i)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            searching && (
              <p className="wrap-anywhere px-3.5 pb-3 pt-1 text-ink-faint">
                Nothing matches &ldquo;{deferredQuery}&rdquo;.
              </p>
            )
          )}
          {searching && limit !== undefined && allResults.length > limit && (
            <div className="flex flex-none items-center justify-between gap-3 pl-3.5 text-sm text-ink-faint">
              <span>
                {results.length} of {allResults.length} results
              </span>
              <Link
                to={`/search?${new URLSearchParams({ q: query })}`}
                onClick={closeForNavigation}
                className="inline-flex min-h-11 items-center rounded-full px-3.5 font-semibold text-ink"
              >
                See all results
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
