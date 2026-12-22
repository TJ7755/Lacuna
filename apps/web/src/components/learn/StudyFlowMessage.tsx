import { StudyEntrance } from './StudyEntrance';
import { Button } from '../ui/Button';
import { StudyLeaveActions } from './StudyLeave';
import { StudyNote } from './StudyNote';
import { useStudyFrame } from './studyFrameContext';

export function StudyFlowMessage({
  title,
  detail,
  onExit,
}: {
  title: string;
  detail?: string;
  onExit: () => void;
}) {
  if (useStudyFrame())
    return (
      <>
        <StudyLeaveActions onLeave={onExit} />
        <StudyNote title={title} detail={detail}>
          <Button variant="primary" size="lg" className="w-full max-w-md" onClick={onExit}>
            Done
          </Button>
        </StudyNote>
      </>
    );
  return (
    <StudyEntrance>
      <div className="min-h-screen bg-paper pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))] pt-[max(2.5rem,calc(env(safe-area-inset-top)+1.5rem))] pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+1.5rem))]">
        <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col justify-center">
          <h1 className="font-display text-4xl tracking-tight md:text-5xl">{title}</h1>
          {detail && <p className="mt-4 text-ink-soft">{detail}</p>}
          <div className="mt-8">
            <Button variant="primary" size="lg" onClick={onExit}>
              Done
            </Button>
          </div>
        </main>
      </div>
    </StudyEntrance>
  );
}
