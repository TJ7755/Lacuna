import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { CourseRecord, CourseSchedulingMode } from '@lacuna/core/db/types';
import type { SharePayload, ShareSummary } from '../../db/share';
import { useOptionalSidebarData } from '../../state/ShellCourseData';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { formatDateTime } from '../../utils/datetime';
import { countOf } from '../../utils/plural';
import { CourseFoot } from '../course/CourseFoot';
import { DeferredDateField } from '../course/CourseStudyTarget';
import { sprout } from '../course/sprout';
import { Button } from '../ui/Button';
import '../course/courseRows.css';
import '../course/CardStrip.css';

const MOST_BARS = 80;
/** Beyond this, each lesson takes one line. */
const MANY_LESSONS = 12;

export interface OfferScheduling {
  mode: CourseSchedulingMode;
  examDate: number;
  timeZone: string;
  valid: boolean;
  suggestion?: string;
  /** Onboarding already asked, so the date is stated rather than asked for again. */
  fromOnboarding: boolean;
}

export interface OfferMerge {
  course: CourseRecord;
  incomingRevision: number;
  /** True when `incomingRevision` is not newer than the local copy, so nothing would change. */
  stale: boolean;
}

function lessonsIn(payload: SharePayload | undefined, summary: ShareSummary) {
  // Test payloads and cut-down codes can lack lessons; their names still come with the summary.
  if (!payload?.lessons)
    return summary.deckNames.map((name) => ({ name, detail: undefined, cards: 0 }));
  return payload.lessons.map((lesson) => ({
    name: lesson.n,
    detail: lesson.d,
    cards: lesson.cards.reduce((sum, card) => sum + (card.k === 2 ? 2 : 1), 0),
  }));
}

/** A course from someone else, before it is yours. */
export function SharedCourseOffer({
  summary,
  payload,
  scheduling,
  merge,
  title,
  from,
  busy,
  error,
  aside,
  onScheduling,
  onImport,
  onOpen,
  onCancel,
}: {
  summary: ShareSummary;
  payload?: SharePayload;
  scheduling?: OfferScheduling;
  merge?: OfferMerge;
  /** The heading level for the course's name, unless the page already shows it. */
  title: 'h2' | 'h3' | null;
  /** It came as a link from a person. */
  from: boolean;
  busy: boolean;
  error: string;
  aside?: ReactNode;
  onScheduling: (changes: Partial<OfferScheduling>) => void;
  onImport: () => void;
  onOpen: (courseId: string) => void;
  onCancel?: () => void;
}) {
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const rows = useRef<HTMLOListElement>(null);
  const courseCount = useOptionalSidebarData()?.courses.length ?? 0;
  useLayoutEffect(() => sprout(rows.current, m, 40), [m]);

  const Title = title ?? 'h2';
  const lessons = merge ? [] : lessonsIn(payload, summary);
  const contents = [
    ...(summary.kind === 'course'
      ? [countOf(summary.lessonCount ?? lessons.length, 'lesson')]
      : []),
    countOf(summary.cardCount, 'card'),
  ].join(', ');
  const exam = scheduling?.mode === 'exam';
  const ready = !exam || (scheduling.valid && Number.isFinite(scheduling.examDate));
  const revision = merge?.course.distributedCopy?.revision ?? 0;

  return (
    <>
      {(title || merge) && (
        <Title className="shared-course-title">
          {merge ? 'Course update' : (summary.courseName ?? 'Shared cards')}
        </Title>
      )}
      {merge ? (
        <p className="shared-course-line">
          {merge.stale ? 'You already have the latest version of ' : 'This updates '}
          <strong className="text-ink">{merge.course.name}</strong>{' '}
          {merge.stale
            ? `(revision ${revision}).`
            : `(revision ${revision} → ${merge.incomingRevision}).`}
        </p>
      ) : (
        <p className="shared-course-line">{from ? `Shared with you. ${contents}` : contents}</p>
      )}
      {!merge && summary.omittedImages && (
        <p className="shared-course-line">
          Images and audio omitted from this code will appear as placeholders.
        </p>
      )}
      {lessons.length > 0 && (
        <ol
          ref={rows}
          className="course-rows"
          aria-label="Lessons"
          data-many={lessons.length > MANY_LESSONS || undefined}
          style={
            // The colour it will have once it joins the others.
            { '--strip-hue': `hsl(var(--series-${(courseCount % 6) + 1}))` } as CSSProperties
          }
        >
          {lessons.map((lesson, index) => (
            <li key={index}>
              <div className="course-row" data-lesson="">
                <span className="course-row-name">
                  <span>{lesson.name}</span>
                </span>
                {lesson.cards > 0 && (
                  <span className="card-strip" aria-hidden="true">
                    {Array.from({ length: Math.min(MOST_BARS, lesson.cards) }, (_, bar) => (
                      <i key={bar} data-state="due" />
                    ))}
                  </span>
                )}
                {lesson.detail && <p>{lesson.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
      {aside}
      <CourseFoot
        form={
          <>
            {scheduling?.fromOnboarding && exam && (
              <p className="shared-course-line">
                Exam on {formatDateTime(scheduling.examDate, scheduling.timeZone)}
              </p>
            )}
            {scheduling && !scheduling.fromOnboarding && exam && (
              <div className="shared-course-date">
                <DeferredDateField
                  value={scheduling.examDate}
                  onChange={(examDate) => onScheduling({ examDate })}
                  onValidityChange={(valid) => onScheduling({ valid })}
                  timeZone={scheduling.timeZone}
                  label="Exam date and time"
                />
                {scheduling.suggestion && <p>Teacher suggests {scheduling.suggestion}.</p>}
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-negative">
                {error}
              </p>
            )}
            {merge?.stale ? (
              <Button
                variant="primary"
                size="lg"
                className="w-full max-w-md"
                onClick={() => onOpen(merge.course.id)}
              >
                Open course
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                className="w-full max-w-md"
                onClick={onImport}
                disabled={busy || !ready}
              >
                {merge ? 'Update course' : 'Add to my courses'}
              </Button>
            )}
          </>
        }
        more={
          <>
            {scheduling && !scheduling.fromOnboarding && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => onScheduling({ mode: exam ? 'steady' : 'exam' })}
              >
                {exam ? 'No exam date' : 'Set exam date'}
              </Button>
            )}
            {onCancel && (
              <Button variant="ghost" disabled={busy} onClick={onCancel}>
                {merge?.stale ? 'Close' : 'Cancel'}
              </Button>
            )}
          </>
        }
      />
    </>
  );
}
