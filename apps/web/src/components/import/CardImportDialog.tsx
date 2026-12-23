import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { dialogKeyDown, useEditorKeys } from '../../hooks/dialogKeys';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { checkDuplicatesBatch } from '../../db/cardRepository';
import {
  canReverseImportCard,
  importCardCount,
  MAX_IMPORT_CARDS,
  type CardImportContent,
} from '../../db/cardImport';
import { FORMAT_LABELS, type ImportFormat } from '../../db/importEngine';
import type { ParsedCard } from '../../db/import';
import { recordUsageAction } from '../../usage/actions';
import { countOf } from '../../utils/plural';
import { CourseFoot } from '../course/CourseFoot';
import '../course/coursePage.css';
import { Button } from '../ui/Button';
import { DialogHeader, DialogPanel } from '../ui/DialogPanel';
import { Select } from '../ui/Select';
import { Toggle } from '../ui/Toggle';
import { CardImportPreview } from './CardImportPreview';
import { CardImportStrip } from './CardImportStrip';
import { useCardImportSource } from './useCardImportSource';
import './CardImportDialog.css';

const FORMATS = ['csv', 'tsv', 'markdown-table', 'markdown-list', 'json', 'plain-text'] as const;
const turned = (card: ParsedCard): ParsedCard =>
  canReverseImportCard(card) ? { ...card, front: card.back, back: card.front } : card;

export interface CardImportDialogProps {
  initialTitle?: string;
  presentation?: 'dialog' | 'panel';
  initialFile?: File;
  /** Where the cards go, for callers that let the learner choose. */
  destination?: ReactNode;
  canImport?: boolean;
  onBusyChange?: (busy: boolean) => void;
  /** Omit for an existing destination, whose name is shown without renaming it. */
  titleLabel?: 'Course title' | 'Lesson title';
  targetName?: string;
  schedulingUnitId?: string;
  /** The colour of the course receiving the cards. */
  hue?: string;
  /** Pasted text kept by the caller across this form's unmount. */
  initialText?: string;
  onTextChange?: (text: string) => void;
  /** A file's own name, which may suit what it becomes. */
  onSourceName?: (name: string) => void;
  onCancel: () => void;
  onImport: (content: CardImportContent, title: string) => Promise<void>;
}

