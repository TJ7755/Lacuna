import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLessonCard } from '../../db/cardRepository';
import { createCourse } from '../../db/courseRepository';
import { createLesson } from '../../db/lessonRepository';
import { db } from '../../db/schema';
import type { ProgressSource } from '../../course/progressCards';
import { ToastProvider } from '../ui/Toast';
import { useExamPlanning } from './useExamPlanning';

const NOW = Date.now();
const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>{children}</ToastProvider>
);

let courseId: string;
let lessonIds: string[];

async function read(): Promise<ProgressSource> {
  const [course, lessons, cards, assessments] = await Promise.all([
    db.courses.get(courseId),
    db.lessons.where('courseId').equals(courseId).sortBy('orderIndex'),
    db.cards.where('courseId').equals(courseId).toArray(),
    db.courseAssessments.where('courseId').equals(courseId).toArray(),
  ]);
  return { course: course!, lessons, cards, assessments, links: [], concepts: [] };
}

const open = async (examId?: string) => {
  const hook = renderHook(
    (props: { source: ProgressSource; examId?: string }) =>
      useExamPlanning(props.source, props.examId, [], NOW),
    { wrapper, initialProps: { source: await read(), examId } },
  );
  const refresh = async (id = examId) => hook.rerender({ source: await read(), examId: id });
  return { ...hook, refresh };
};

describe('planning an exam from Progress', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    courseId = (await createCourse('Biology', { schedulingMode: 'exam' })).id;
    lessonIds = [];
    for (const name of ['Cells', 'Enzymes', 'Transport']) {
      const lesson = await createLesson(courseId, name);
      lessonIds.push(lesson.id);
      await createLessonCard(courseId, lesson.id, 'front_back', name, 'Back');
    }
  });
  afterEach(() => db.close());

  const exams = () => db.courseAssessments.where('courseId').equals(courseId).toArray();
  const addExam = async () => {
    const final = (await exams()).find((row) => row.kind === 'final')!;
    await db.courseAssessments.update(final.id, { examDate: NOW + 90 * 86_400_000 });
    const { result } = await open();
    let made: Awaited<ReturnType<typeof result.current.add>>;
    await act(async () => {
      made = await result.current.add('2099-01-04');
    });
    return made!;
  };

  it('dates the course’s own exam first, then adds others', async () => {
    const final = (await exams()).find((row) => row.kind === 'final')!;
    await db.courseAssessments.update(final.id, { examDate: undefined, schedulingMode: 'steady' });
    const { result, refresh } = await open();
    await act(async () => {
      expect(await result.current.add('2099-01-01')).toEqual({ id: final.id, named: true });
    });
    const dated = await db.courseAssessments.get(final.id);
    expect(dated?.examDate).toBeGreaterThan(NOW);
    expect(dated?.schedulingMode).toBeUndefined();

    await refresh();
    await act(async () => {
      expect(await result.current.add('2098-12-01')).toMatchObject({ named: false });
    });
    expect((await exams()).map((row) => row.name)).toContain('New exam');
  });

  it('shows a lesson’s change at once and saves changes made in quick succession', async () => {
    const { id } = await addExam();
    const { result } = await open(id);
    expect(result.current.plan?.lessons.size).toBe(3);
    act(() => {
      result.current.chooseLesson(lessonIds[0], false);
      result.current.chooseLesson(lessonIds[1], false);
    });
    expect([...result.current.plan!.lessons]).toEqual([lessonIds[2]]);
    expect(result.current.plan!.cards.size).toBe(1);
    await waitFor(async () =>
      expect(await db.courseAssessments.get(id)).toMatchObject({
        coverageMode: 'custom',
        lessonIds: [lessonIds[2]],
      }),
    );
  });

  it('follows the course again once its lessons are put back', async () => {
    const { id } = await addExam();
    const { result, refresh } = await open(id);
    act(() => result.current.chooseLesson(lessonIds[1], false));
    await waitFor(async () =>
      expect((await db.courseAssessments.get(id))?.coverageMode).toBe('custom'),
    );
    await refresh();
    act(() => result.current.chooseLesson(lessonIds[1], false));
    await waitFor(async () =>
      expect((await db.courseAssessments.get(id))?.coverageMode).toBe('prefix'),
    );
  });

  it('only looks at an archived course', async () => {
    const { id } = await addExam();
    await db.courses.update(courseId, { archived: true });
    const { result } = await open(id);
    expect(result.current).toMatchObject({ editable: false, canDate: false, canAdd: false });
  });
});
