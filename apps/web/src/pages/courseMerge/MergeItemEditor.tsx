import { useEffect, useState } from 'react';
import type { ItemPayload } from '@lacuna/core/db/types';
import { NumericAnswerEditor } from '../../components/items/NumericAnswerEditor';
import { StructuredCardAnswer } from '../../components/items/StructuredCardAnswer';
import { MarkdownEditor } from '../../components/markdown/MarkdownEditor';
import { MarkdownView } from '../../components/markdown/MarkdownView';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { MeasuredHeight } from '../../components/ui/MeasuredHeight';
import { SectionCard } from '../../components/ui/SectionCard';
import { StepSwap } from '../../components/ui/StepSwap';
import { assetUrl } from '../../db/assets';
import { resolveAssetUrl } from '../../db/assetCache';
import type { MergeImage } from '../../db/courseMergeImages';
import {
  canReplaceMergePair,
  mergeEditError,
  type mergeCardTextType,
  type CourseMergeDecision,
} from '../../db/mergeCourses';

type FieldContent = {
  title: string;
  body: string;
  cloze?: boolean;
  textType?: ReturnType<typeof mergeCardTextType>;
  payload?: ItemPayload;
  image?: MergeImage;
};
type Version = { source: string; content: FieldContent };
export type ReviewItem = {
  id: string;
  key: string;
  lesson: string;
  kind: 'notes' | 'cards' | 'images';
  paired?: boolean;
  current?: FieldContent;
  incoming: Version[];
};

export function itemEditError(item: ReviewItem, decision: CourseMergeDecision | undefined) {
  if (!decision) return;
  const selected = decision.primary < 0 ? item.current : item.incoming[decision.primary]?.content;
  if (
    item.paired &&
    (decision.primary >= 0 || decision.edited) &&
    (!selected ||
      !canReplaceMergePair(
        selected.textType,
        decision.edited?.title ?? selected.title,
        decision.edited?.body ?? selected.body,
        selected.payload,
      ))
  ) {
    return 'Keep the incoming card as a separate copy to preserve this reversed pair.';
  }
  if (decision.edited) return mergeEditError(selected?.textType, decision.edited);
}

