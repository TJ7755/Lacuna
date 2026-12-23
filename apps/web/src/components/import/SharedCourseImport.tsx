import { recordUsageAction } from '../../usage/actions';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import { parseShareCode } from '../../shareLinks/client';
import { formatClassCode, parseClassCode, normaliseShortClassCode } from '../../insights/classCode';
import { useCourseQrScanner } from './useCourseQrScanner';
import { CourseFileImportButton } from './CourseFileControls';
import {
  decodeCourseFile,
  MAX_COURSE_FILE_BYTES,
  withCourseFileAssets,
  type CourseFile,
} from '../../db/courseFile';
import {
  decodeShare,
  importSharePayload,
  summariseShare,
  type SharePayload,
  type ShareSummary,
  type ImportCourseScheduling,
} from '../../db/share';
import {
  findCourseForLineage,
  importLineageFirstTime,
  isLineagePayload,
  mergeLineageUpdate,
  type MergeLineageResult,
} from '../../db/mergeImport';
import { useMotionSpeed, speedMultiplier } from '../../state/motionSpeed';
import { useToast } from '../ui/Toast';
import { Button } from '../ui/Button';
import { CameraIcon } from '../ui/icons';
import { fieldLabelClassName } from '../ui/Field';
import { chosenStudyTarget } from '../../onboarding/onboardingState';
import { defaultExamDate, formatDateTime, getLocalTimeZone } from '../../utils/datetime';
import { CourseFoot } from '../course/CourseFoot';
import { SharedCourseOffer, type OfferMerge, type OfferScheduling } from './SharedCourseOffer';
import './sharedCourse.css';

/** A decoded, not-yet-confirmed import. `merge` is present when the payload's lineage
 *  (Arc 7 §7.5) matches a course already imported locally — routing this to the merge
 *  importer instead of a plain new-course import. */
interface PendingShareImport {
  summary: ShareSummary;
  payload: SharePayload;
  file?: CourseFile;
  scheduling?: OfferScheduling;
  merge?: OfferMerge;
}

/** Decode-time lineage check: does this payload's lineage match a
 *  course already tracked locally? If so, route the confirm step to the merge importer
 *  instead of the plain `importSharePayload` path. */
async function resolvePending(
  payload: SharePayload,
  useOnboardingTarget = true,
): Promise<PendingShareImport> {
  const summary = summariseShare(payload);
  if (isLineagePayload(payload)) {
    const course = await findCourseForLineage(payload.li);
    if (course) {
      const localRevision = course.distributedCopy?.revision ?? 0;
      return {
        summary,
        payload,
        merge: { course, incomingRevision: payload.rv, stale: payload.rv <= localRevision },
      };
    }
  }
  const final = payload.exams?.find((exam) => exam.k === 'f');
  const suggestedDate = (final ? final.sm !== 1 : payload.course?.sm !== 1)
    ? (final?.e ?? payload.course?.e)
    : undefined;
  const chosen = useOnboardingTarget ? chosenStudyTarget() : null;
  // Onboarding's date was picked in the learner's own zone, so it is kept in that zone.
  const timeZone = (!chosen && final?.tz) || getLocalTimeZone();
  return {
    summary,
    payload,
    scheduling: payload.course
      ? {
          // Resolved links start with steady retention; other imports can keep onboarding’s answer.
          mode: chosen?.mode ?? 'steady',
          examDate: chosen?.examDate ?? suggestedDate ?? defaultExamDate(),
          timeZone,
          valid: true,
          suggestion:
            suggestedDate === undefined ? undefined : formatDateTime(suggestedDate, timeZone),
          fromOnboarding: !!chosen,
        }
      : undefined,
  };
}

/** A share-link code (or full link) when the text is one, else null. Text share
 *  codes fall through to the ordinary decode path. */
