import { useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { ArchiveCourseDialog } from '../../components/dashboard/CourseActions';
import { Button } from '../../components/ui/Button';
import { SettingRow } from './SettingsUi';
import { useToast } from '../../components/ui/Toast';
import type { Course } from '@lacuna/core/db/types';
import { updateCourse } from '../../db/courseRepository';

export function CourseSettingsArchive({ course }: { course: Course }) {
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const { notify } = useToast();

  return (
    <>
      <SettingRow label="Archive">
        <Button ref={trigger} variant="secondary" size="sm" onClick={() => setConfirming(true)}>
          Archive course
        </Button>
        <span className="setting-aside">Hidden from Today. Nothing is deleted.</span>
      </SettingRow>
      <AnimatePresence>
        {confirming && (
          <ArchiveCourseDialog
            course={course}
            onClose={() => {
              setConfirming(false);
              trigger.current?.focus();
            }}
            onArchived={() => {
              notify(`${course.name} archived`, 'positive', {
                actionLabel: 'Undo',
                onAction: () => {
                  void updateCourse(course.id, { archived: false }).catch(() => {
                    notify(`Could not restore ${course.name}`, 'negative');
                  });
                },
              });
              void navigate('/');
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}