export function MergeItemEditor({
  item,
  decision,
  onChange,
  sourceIndex,
  onSourceChange,
  resolveMedia,
  disabled,
}: {
  item: ReviewItem;
  decision?: CourseMergeDecision;
  onChange: (decision: CourseMergeDecision, complete?: boolean) => void;
  sourceIndex: number;
  onSourceChange: (index: number) => void;
  resolveMedia: (markdown: string) => string;
  disabled: boolean;
}) {
  const [edit, setEdit] = useState(Boolean(decision?.edited));
  const primary = decision?.primary ?? (item.current ? -1 : 0);
  const copies = decision?.copies ?? [];
  const incoming = item.incoming[sourceIndex];
  const selected = primary < 0 ? item.current : item.incoming[primary]?.content;
  const baseline = selected ?? incoming.content;
  const edited = decision?.edited;
  const payload =
    baseline.payload?.kind === 'numeric' && edited?.numericAnswer
      ? { ...baseline.payload, answer: edited.numericAnswer }
      : baseline.payload;
  const result = edited ? { ...baseline, ...edited, payload } : selected;
  const cloze = baseline.cloze;
  const image = item.kind === 'images';
  const note = item.kind === 'notes';
  const error = itemEditError(item, decision);
  const incomingError = itemEditError(item, { primary: sourceIndex });
  const skipped = Boolean(decision && !edited && primary < 0 && !copies.length);
  const included = Boolean(decision && !edited && primary === sourceIndex);
  const showResultError = error && (!edit || payload?.kind !== 'numeric' || !edited?.title.trim());
  const sharedTitle =
    item.current?.title === incoming.content.title && !image ? incoming.content.title : undefined;
  const showResult = edit || edited || (primary >= 0 && primary !== sourceIndex);
  const withResult = (value: Partial<NonNullable<CourseMergeDecision['edited']>>) => {
    const nextEdit = edited ?? { title: baseline.title, body: baseline.body };
    onChange({
      primary: selected ? primary : sourceIndex,
      copies,
      edited: { ...nextEdit, ...value },
    });
  };
  const changePrimary = (next: number) => {
    setEdit(false);
    onChange(
      next < 0
        ? { primary: -1 }
        : { primary: next, copies: copies.filter((copy) => copy !== next) },
      true,
    );
  };
  const keepBoth = Boolean(item.current && item.incoming.length === 1 && (!edited || primary < 0));
  const toggledCopy = copies.includes(sourceIndex);
  const toggleCopy = () =>
    onChange(
      {
        ...decision,
        primary: keepBoth ? -1 : primary,
        copies: toggledCopy
          ? copies.filter((copy) => copy !== sourceIndex)
          : [...copies, sourceIndex],
      },
      keepBoth,
    );

  return (
    <SectionCard compact className="min-w-0 space-y-5 rounded-2xl! md:p-7">
      {sharedTitle && (
        <div className="text-xl font-semibold leading-snug text-ink">
          {note ? (
            sharedTitle
          ) : (
            <MarkdownView
              source={resolveMedia(sharedTitle)}
              clozeMode={item.current?.cloze ? 'back' : 'none'}
              enlargeImages
            />
          )}
        </div>
      )}
      <div className={item.current ? 'grid min-w-0 gap-4 md:grid-cols-2' : undefined}>
        {item.current && (
          <section className="min-w-0 p-4">
            <h2 className="mb-3 text-sm font-medium text-ink-soft">Current</h2>
            <ContentPreview
              item={item.current}
              note={note}
              resolveMedia={resolveMedia}
              showTitle={!sharedTitle}
            />
          </section>
        )}
        <section className={item.current ? 'min-w-0 rounded-2xl bg-ink/[0.04] p-4' : 'min-w-0'}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-medium text-ink-soft">
              {item.incoming.length === 1 ? incoming.source : 'Incoming'}
            </h2>
            {item.incoming.length > 1 && (
              <select
                aria-label="Incoming source"
                value={sourceIndex}
                className="max-w-full rounded-lg border border-line bg-surface px-2 py-1 text-sm text-ink"
                onChange={(event) => onSourceChange(Number(event.target.value))}
              >
                {item.incoming.map(({ source }, index) => (
                  <option value={index} key={index}>
                    {source}
                  </option>
                ))}
              </select>
            )}
          </div>
          <MeasuredHeight>
            <StepSwap stepKey={String(sourceIndex)}>
              <ContentPreview
                item={incoming.content}
                note={note}
                resolveMedia={resolveMedia}
                showTitle={!sharedTitle}
              />
            </StepSwap>
          </MeasuredHeight>
        </section>
      </div>
      <div>
        <div
          className="flex flex-wrap items-center justify-between gap-2"
          role="group"
          aria-label="Merge result"
        >
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant={skipped ? 'inverse' : 'ghost'}
              aria-pressed={skipped}
              className="[[data-step-departure=left]_&]:bg-ink/15 [[data-step-departure=left]_&]:text-ink"
              disabled={disabled}
              onClick={() => changePrimary(-1)}
            >
              {item.current ? 'Keep mine' : 'Skip'}
            </Button>
            <Button
              size="sm"
              variant={included ? 'inverse' : 'secondary'}
              aria-pressed={included}
              className="[[data-step-departure=right]_&]:border-positive/25 [[data-step-departure=right]_&]:bg-positive/15 [[data-step-departure=right]_&]:text-ink"
              disabled={disabled || Boolean(edited ? error : incomingError)}
              onClick={() =>
                edited && decision ? onChange(decision, true) : changePrimary(sourceIndex)
              }
            >
              {edited ? 'Keep result' : item.current ? 'Use incoming' : 'Add'}
            </Button>
            {!image && (keepBoth || primary !== sourceIndex || edited) && (
              <Button
                size="sm"
                variant={toggledCopy ? 'inverse' : 'ghost'}
                aria-pressed={toggledCopy}
                disabled={disabled}
                onClick={toggleCopy}
              >
                {keepBoth ? 'Keep both' : 'Add copy'}
              </Button>
            )}
          </div>
          {!image && (
            <Button
              size="sm"
              variant={edit ? 'inverse' : 'ghost'}
              aria-pressed={edit}
              disabled={disabled}
              onClick={() => setEdit((value) => !value)}
            >
              {edit ? 'Preview result' : 'Edit result'}
            </Button>
          )}
        </div>
        <MeasuredHeight>
          {item.paired && (primary >= 0 || decision?.edited || edit) && (
            <p className="pt-4 text-sm text-ink-soft">
              This result also updates the linked reverse card.
            </p>
          )}
          {showResult && (
            <div className="pt-6">
              <h2 className="mb-4 text-sm font-medium text-ink-soft">Result</h2>
              <StepSwap stepKey={edit ? 'edit' : 'preview'}>
                {edit ? (
                  <div className="space-y-4">
                    {note ? (
                      <Field label="Note title">
                        <Input
                          autoFocus
                          value={(result ?? incoming.content).title}
                          onChange={(event) => withResult({ title: event.target.value })}
                        />
                      </Field>
                    ) : (
                      <MarkdownEditor
                        label="Front"
                        autoFocus
                        value={(result ?? incoming.content).title}
                        onChange={(title) => withResult({ title })}
                        allowImages={false}
                        allowCloze={cloze}
                        compactToolbar
                        hidePreview
                        minRows={3}
                      />
                    )}
                    {payload?.kind === 'numeric' && (
                      <NumericAnswerEditor
                        value={payload.answer}
                        onChange={(numericAnswer) => withResult({ numericAnswer })}
                      />
                    )}
                    {!cloze && (
                      <MarkdownEditor
                        label={
                          note
                            ? 'Note content'
                            : payload?.kind === 'numeric' || payload?.kind === 'working'
                              ? 'Explanation'
                              : 'Back'
                        }
                        value={(result ?? incoming.content).body}
                        onChange={(body) => withResult({ body })}
                        allowImages={false}
                        compactToolbar
                        hidePreview
                        minRows={4}
                      />
                    )}
                  </div>
                ) : result ? (
                  <ContentPreview
                    item={{ ...result, cloze }}
                    note={note}
                    resolveMedia={resolveMedia}
                  />
                ) : null}
              </StepSwap>
              {error && (
                <p
                  role="alert"
                  className={showResultError ? 'mt-4 text-sm text-negative' : 'sr-only'}
                >
                  {error}
                </p>
              )}
            </div>
          )}
          {copies.map((copy) => (
            <div key={copy} className="space-y-2 pt-6">
              <p className="text-xs font-semibold text-ink-soft">
                Separate copy from {item.incoming[copy].source}
              </p>
              <ContentPreview
                item={item.incoming[copy].content}
                note={note}
                resolveMedia={resolveMedia}
              />
            </div>
          ))}
        </MeasuredHeight>
      </div>
    </SectionCard>
  );
}