function tryParseShareCode(raw: string): string | null {
  const shortCode = normaliseShortClassCode(raw);
  if (shortCode) return shortCode;
  try {
    return formatClassCode(parseClassCode(raw));
  } catch {
    /* Try an ordinary share link. */
  }
  try {
    return parseShareCode(raw);
  } catch {
    return null;
  }
}

/**
 * Open a share link through the hash router directly, matching the existing
 * `window.location.hash` navigation in App and Settings. This keeps the
 * importer usable wherever it is embedded without requiring router context.
 */
function openShareLink(shareId: string): void {
  window.location.hash = `#/s/${shareId}`;
}

function openCourse(courseId: string): void {
  window.location.hash = `#/course/${encodeURIComponent(courseId)}`;
}

/** Turn a merge result into a single sentence for the post-import toast. */
function describeMergeResult(result: MergeLineageResult): string {
  const parts: string[] = [];
  if (result.createdLessons || result.createdNotes || result.createdCards) {
    parts.push(
      `added ${result.createdLessons} lesson${result.createdLessons === 1 ? '' : 's'}, ` +
        `${result.createdNotes} note${result.createdNotes === 1 ? '' : 's'} and ` +
        `${result.createdCards} card${result.createdCards === 1 ? '' : 's'}`,
    );
  }
  if (result.appliedUpdates || result.appliedRemovals) {
    parts.push(
      `applied ${result.appliedUpdates} update${result.appliedUpdates === 1 ? '' : 's'} and ` +
        `${result.appliedRemovals} removal${result.appliedRemovals === 1 ? '' : 's'}`,
    );
  }
  let message =
    parts.length > 0
      ? `Updated the course — ${parts.join('; ')}.`
      : 'The course is already up to date.';
  if (result.queuedForReview) {
    message +=
      result.conflictCount > 0
        ? ` ${result.conflictCount} change${result.conflictCount === 1 ? '' : 's'} ${result.conflictCount === 1 ? 'is' : 'are'} waiting for your review.`
        : ' Some changes are waiting for your review.';
  }
  return message;
}

