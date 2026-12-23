import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import QRCode from 'react-qr-code';
import type { Card, Course } from '@lacuna/core/db/types';
import { HOSTED_SERVICE_ORIGIN } from '../../config/origins';
import { formatShareLink } from '../../shareLinks/client';
import { readShareCredentials } from '../../shareLinks/credentials';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { useCourseCardProjections } from '../../state/useCourseData';
import { recordUsageAction } from '../../usage/actions';
import { countOf } from '../../utils/plural';
import { CourseFoot } from '../course/CourseFoot';
import { AnimatedDisclosure } from '../ui/AnimatedDisclosure';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { barSpots, QR_INK, squareSpots, streamBars } from './cardStream';
import { shareIdForCourse } from './gapsClassUrl';
import { OtherShareWays } from './OtherShareWays';
import { ShareBoard } from './ShareBoard';
import '../course/CardStrip.css';
import './share.css';

type LinkState = { shareId: string; revision: number };
const MOST_BARS = 250;
const PRIVATE_NOTE =
  'Anyone with the link gets your notes, cards and exam questions. Progress stays private.';

function linkFromCourse(course: Course): LinkState | null {
  const distribution = course.distribution;
  const shareId = shareIdForCourse(course);
  if (!shareId) return null;
  if (!distribution?.shareId) {
    return { shareId, revision: course.distributedCopy!.revision };
  }
  return { shareId, revision: distribution.shareRevision ?? distribution.revision };
}

/** One bar for each card that will go, with a gap before each lesson. */
function ShareBars({ cards }: { cards: Card[] }) {
  const firsts = useMemo(() => {
    const lessons = cards.map((card) => card.primaryLessonId ?? '').sort();
    const count = Math.min(MOST_BARS, lessons.length);
    const drawn = Array.from(
      { length: count },
      (_, index) => lessons[Math.floor((index * lessons.length) / count)],
    );
    return drawn.map((lesson, index) => index > 0 && lesson !== drawn[index - 1]);
  }, [cards]);
  return (
    <span
      className="card-strip share-bars"
      data-live=""
      data-dense={firsts.length > 120 || undefined}
      aria-hidden="true"
    >
      {firsts.map((first, index) => (
        <i key={index} data-first={first || undefined} />
      ))}
    </span>
  );
}

/**
 * Sharing one course: what will be sent, then its link. The cards become the code, and go back
 * if sharing stops. Mount afresh for each course so a late reply never reaches another one.
 */