/** Cards from text or a file: what is read shows straight away, and one press brings it in. */
export function CardImportDialog({
  initialTitle = '',
  presentation = 'dialog',
  initialFile,
  destination,
  canImport = true,
  onBusyChange,
  titleLabel,
  targetName,
  schedulingUnitId,
  hue,
  initialText,
  onTextChange,
  onSourceName,
  onCancel,
  onImport,
}: CardImportDialogProps) {
  const dialog = presentation === 'dialog';
  const reverseId = useId();
  const source = useCardImportSource(initialText, onTextChange);
  const fileInput = useRef<HTMLInputElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const loadedFile = useRef<File | undefined>(undefined);
  const [title, setTitle] = useState(initialTitle);
  const [swapped, setSwapped] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const [duplicates, setDuplicates] = useState(0);
  const trapRef = useFocusTrap(dialog, {
    autoFocusSelector: titleLabel && !initialTitle ? '#card-import-title' : '#card-import-text',
  });

  async function read(file: File | undefined) {
    if (!file || busyRef.current) return;
    setError('');
    onSourceName?.(file.name.replace(/\.[^.]+$/, ''));
    await source.readFile(file);
  }
  useEffect(() => {
    if (!initialFile || loadedFile.current === initialFile) return;
    loadedFile.current = initialFile;
    void read(initialFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  const parsed = source.apkg?.cards ?? source.result.cards;
  const cards = useMemo(
    () => (swapped && !source.apkg ? parsed.map(turned) : parsed),
    [parsed, swapped, source.apkg],
  );
  const shown = useDeferredValue(cards);
  const content: CardImportContent = source.apkg
    ? { kind: 'apkg', result: source.apkg }
    : { kind: 'text', cards, reverse };
  const count = importCardCount(content);
  const shownCount = useDeferredValue(count);
  const reversible = !source.apkg && cards.some(canReverseImportCard);

  const candidates = useMemo(
    () =>
      reverse && !source.apkg
        ? [...cards, ...cards.filter(canReverseImportCard).map(turned)]
        : cards,
    [cards, reverse, source.apkg],
  );
  useEffect(() => {
    setDuplicates(0);
    if (!schedulingUnitId || !candidates.length) return;
    let stale = false;
    void checkDuplicatesBatch(schedulingUnitId, candidates).then(
      (found) => {
        if (!stale) setDuplicates(found.size);
      },
      () => {},
    );
    return () => {
      stale = true;
    };
  }, [schedulingUnitId, candidates]);

  const problem =
    error ||
    (source.detected === 'share-code' && !source.apkg
      ? 'This is a course code. Import it from Lacuna course.'
      : source.error) ||
    (count > MAX_IMPORT_CARDS
      ? `This would create ${count.toLocaleString('en-GB')} cards. Use at most ${MAX_IMPORT_CARDS.toLocaleString('en-GB')} per import.`
      : '');
  const blocked = !!problem && problem !== error;
  const ready =
    count > 0 && !blocked && !source.reading && canImport && (!titleLabel || !!title.trim());
  const skipped = source.apkg?.skippedCards ?? source.result.skipped;
  const missingMedia = source.apkg?.skippedMedia ?? 0;
  const notes = [
    duplicates && `${countOf(duplicates, 'card')} already added`,
    skipped && `${countOf(skipped, source.apkg ? 'card' : 'line')} skipped`,
    missingMedia && `${countOf(missingMedia, 'media file')} missing`,
  ].filter(Boolean);
  const empty = !source.text && !source.apkg;

  function cancel() {
    if (busyRef.current) return;
    recordUsageAction('import-cancelled');
    onCancel();
  }
  async function confirm() {
    if (!ready || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    recordUsageAction('import-started');
    try {
      await onImport(content, title.trim());
      recordUsageAction('import-completed');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not import cards. Your input has been kept.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  // As a dialog it owns the keyboard (Escape cancels, Ctrl/Cmd+Enter imports); inline it leaves
  // keys to the shell and only cancels while nothing has been entered.
  const dialogKeys = dialogKeyDown({ onCancel: cancel, onSubmit: () => void confirm() });
  const pageKeys = useEditorKeys({ onCancel: cancel, onSubmit: () => void confirm() });

  /** Tab goes from the cards to what they still need, then straight to the button. */
  function onFieldKeys(event: KeyboardEvent<HTMLElement>) {
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    const target = event.target as HTMLElement;
    const named = target.matches('[data-import-destination-title], #card-import-title');
    if (event.key === 'Enter' && named && ready) {
      event.preventDefault();
      void confirm();
    } else if (event.key === 'Tab' && target.id === 'card-import-title') {
      event.preventDefault();
      trapRef.current?.querySelector<HTMLElement>('#card-import-text')?.focus();
    } else if (event.key === 'Tab' && (named || target.id === 'card-import-text')) {
      const next = ready
        ? primary.current
        : named || !count || blocked
          ? null
          : trapRef.current?.querySelector<HTMLInputElement>(
              '[data-import-destination-title], #card-import-title',
            );
      if (!next) return;
      event.preventDefault();
      next.focus();
    }
  }

  const body = (
    <section
      className="card-import"
      aria-label={dialog ? undefined : 'Import cards'}
      aria-busy={busy || source.reading}
      data-dragging={dragging || undefined}
      onKeyDown={onFieldKeys}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        // The page behind takes files too.
        event.stopPropagation();
        setDragging(false);
        void read(event.dataTransfer.files[0]);
      }}
    >
      {titleLabel && (
        <input
          id="card-import-title"
          className="card-import-name"
          aria-label={titleLabel}
          placeholder={titleLabel}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={busy}
        />
      )}
      {source.apkg ? (
        <div className="card-import-file">
          <strong>{source.filename}</strong>
          <span>Progress and media included</span>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              source.changeText('');
              requestAnimationFrame(() =>
                trapRef.current?.querySelector<HTMLElement>('#card-import-text')?.focus(),
              );
            }}
          >
            Paste instead
          </Button>
        </div>
      ) : (
        <textarea
          id="card-import-text"
          className="card-import-paste"
          data-empty={empty || undefined}
          aria-label="Paste your cards"
          placeholder={
            'One card per line. Separate question and answer with a tab or comma.\nQuizlet: choose Export, then paste here.'
          }
          value={source.text}
          onChange={(event) => {
            setError('');
            source.changeText(event.target.value);
          }}
          spellCheck={false}
          readOnly={busy}
          disabled={source.reading}
        />
      )}
      {!empty && (
        <>
          <div className="card-import-options">
            {!source.apkg && (
              <>
                <Toggle
                  id={reverseId}
                  label="Ask both ways"
                  checked={reverse}
                  onChange={setReverse}
                  disabled={busy || !reversible}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy || !reversible}
                  onClick={() => setSwapped(!swapped)}
                >
                  Swap sides
                </Button>
                <label className="card-import-format">
                  <span className="sr-only">Format</span>
                  <Select
                    value={source.format}
                    disabled={busy}
                    onChange={(event) => source.setFormat(event.target.value as ImportFormat | '')}
                  >
                    <option value="">Detect format</option>
                    {FORMATS.map((format) => (
                      <option key={format} value={format}>
                        {FORMAT_LABELS[format]}
                      </option>
                    ))}
                  </Select>
                </label>
              </>
            )}
            <p role="status">{notes.join('. ')}</p>
          </div>
          {count > 0 && (
            <>
              <CardImportStrip count={shownCount} hue={hue} />
              {destination && (
                <fieldset disabled={busy} className="contents">
                  {destination}
                </fieldset>
              )}
              <CardImportPreview cards={shown} media={source.apkg?.media} />
            </>
          )}
        </>
      )}
      <input
        ref={fileInput}
        type="file"
        aria-label="Upload cards"
        hidden
        accept=".csv,.tsv,.txt,.json,.md,.markdown,.html,.xml,.apkg"
        onChange={(event) => {
          void read(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <CourseFoot
        form={
          <>
            {source.reading && (
              <p role="status" className="sr-only">
                Reading file
              </p>
            )}
            {problem && (
              <p role="alert" className="text-center text-sm text-negative">
                {problem}
              </p>
            )}
            {empty ? (
              <Button
                variant="secondary"
                size="lg"
                className="w-full max-w-md"
                disabled={source.reading}
                onClick={() => fileInput.current?.click()}
              >
                Choose a file
              </Button>
            ) : (
              <Button
                ref={primary}
                variant="primary"
                size="lg"
                className="w-full max-w-md"
                disabled={!ready || busy}
                onClick={() => void confirm()}
              >
                {count ? `Import ${countOf(count, 'card')}` : 'Import cards'}
              </Button>
            )}
          </>
        }
      />
    </section>
  );

  if (dialog)
    return createPortal(
      <DialogPanel
        label="Import cards"
        trapRef={trapRef}
        onKeyDown={dialogKeys}
        className="card-import-dialog"
      >
        <DialogHeader
          title={targetName ? `Import into ${targetName}` : 'Import cards'}
          onClose={cancel}
          closeLabel="Close import"
        />
        {body}
      </DialogPanel>,
      document.body,
    );
  return (
    <div ref={trapRef} className="contents" {...pageKeys}>
      {body}
    </div>
  );
}