export function SharedCourseImport({
  initialFile,
  onImported,
  onBusyChange,
  onOpen = openCourse,
  chosen = false,
  resolvedLink = false,
  renderHeading,
  aside,
}: {
  initialFile?: File;
  /** A resolved link already supplies the course; manual entry is unnecessary. */
  resolvedLink?: boolean;
  renderHeading?: (courseName?: string) => ReactNode;
  onImported?: (courseId: string) => void;
  onBusyChange?: (busy: boolean) => void;
  /** Opens a course the learner already has. */
  onOpen?: (courseId: string) => void;
  /** Anything to settle about the course, such as joining its class. Keeps the page open after. */
  aside?: ReactNode;
  /** The learner already picked this course, so other ways to find one are hidden. */
  chosen?: boolean;
}) {
  const { notify } = useToast();
  const inputId = useId();
  const [input, setInput] = useState('');
  const [imported, setImported] = useState<{ id?: string; name?: string }>();
  const [pending, setPending] = useState<PendingShareImport | null>(null);
  const inspectionGeneration = useRef(0);
  const [importing, setImporting] = useState(false);
  // Stays beside the task until the next attempt, rather than as a passing toast.
  const [error, setError] = useState('');
  const [motionSpeed] = useMotionSpeed();

  const {
    scanning,
    scanError,
    scannerRef,
    scannerId,
    startScanning: handleStartScan,
    stopScanning: handleStopScan,
  } = useCourseQrScanner(async (text) => {
    // A scanned share link (or its bare code) opens the link importer rather
    // than decoding as a text code — the s/:code route fetches the course.
    const shareId = tryParseShareCode(text);
    if (shareId) {
      openShareLink(shareId);
      return;
    }
    const generation = beginInspection();
    try {
      const payload = await decodeShare(text);
      const next = await resolvePending(payload);
      if (generation === inspectionGeneration.current) setPending(next);
    } catch (error) {
      if (generation === inspectionGeneration.current)
        setError(error instanceof Error ? error.message : 'Invalid QR code.');
    }
  });

  const m = speedMultiplier(motionSpeed);

  useEffect(() => {
    if (!initialFile) return;
    let cancelled = false;
    const generation = ++inspectionGeneration.current;
    setPending(null);
    setImported(undefined);
    void (async () => {
      try {
        if (initialFile.size > MAX_COURSE_FILE_BYTES)
          throw new Error('The course file exceeds the 100 MB limit.');
        const file = await decodeCourseFile(await initialFile.text());
        const next = await resolvePending(file.payload, !resolvedLink);
        if (!cancelled && generation === inspectionGeneration.current)
          setPending({ ...next, file });
      } catch (error) {
        if (!cancelled && generation === inspectionGeneration.current)
          setError(error instanceof Error ? error.message : 'Could not read the course file.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialFile, resolvedLink]);
  function beginInspection() {
    setPending(null);
    setError('');
    setImported(undefined);
    return ++inspectionGeneration.current;
  }

  async function handleInspect() {
    const raw = input.trim();
    if (!raw) return;
    // A pasted share link (or its bare code) opens the link importer rather
    // than decoding as a text code — the s/:code route fetches the course.
    const shareId = tryParseShareCode(raw);
    if (shareId) {
      openShareLink(shareId);
      return;
    }
    const generation = beginInspection();
    try {
      const payload = await decodeShare(raw);
      const next = await resolvePending(payload);
      if (generation === inspectionGeneration.current) setPending(next);
    } catch (err) {
      if (generation === inspectionGeneration.current)
        setError(err instanceof Error ? err.message : 'Invalid share code.');
    }
  }

  const schedulingReady =
    !pending?.scheduling ||
    pending.scheduling.mode === 'steady' ||
    (pending.scheduling.valid && Number.isFinite(pending.scheduling.examDate));

  function updateScheduling(changes: Partial<NonNullable<PendingShareImport['scheduling']>>) {
    setPending((current) => {
      const scheduling = current?.scheduling;
      if (!scheduling) return current;
      if (
        Object.entries(changes).every(
          ([key, value]) => scheduling[key as keyof typeof scheduling] === value,
        )
      )
        return current;
      return { ...current, scheduling: { ...scheduling, ...changes } };
    });
  }

  async function handleImport() {
    if (!pending || pending.merge?.stale || importing || !schedulingReady) return;
    setImporting(true);
    setError('');
    onBusyChange?.(true);
    let importedCourseId: string | undefined;
    recordUsageAction('import-started');
    try {
      const { payload } = pending;
      const choice = pending.scheduling;
      const scheduling: ImportCourseScheduling | undefined =
        choice?.mode === 'exam'
          ? { schedulingMode: 'exam', examDate: choice.examDate, timeZone: choice.timeZone }
          : choice?.mode === 'steady'
            ? { schedulingMode: 'steady' }
            : undefined;
      const importContent = async () => {
        if (pending.merge) {
          importedCourseId = pending.merge.course.id;
          return describeMergeResult(await mergeLineageUpdate(pending.merge.course.id, payload));
        }
        if (isLineagePayload(payload)) {
          const result = await importLineageFirstTime(payload, scheduling);
          importedCourseId = result?.course?.id;
          return `Added 1 course and ${pending.summary.cardCount} card${pending.summary.cardCount === 1 ? '' : 's'}.`;
        }
        const { courses, cards: count, courseIds } = await importSharePayload(payload, scheduling);
        importedCourseId = courseIds?.[0];
        return `Added ${courses} course${courses === 1 ? '' : 's'} and ${count} card${count === 1 ? '' : 's'}.`;
      };
      let message: string;
      if (pending.file) {
        message = await withCourseFileAssets(pending.file, importContent);
      } else {
        message = await importContent();
      }
      recordUsageAction('import-completed');
      notify(message, 'positive');
      setImported({ id: importedCourseId, name: pending.summary.courseName });
      setPending(null);
      setInput('');
      if (importedCourseId) onImported?.(importedCourseId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Import failed — the shared course may be corrupted.',
      );
    } finally {
      setImporting(false);
      onBusyChange?.(false);
    }
  }

  const suppliedCourse = chosen || resolvedLink;

  return (
    <div
      className="shared-course"
      onKeyDown={(event) => {
        // Ctrl/Cmd+Enter does the next step: import once a course is read, otherwise read the code.
        if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.defaultPrevented)
          return;
        event.preventDefault();
        if (pending) void handleImport();
        else if (input.trim() && !importing) void handleInspect();
      }}
    >
      {renderHeading?.(pending?.summary.courseName ?? imported?.name)}
      {!suppliedCourse && <h2 className="sr-only">Import a shared course</h2>}
      {pending ? (
        <SharedCourseOffer
          summary={pending.summary}
          payload={pending.payload}
          scheduling={pending.scheduling}
          merge={pending.merge}
          title={renderHeading ? null : suppliedCourse ? 'h2' : 'h3'}
          from={resolvedLink}
          busy={importing}
          error={error}
          aside={aside}
          onScheduling={updateScheduling}
          onImport={() => void handleImport()}
          onOpen={onOpen}
          onCancel={suppliedCourse ? undefined : () => setPending(null)}
        />
      ) : suppliedCourse ? (
        <>
          {error && (
            <p role="alert" className="text-negative">
              {error}
            </p>
          )}
          {aside}
          {aside && imported?.id && (
            <CourseFoot
              form={
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full max-w-md"
                  onClick={() => onOpen(imported.id!)}
                >
                  Open course
                </Button>
              }
            />
          )}
        </>
      ) : (
        <>
          <label htmlFor={inputId} className={fieldLabelClassName}>
            Link or code
          </label>
          <textarea
            id={inputId}
            aria-label="Share link or code to import"
            autoFocus
            spellCheck={false}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              beginInspection();
            }}
            rows={1}
            className="shared-course-code"
          />
          {(error || scanError) && (
            <p role="alert" className="mt-3 text-sm text-negative">
              {error || scanError}
            </p>
          )}
          <AnimatePresence>
            {scanning && (
              <motion.div
                initial={m > 0 ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                exit={m > 0 ? { opacity: 0 } : undefined}
                transition={{ duration: 0.16 * m, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5"
              >
                <div
                  id={scannerId}
                  ref={scannerRef}
                  className="relative mx-auto aspect-square max-w-sm overflow-hidden rounded-3xl bg-black"
                />
              </motion.div>
            )}
          </AnimatePresence>
          <CourseFoot
            form={
              <Button
                variant="primary"
                size="lg"
                className="w-full max-w-md"
                onClick={() => void handleInspect()}
                disabled={importing || !input.trim()}
              >
                Read code
              </Button>
            }
            more={
              <>
                <CourseFileImportButton
                  disabled={importing}
                  onReadStart={beginInspection}
                  onError={(message, generation) => {
                    if (generation === inspectionGeneration.current) setError(message);
                  }}
                  onInspect={async (file, generation) => {
                    const next = await resolvePending(file.payload);
                    if (generation === inspectionGeneration.current) setPending({ ...next, file });
                  }}
                />
                <Button
                  variant="ghost"
                  aria-label={scanning ? 'Stop scanning' : 'Scan QR code'}
                  onClick={scanning ? handleStopScan : handleStartScan}
                  disabled={importing || !navigator.mediaDevices?.getUserMedia}
                >
                  <CameraIcon width={16} height={16} />
                  {scanning ? 'Stop scanning' : 'Scan'}
                </Button>
              </>
            }
          />
        </>
      )}
    </div>
  );
}
