import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { CourseFoot } from '../course/CourseFoot';
import { SharedCourseImport } from './SharedCourseImport';
import {
  DEFAULT_RELAY_URL,
  getShareBytes,
  parseShareCode,
  resolveShortClassCode,
  parseShareManifest,
} from '../../shareLinks/client';
import { confirmShareImport } from '../../shareLinks/linkStore';
import { findCourseForLineage } from '../../db/mergeImport';
import { parseClassCode, normaliseShortClassCode } from '../../insights/classCode';
import { getClassRecipient, getPublishedClassRecipient } from '../../insights/classKey';
import type { InsightsRecipient } from '../../insights/recipient';
import { enrolInClass } from '../../insights/enrolment';
import { CourseInsightsSection } from '../../pages/settings/CourseInsightsSection';

type ShareLinkState =
  | { status: 'loading' }
  | { status: 'unavailable'; message: string }
  | { status: 'incomplete'; message: string }
  | {
      status: 'ready';
      file: File;
      shareId: string;
      expectedLineageId: string;
      recipient?: InsightsRecipient;
    };

const UNAVAILABLE_MESSAGE =
  'This link is invalid or has been removed. Ask the teacher for a fresh link.';

const INCOMPLETE_MESSAGE =
  'The link loaded, but its update details are missing. Check your connection, then try again — importing now would miss future teacher updates.';

/**
 * Fetches a published course for a share link, class code or library course from the relay,
 * then hands it to the shared-course importer. The share link page and the import panel's
 * course library both use it.
 */
