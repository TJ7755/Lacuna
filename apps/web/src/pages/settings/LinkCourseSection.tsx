import { useEffect, useRef, useState } from 'react';
import type { Course } from '@lacuna/core/db/types';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { StepSwap } from '../../components/ui/StepSwap';
import { useToast } from '../../components/ui/Toast';
import {
  CourseLibraryPicker,
  type LibraryBrowseState,
} from '../../components/import/CourseLibraryPicker';
import '../../components/import/ImportPanel.css';
import { getShareIdForCourse, recordShareImport } from '../../shareLinks/linkStore';
import { fetchCourseLinkSource } from '../../shareLinks/linkCourseSource';
import { linkCourse, previewCourseLink } from '../../db/linkCourse';
import { SettingsCard } from './SettingsUi';

export function LinkCourseSection({
  course,
  onReview,
  embedded = false,
}: {
  course: Course;
  onReview: () => void;
  /** Omit the outer card wrapper when rendered inside a disclosure section. */
  embedded?: boolean;
}) {
  const { notify } = useToast();
  const [step, setStep] = useState<'closed' | 'source' | 'library'>('closed');
  const [code, setCode] = useState(
    getShareIdForCourse(course.id) ?? course.detachedSource?.shareId ?? '',
  );
  const [browse, setBrowse] = useState<LibraryBrowseState>({ query: '', subject: null });
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<
    | (Awaited<ReturnType<typeof fetchCourseLinkSource>> & {
        preview: Awaited<ReturnType<typeof previewCourseLink>>;
      })
    | null
  >(null);
  const request = useRef<AbortController | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const review = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (draft) review.current?.focus({ preventScroll: true });
  }, [draft]);
  const summary =
    draft &&
    [
      [draft.preview.additions, 'new item'],
      [draft.preview.changes, 'change'],
      [draft.preview.conflicts, 'conflict'],
    ]
      .flatMap(([count, noun]) => (count ? [`${count} ${noun}${count === 1 ? '' : 's'}`] : []))
      .join(' · ');

  function leaveStep(next: 'closed' | 'source') {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setDraft(null);
    setStep(next);
    if (next === 'closed') requestAnimationFrame(() => trigger.current?.focus());
  }
  const cancel = () => leaveStep('closed');

  function notifyFailure(cause: unknown, fallback: string) {
    notify(cause instanceof Error ? cause.message : fallback, 'negative', {
      replaceKey: `course-source-${course.id}`,
    });
  }

  async function load(value: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const source = await fetchCourseLinkSource(value, controller.signal);
      const preview = await previewCourseLink(course.id, source.file, source.shareId);
      if (!controller.signal.aborted) setDraft({ ...source, preview });
    } catch (cause) {
      if (!controller.signal.aborted) {
        notifyFailure(cause, 'Could not load the course source.');
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  async function apply() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      const result = await linkCourse(
        course.id,
        draft.file,
        draft.shareId,
        draft.preview.fingerprint,
      );
      recordShareImport(draft.shareId, course.id);
      notify('Course linked.', 'neutral', { replaceKey: `course-source-${course.id}` });
      if (result.queuedForReview) onReview();
    } catch (cause) {
      setDraft(null);
      setStep('source');
      notifyFailure(cause, 'Could not link the course.');
    } finally {
      setBusy(false);
    }
  }

  const content = (
    <div
      onKeyDown={(event) => {
        if (event.key === 'Escape' && step !== 'closed' && !(busy && draft)) {
          event.preventDefault();
          event.stopPropagation();
          leaveStep(step === 'library' && !draft ? 'source' : 'closed');
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            {embedded ? (
              <h3 className="scroll-mt-20 text-sm font-medium text-ink">Link to a shared course</h3>
            ) : (
              <h2 className="scroll-mt-20 font-semibold text-ink">Course source</h2>
            )}
            <span role="status" className="sr-only">
              {busy && (draft ? 'Linking course' : 'Checking course source')}
            </span>
            {busy && (
              <span
                aria-hidden="true"
                className="size-4 rounded-full border-2 border-current border-r-transparent text-ink-soft motion-safe:animate-spin"
              />
            )}
          </div>
          {course.detachedSource && step === 'closed' && (
            <p className="mt-1 text-sm text-ink-soft">
              {course.detachedSource.source?.name ?? course.name} · Detached
            </p>
          )}
        </div>
        {step === 'closed' && (
          <Button ref={trigger} variant="secondary" onClick={() => setStep('source')}>
            Link course
          </Button>
        )}
      </div>
      {step !== 'closed' && (
        <div className="mt-5 space-y-4">
          <StepSwap
            stepKey={draft ? 'review' : step}
            direction={draft || step === 'library' ? 1 : -1}
          >
            {draft ? (
              <div className="space-y-4">
                <h3 ref={review} tabIndex={-1} className="font-semibold text-ink">
                  {draft.preview.name}
                </h3>
                <p className="text-sm text-ink-soft">{summary || 'No changes to review'}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" disabled={busy} onClick={() => void apply()}>
                    {draft.preview.changes || draft.preview.conflicts
                      ? 'Link and review'
                      : 'Link course'}
                  </Button>
                  <Button disabled={busy} variant="ghost" onClick={cancel}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : step === 'library' ? (
              <CourseLibraryPicker
                autoFocus
                showQualificationGuidance={false}
                browse={browse}
                onBrowseChange={setBrowse}
                onChoose={(_, url) => void load(url)}
              />
            ) : (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void load(code);
                }}
              >
                <Field label="Share link or class code">
                  <Input autoFocus value={code} onChange={(event) => setCode(event.target.value)} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" type="submit" disabled={busy || !code.trim()}>
                    Review link
                  </Button>
                  <Button
                    type="button"
                    disabled={busy}
                    variant="secondary"
                    onClick={() => setStep('library')}
                  >
                    Course library
                  </Button>
                  <Button type="button" variant="ghost" onClick={cancel}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </StepSwap>
          {step === 'library' && !draft && (
            <Button variant="ghost" onClick={() => leaveStep('source')}>
              Back
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return embedded ? content : <SettingsCard>{content}</SettingsCard>;
}
