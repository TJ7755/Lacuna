import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmInline } from '../../components/ui/ConfirmInline';
import { Toggle } from '../../components/ui/Toggle';
import { useToast } from '../../components/ui/Toast';
import { detachCourse, setCourseAutoAcceptUpdates } from '../../db/courseRepository';
import { SettingsCard } from './SettingsUi';

export interface DetachCourseSectionProps {
  courseId: string;
  autoAcceptUpdates: boolean;
  reviewOnly?: boolean;
  /** Omit the outer card wrapper when rendered inside a disclosure section. */
  embedded?: boolean;
}

export function DetachCourseSection({
  courseId,
  autoAcceptUpdates,
  reviewOnly,
  embedded = false,
}: DetachCourseSectionProps) {
  const { notify } = useToast();
  const [confirming, setConfirming] = useState(false);

  async function handleDetach() {
    try {
      await detachCourse(courseId);
      notify('Course detached. You can now edit it freely.', 'neutral');
      setConfirming(false);
    } catch (error) {
      // Keep the confirmation open so the detach can be retried.
      notify(error instanceof Error ? error.message : 'Could not detach the course.', 'negative');
    }
  }

  async function handleAutoAcceptChange(checked: boolean) {
    try {
      await setCourseAutoAcceptUpdates(courseId, checked);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not update the preference.',
        'negative',
      );
    }
  }

  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        {embedded ? (
          <h3 className="min-w-0 flex-[1_1_20rem] text-sm font-medium text-ink">Shared course</h3>
        ) : (
          <h2 className="min-w-0 flex-[1_1_20rem] font-semibold text-ink">Shared course</h2>
        )}
        {confirming ? (
          <ConfirmInline
            message="Detach this course? Updates will pause until you link it again."
            confirmLabel="Detach"
            variant="destructive"
            onConfirm={() => void handleDetach()}
            onCancel={() => setConfirming(false)}
          />
        ) : (
          <Button variant="secondary" onClick={() => setConfirming(true)}>
            Detach course
          </Button>
        )}
      </div>
      {!reviewOnly && (
        <div className="mt-5 flex items-start justify-between gap-4 border-t border-line pt-5">
          <div className="min-w-0">
            <label htmlFor="auto-accept-updates" className="text-sm font-medium text-ink">
              Apply updates automatically
            </label>
            <p className="mt-1 text-sm text-ink-soft">Conflicts still require review.</p>
          </div>
          <Toggle
            id="auto-accept-updates"
            checked={autoAcceptUpdates}
            onChange={(checked) => void handleAutoAcceptChange(checked)}
          />
        </div>
      )}
    </>
  );

  return embedded ? <div>{content}</div> : <SettingsCard>{content}</SettingsCard>;
}