function ContentPreview({
  item,
  note,
  resolveMedia,
  showTitle = true,
}: {
  item: FieldContent;
  note: boolean;
  resolveMedia: (markdown: string) => string;
  showTitle?: boolean;
}) {
  if (item.image) return <MergeImagePreview image={item.image} resolveMedia={resolveMedia} />;
  const longContent = item.title.length + item.body.length > 400;
  return (
    <div
      className="max-h-80 min-w-0 space-y-3 overflow-y-auto break-words text-sm text-ink [&_img]:max-h-72 [&_img]:object-contain"
      role={longContent ? 'region' : undefined}
      aria-label={longContent ? 'Version content' : undefined}
      tabIndex={longContent ? 0 : undefined}
    >
      {showTitle &&
        (note ? (
          <p className="text-lg font-semibold leading-snug">{item.title}</p>
        ) : (
          <div className="text-lg font-semibold leading-snug">
            <MarkdownView
              source={resolveMedia(item.title)}
              clozeMode={item.cloze ? 'back' : 'none'}
              enlargeImages
            />
          </div>
        ))}
      {(item.payload?.kind === 'numeric' || item.payload?.kind === 'working') && (
        <div className="space-y-1">
          <p className="text-xs font-semibold text-ink-soft">
            {item.payload.kind === 'numeric' ? 'Graded answer' : 'Mark scheme'}
          </p>
          <StructuredCardAnswer payload={item.payload} />
        </div>
      )}
      {item.body && <MarkdownView source={resolveMedia(item.body)} enlargeImages />}
    </div>
  );
}

function MergeImagePreview({
  image,
  resolveMedia,
}: {
  image: MergeImage;
  resolveMedia: (markdown: string) => string;
}) {
  const reference = assetUrl(image.assetHash);
  const local = resolveMedia(reference);
  const [stored, setStored] = useState<{ hash: string; url: string | null }>();
  useEffect(() => {
    if (local !== reference) return;
    let active = true;
    void resolveAssetUrl(image.assetHash)
      .catch(() => null)
      .then((url) => {
        if (active) setStored({ hash: image.assetHash, url });
      });
    return () => {
      active = false;
    };
  }, [local, reference, image.assetHash]);
  const url =
    local !== reference ? local : stored?.hash === image.assetHash ? stored.url : undefined;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-ink">{image.name}</p>
      {url ? (
        <div className="relative inline-block max-w-full">
          <img
            src={url}
            alt={image.name}
            className="block h-auto max-h-72 w-auto max-w-full rounded-lg"
          />
          {image.regions.map((region) => (
            <span
              key={region.id}
              aria-hidden="true"
              className="pointer-events-none absolute rounded-sm border-2 border-accent bg-accent/15"
              style={{
                left: `${region.x * 100}%`,
                top: `${region.y * 100}%`,
                width: `${region.w * 100}%`,
                height: `${region.h * 100}%`,
              }}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-soft">
          {url === null ? 'Image unavailable' : 'Loading image…'}
        </p>
      )}
      <p className="text-xs text-ink-soft">
        {image.regions.length} {image.regions.length === 1 ? 'mask' : 'masks'}
      </p>
    </div>
  );
}