export function ShareLinkImport({
  code,
  isCurrent,
  onOpenCourse,
  alternative,
  chosen,
  renderHeading,
  onBusyChange,
}: {
  code: string;
  /** The route owns its main heading; embedded importers keep their own heading. */
  renderHeading?: (courseName?: string, joined?: boolean) => ReactNode;
  /** False once the learner has moved on, so a late import does not navigate. */
  isCurrent: () => boolean;
  /** Called after a share link import; a class import stays here to show insights. */
  onOpenCourse: (courseId: string) => void;
  /** Offered beside Try again when the link cannot be used. */
  alternative?: (shortCode: boolean) => ReactNode;
  /** Passed to the importer when the learner picked the course in Lacuna. */
  chosen?: boolean;
  /** True while the course is being written, so the surrounding way back can wait. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const [state, setState] = useState<ShareLinkState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [joinedCourse, setJoinedCourse] = useState<string | null>(null);
  const [joinError, setJoinError] = useState('');

  async function join(
    shareId: string,
    lineageId: string,
    courseId: string,
    recipient?: InsightsRecipient,
  ) {
    if (!(await confirmShareImport(shareId, lineageId, courseId)))
      throw new Error('This imported course does not match the class invitation.');
    if (recipient) {
      enrolInClass(courseId, { shareId, lineageId, recipient });
      setJoinedCourse(courseId);
    }
  }

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setJoinedCourse(null);
    setJoinError('');
    setState({ status: 'loading' });
    void (async () => {
      let shareId: string;
      let keyId: string | undefined;
      const shortCode = normaliseShortClassCode(code);
      try {
        if (shortCode)
          shareId = await resolveShortClassCode({
            relayUrl: DEFAULT_RELAY_URL,
            code: shortCode,
            signal: controller.signal,
          });
        else if (code.startsWith('GAPS1_')) ({ shareId, keyId } = parseClassCode(code));
        else shareId = parseShareCode(code);
      } catch (error) {
        if (!cancelled)
          setState({
            status: 'unavailable',
            message: shortCode && error instanceof Error ? error.message : UNAVAILABLE_MESSAGE,
          });
        return;
      }
      try {
        const options = { relayUrl: DEFAULT_RELAY_URL, shareId, signal: controller.signal };
        const payloadRequest = getShareBytes({ ...options, slot: 'payload' });
        // Handle metadata rejection immediately, but only wait for its result
        // after a valid payload. A known payload failure must not wait for it.
        const manifestRequest = getShareBytes({ ...options, slot: 'meta' }).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason: unknown) => ({ status: 'rejected' as const, reason }),
        );
        const result = await payloadRequest;
        if (cancelled) return;
        if (!result) {
          controller.abort();
          setState({ status: 'unavailable', message: UNAVAILABLE_MESSAGE });
          return;
        }
        // The manifest names the lineage this link serves. Without it the
        // import cannot be tracked: the payload alone does not prove it is
        // the linked course, and an untracked import would permanently miss
        // teacher updates. Show an incomplete state with a retry instead —
        // importing stays available once the manifest verifies.
        const manifestResult = await manifestRequest;
        if (cancelled) return;
        if (manifestResult.status === 'rejected') throw manifestResult.reason;
        const manifestSlot = manifestResult.value;
        if (!manifestSlot) {
          setState({ status: 'incomplete', message: INCOMPLETE_MESSAGE });
          return;
        }
        let expectedLineageId: string;
        try {
          expectedLineageId = parseShareManifest(manifestSlot.bytes).lineageId;
        } catch {
          if (cancelled) return;
          setState({ status: 'unavailable', message: UNAVAILABLE_MESSAGE });
          return;
        }
        if (cancelled) return;
        const keyOptions = { shareId, relayUrl: DEFAULT_RELAY_URL, signal: controller.signal };
        const recipient = shortCode
          ? await getPublishedClassRecipient(keyOptions)
          : keyId
            ? await getClassRecipient({ ...keyOptions, keyId })
            : undefined;
        if (cancelled) return;
        if (recipient) {
          const existing = await findCourseForLineage(expectedLineageId);
          if (existing && !cancelled)
            await join(shareId, expectedLineageId, existing.id, recipient);
        }
        if (cancelled) return;
        setState({
          status: 'ready',
          shareId,
          expectedLineageId,
          recipient,
          file: new File([toArrayBuffer(result.bytes)], 'shared-course.lacuna', {
            type: 'application/json',
          }),
        });
      } catch (error) {
        controller.abort();
        if (!cancelled) {
          setState({
            status: 'unavailable',
            message: error instanceof Error ? error.message : UNAVAILABLE_MESSAGE,
          });
        }
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [code, attempt]);

  if (state.status === 'ready')
    return (
      <SharedCourseImport
        initialFile={state.file}
        chosen={chosen}
        resolvedLink={!chosen}
        renderHeading={
          renderHeading && ((courseName) => renderHeading(courseName, joinedCourse !== null))
        }
        onBusyChange={onBusyChange}
        onOpen={onOpenCourse}
        aside={
          (joinedCourse || joinError) && (
            <>
              {joinedCourse && <CourseInsightsSection key={joinedCourse} courseId={joinedCourse} />}
              {joinError && (
                <p role="alert" className="text-negative">
                  {joinError}
                </p>
              )}
            </>
          )
        }
        onImported={(courseId) => {
          if (!isCurrent()) return;
          void join(state.shareId, state.expectedLineageId, courseId, state.recipient)
            .then(() => {
              if (!isCurrent() || state.recipient) return;
              onOpenCourse(courseId);
            })
            .catch((error) =>
              setJoinError(error instanceof Error ? error.message : 'Could not join this class.'),
            );
        }}
      />
    );

  const loading = state.status === 'loading';
  return (
    <div className="shared-course">
      {renderHeading?.()}
      {loading ? (
        <p role="status" className="sr-only">
          {chosen ? 'Loading this course…' : 'Loading this link…'}
        </p>
      ) : (
        <>
          <h2 className="shared-course-title">
            {state.status === 'incomplete'
              ? 'This link is incomplete'
              : chosen
                ? 'This course is unavailable'
                : 'This link is unavailable'}
          </h2>
          <p className="shared-course-line">
            {chosen && state.message === UNAVAILABLE_MESSAGE
              ? 'This course could not be loaded. Check your connection, then try again.'
              : state.message}
          </p>
          <CourseFoot
            form={
              <Button
                variant="primary"
                size="lg"
                className="w-full max-w-md"
                onClick={() => setAttempt((count) => count + 1)}
              >
                Try again
              </Button>
            }
            more={alternative?.(!!normaliseShortClassCode(code))}
          />
        </>
      )}
    </div>
  );
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}