export function ShareCourse({
  course,
  lessonCount = 0,
  highlight,
}: {
  course: Course;
  lessonCount?: number;
  highlight: boolean;
}) {
  const { notify } = useToast();
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);
  const cards = useCourseCardProjections(course.id);
  const [link, setLink] = useState<LinkState | null>(() => linkFromCourse(course));
  const [busy, setBusy] = useState(false);
  // Whether this device holds the link's write token; null while it is read.
  const [managed, setManaged] = useState<boolean | null>(null);
  const [asking, setAsking] = useState<'stop' | 'replace' | null>(null);
  const [said, setSaid] = useState<'copied' | 'sent' | null>(null);
  const [ways, setWays] = useState(false);
  const [board, setBoard] = useState(false);
  const mounted = useRef(true);
  const timer = useRef(0);
  const chart = useRef<HTMLDivElement>(null);
  const code = useRef<HTMLButtonElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  const storedShareId = course.distribution?.shareId;
  useEffect(() => {
    if (!storedShareId) {
      setManaged(null);
      return;
    }
    let cancelled = false;
    readShareCredentials(storedShareId).then(
      (credentials) => {
        if (!cancelled) setManaged(Boolean(credentials));
      },
      () => {
        if (!cancelled) setManaged(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [storedShareId]);

  // Inside Electron the link must open the hosted web app; on the web a
  // same-origin link keeps preview deployments working.
  const origin =
    window.electronAPI?.isElectron === true ? HOSTED_SERVICE_ORIGIN : window.location.origin;
  const url = link ? formatShareLink(link.shareId, origin) : '';
  const address = url.replace(/^https?:\/\//, '');
  const forwarded = link !== null && !course.distribution?.shareId && !!course.distributedCopy;
  const pending = link !== null && !forwarded && managed === null;
  const owned = link !== null && !forwarded && managed === true;
  const behind =
    owned &&
    course.distribution?.shareId === link.shareId &&
    (course.distribution?.revision ?? 0) > link.revision;

  // A button answers for itself, then goes back to what it was.
  function say(what: 'copied' | 'sent') {
    window.clearTimeout(timer.current);
    setSaid(what);
    timer.current = window.setTimeout(() => setSaid(null), 2200);
  }

  async function publish(replaceLink = false) {
    const focused = document.activeElement;
    setBusy(true);
    try {
      const { publishShareLink, ShareLinkNeedsReplacementError } =
        await import('../../shareLinks/publish');
      const request = replaceLink
        ? publishShareLink(course.id, { replaceLink: true })
        : publishShareLink(course.id);
      const result = await request.catch((error: unknown) => {
        if (mounted.current && error instanceof ShareLinkNeedsReplacementError) setManaged(false);
        throw error;
      });
      recordUsageAction('share-completed');
      if (!mounted.current) return;
      const from = barSpots(chart.current);
      const created = link === null;
      const moved = document.activeElement === focused || document.activeElement === document.body;
      flushSync(() => {
        setLink({ shareId: result.shareId, revision: result.revision });
        setManaged(true);
        setAsking(null);
      });
      if (moved && (created || replaceLink)) copyButton.current?.focus({ preventScroll: true });
      if (!created) {
        if (!replaceLink) say('sent');
        return;
      }
      streamBars(from, squareSpots(code.current), m);
      if (m)
        code.current
          ?.querySelector('svg')
          ?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], {
            duration: 550 * m,
          });
    } catch (error) {
      if (!mounted.current) return;
      notify(error instanceof Error ? error.message : 'Could not create a share link.', 'negative');
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      const { unpublishShareLink } = await import('../../shareLinks/publish');
      await unpublishShareLink(course.id);
      if (!mounted.current) return;
      const from = squareSpots(code.current);
      flushSync(() => {
        setLink(null);
        setAsking(null);
        setSaid(null);
      });
      createButton.current?.focus({ preventScroll: true });
      streamBars(from, barSpots(chart.current), m);
      if (m && from.length)
        chart.current?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], {
          duration: 550 * m,
        });
    } catch (error) {
      if (!mounted.current) return;
      notify(
        error instanceof Error ? error.message : 'Could not remove the share link.',
        'negative',
      );
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      say('copied');
    } catch {
      notify('Copy failed. Select the link and copy it manually.', 'negative');
    }
  }

  const copyLabel = said === 'copied' ? 'Copied' : 'Copy link';
  const question =
    asking === 'stop'
      ? {
          title: `Stop sharing ${course.name}?`,
          text: 'The link stops working. Existing copies still work, without updates.',
          action: 'Stop sharing',
          run: () => void stop(),
        }
      : asking === 'replace'
        ? {
            title: 'Replace this link?',
            text: 'Existing recipients keep the old link until it expires. They will need the new one.',
            action: 'Replace link',
            run: () => void publish(true),
          }
        : null;
  const note = forwarded
    ? 'Updates come from the publisher.'
    : !owned
      ? 'Managed on the publishing device.'
      : behind
        ? 'You have changes that have not been sent.'
        : said === 'sent'
          ? 'Sent. Everyone with the course can review the changes.'
          : PRIVATE_NOTE;

  return (
    <div
      className="share-page"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !asking || busy) return;
        event.preventDefault();
        setAsking(null);
      }}
    >
      <section aria-label="Share link" aria-busy={pending || undefined}>
        {!link && (
          <div ref={chart} className="min-h-[50px]">
            {cards && <ShareBars cards={cards} />}
          </div>
        )}
        <div className="share-now" data-linked={link ? '' : undefined}>
          {pending ? null : !link ? (
            <div>
              <h2>
                {countOf(lessonCount, 'lesson')}, {countOf(cards?.length ?? 0, 'card')}
              </h2>
              <p>{PRIVATE_NOTE}</p>
            </div>
          ) : (
            <>
              <div>
                {question ? (
                  <>
                    <h2>{question.title}</h2>
                    <p>{question.text}</p>
                  </>
                ) : (
                  <>
                    <h2 className="share-address">{address}</h2>
                    <p>{note}</p>
                  </>
                )}
              </div>
              <button
                ref={code}
                type="button"
                className="share-qr"
                disabled={question !== null}
                aria-label="Enlarge QR code"
                title="Enlarge QR code"
                onClick={() => setBoard(true)}
              >
                <QRCode value={url} size={184} level="M" bgColor="#ffffff" fgColor={QR_INK} />
              </button>
            </>
          )}
        </div>
      </section>

      <AnimatedDisclosure open={ways && !question} className="share-fold">
        <OtherShareWays
          course={course}
          cards={cards}
          connectShareId={owned ? link.shareId : undefined}
        />
      </AnimatedDisclosure>

      <CourseFoot
        more={
          !question &&
          !pending && (
            <>
              {owned && (
                <>
                  {behind ? (
                    <Button variant="ghost" onClick={() => void copy()}>
                      {copyLabel}
                    </Button>
                  ) : (
                    <Button variant="ghost" onClick={() => void publish()} disabled={busy}>
                      {said === 'sent' ? 'Sent' : 'Update link'}
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => setAsking('stop')} disabled={busy}>
                    Stop sharing
                  </Button>
                </>
              )}
              {link && !owned && !forwarded && (
                <Button variant="ghost" onClick={() => setAsking('replace')} disabled={busy}>
                  Replace link
                </Button>
              )}
              <Button variant="ghost" aria-expanded={ways} onClick={() => setWays((open) => !open)}>
                Other ways
              </Button>
            </>
          )
        }
        form={
          pending ? null : question ? (
            <div className="course-foot-row">
              <Button size="lg" onClick={() => setAsking(null)} disabled={busy} autoFocus>
                Keep link
              </Button>
              <Button variant="danger" size="lg" onClick={question.run} disabled={busy}>
                {question.action}
              </Button>
            </div>
          ) : !link ? (
            <Button
              ref={createButton}
              variant="primary"
              size="lg"
              className={
                highlight
                  ? 'w-full max-w-md ring-2 ring-accent ring-offset-4 ring-offset-paper'
                  : 'w-full max-w-md'
              }
              onClick={() => void publish()}
              disabled={busy}
            >
              {busy ? 'Creating link…' : 'Create link'}
            </Button>
          ) : behind ? (
            <Button
              variant="primary"
              size="lg"
              className="w-full max-w-md"
              onClick={() => void publish()}
              disabled={busy}
            >
              Send changes
            </Button>
          ) : (
            <Button
              ref={copyButton}
              variant="primary"
              size="lg"
              className="w-full max-w-md"
              onClick={() => void copy()}
            >
              {copyLabel}
            </Button>
          )
        }
      />
      <span role="status" className="sr-only">
        {said === 'copied' ? 'Link copied' : said === 'sent' ? 'Changes sent' : ''}
      </span>
      {board && (
        <ShareBoard
          url={url}
          text={course.name}
          name={course.name}
          from={code.current?.getBoundingClientRect()}
          m={m}
          onClose={() => {
            setBoard(false);
            code.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}
