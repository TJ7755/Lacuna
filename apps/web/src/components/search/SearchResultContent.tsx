import {
  HelpIcon,
  FileTextIcon,
  FolderIcon,
  GridIcon,
  FlagIcon,
  TagIcon,
  ImageIcon,
  PlayIcon,
} from '../ui/icons';
import { GeneratedCardBadge } from '../cards/GeneratedCardBadge';
import { memo } from 'react';
import {
  cardMedia,
  HighlightedText,
  hasTextMatch,
  matchPreview,
  type SearchHit,
} from './searchPresentation';

/** The same matched content and ownership labels in both search surfaces. */
export const SearchResultContent = memo(function SearchResultContent({
  hit,
  query,
  compact = false,
}: {
  hit: SearchHit;
  query: string;
  compact?: boolean;
}) {
  const max = compact ? 90 : 140;
  const titleClass = compact ? 'truncate text-ink' : 'break-words text-sm text-ink';
  const secondaryClass = compact
    ? 'truncate text-sm text-ink-faint'
    : 'break-words text-sm text-ink-faint';
  if (hit.kind === 'page') {
    return (
      <>
        <span className="min-w-0 flex-1 truncate">
          <HighlightedText text={hit.page.name} query={query} />
        </span>
        {hit.page.key && (
          <kbd aria-hidden="true" className="font-[inherit] text-ink-faint">
            {hit.page.key}
          </kbd>
        )}
      </>
    );
  }
  if (hit.kind === 'help') {
    return (
      <>
        {!compact && (
          <span className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent-ink">
            <HelpIcon width={14} height={14} />
          </span>
        )}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={titleClass}>
            <HighlightedText text={hit.topic.question} query={query} />
          </span>
          <span className="text-xs text-ink-faint">Help ({hit.topic.group})</span>
        </span>
      </>
    );
  }
  if (hit.kind === 'course' || hit.kind === 'lesson' || hit.kind === 'note') {
    const Icon =
      hit.kind === 'course' ? GridIcon : hit.kind === 'lesson' ? FolderIcon : FileTextIcon;
    const title =
      hit.kind === 'course'
        ? hit.course.name
        : hit.kind === 'lesson'
          ? hit.lesson.name
          : hit.note.name;
    const subtitle =
      hit.kind === 'course'
        ? 'Course'
        : hit.kind === 'lesson'
          ? hit.course.name
          : `${hit.lesson.name} in ${hit.course.name}`;
    const content =
      hit.kind === 'course'
        ? hit.course.description
        : hit.kind === 'lesson'
          ? (hit.lesson.description ?? '')
          : hit.note.content;
    return (
      <>
        {!compact && (
          <span className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-accent-soft text-accent-ink">
            <Icon width={16} height={16} />
          </span>
        )}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={titleClass}>
            <HighlightedText text={matchPreview(title, query, max)} query={query} />
          </span>
          <span className="truncate text-xs text-ink-faint">
            <HighlightedText text={subtitle} query={query} />
          </span>
          {hasTextMatch(content, query) && (
            <span className={secondaryClass}>
              <HighlightedText text={matchPreview(content, query, max)} query={query} />
            </span>
          )}
        </span>
      </>
    );
  }
  if (hit.kind === 'question-set') {
    const title = hit.questionSet.title;
    return (
      <>
        {!compact && (
          <span className="grid h-7 w-7 flex-none place-items-center rounded-md bg-accent-soft text-accent-ink">
            <FileTextIcon width={14} height={14} />
          </span>
        )}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={titleClass}>
            <HighlightedText text={matchPreview(title, query, max)} query={query} />
          </span>
          <span className="truncate text-xs text-ink-faint">Question set · {hit.course.name}</span>
          {hit.excerpt && hit.excerpt !== title && (
            <span className={secondaryClass}>
              <HighlightedText text={matchPreview(hit.excerpt, query, max)} query={query} />
            </span>
          )}
        </span>
      </>
    );
  }
  const question = hit.kind === 'question' ? hit.question : null;
  const card = hit.kind === 'card' ? hit.card : null;
  const title = card
    ? card.front
    : question?.kind === 'fixed'
      ? question.prompt || question.name
      : question!.name;
  const explanation = card
    ? card.back
    : question?.kind === 'fixed'
      ? question.explanation
      : question!.generatorKey;
  const tags = card?.tags ?? question?.tags ?? [];
  const media = card ? cardMedia(card.front) : null;
  const MediaIcon = media?.kind === 'audio' ? PlayIcon : ImageIcon;
  return (
    <>
      {media && (
        <span className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent-ink">
          <MediaIcon width={14} height={14} />
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={titleClass}>
          <HighlightedText
            text={matchPreview(title, query, max) || media?.label || '(empty front)'}
            query={query}
          />
        </span>
        {question?.kind === 'fixed' &&
          question.name !== title &&
          hasTextMatch(question.name, query) && (
            <span className={secondaryClass}>
              <HighlightedText text={matchPreview(question.name, query, max)} query={query} />
            </span>
          )}
        {explanation.trim() && (!compact || hasTextMatch(explanation, query)) && (
          <span className={secondaryClass}>
            <HighlightedText text={matchPreview(explanation, query, max)} query={query} />
          </span>
        )}
        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-faint">
          <span>
            <HighlightedText text={hit.contextName} query={query} />
          </span>
          {question && (
            <span className={compact ? '' : 'rounded-full border border-line px-2 py-0.5'}>
              Question
            </span>
          )}
          {question?.kind === 'generated' && <span>Generated family</span>}
          {card?.flagged && !compact && (
            <FlagIcon width={12} height={12} className="text-accent-ink" />
          )}
          {tags.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <TagIcon width={12} height={12} />
              <HighlightedText text={tags.join(', ')} query={query} />
            </span>
          )}
          {card?.sequenceItemId !== undefined && card?.sequenceItemId !== null && (
            <GeneratedCardBadge kind="sequence" />
          )}
          {card?.occlusionRegionId !== undefined && card?.occlusionRegionId !== null && (
            <GeneratedCardBadge kind="occlusion" />
          )}
        </span>
      </span>
    </>
  );
});
