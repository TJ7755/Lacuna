import { useMemo } from 'react';
import { resolveAssessmentCoverage } from '@lacuna/core/course/assessmentCoverage';
import type {
  Card,
  CourseAssessment,
  CourseSchedulingMode,
  Lesson,
  LessonCardLink,
} from '@lacuna/core/db/types';
import { defaultExamDate } from '../../utils/datetime';
import { DateTimePicker } from '../ui/DateTimePicker';
import { AnimatedDisclosure } from '../ui/AnimatedDisclosure';
import { Input } from '../ui/Field';
import { SegmentedPills } from '../ui/SegmentedPills';
import { Select } from '../ui/Select';
import { SettingField, SettingRow } from '../../pages/settings/SettingsUi';
import { InlineSettingsDisclosure } from '../../pages/settings/InlineSettingsDisclosure';
import { countOf } from '../../utils/plural';
import { ExamCoverage } from './ExamCoverage';
import { ExcludedCards } from './ExcludedCards';
import { TickRow } from './TickRow';
import { useAssessmentSpecification } from '../../state/useAssessmentSpecification';
import type { AssessmentSpecificationContext } from '@lacuna/core/course/assessmentCoverage';
import { papersForSelection, pointsForSelection } from '@lacuna/core/specifications/selection';
import { AssessmentLessonPicker } from './AssessmentLessonPicker';

export interface AssessmentDraft {
  name: string;
  schedulingMode: CourseSchedulingMode;
  examDate: number;
  timeZone?: string;
  afterLessonId: string | null;
  coverageMode: CourseAssessment['coverageMode'];
  lessonIds: string[];
  excludedCardIds: string[];
  needsAuthorConfirmation?: boolean;
  specificationPaperId?: string;
  specificationPointIds?: string[];
}

export function draftFromAssessment(assessment: CourseAssessment): AssessmentDraft {
  return {
    name: assessment.name,
    schedulingMode: assessment.schedulingMode ?? 'exam',
    examDate: assessment.examDate ?? defaultExamDate(),
    timeZone: assessment.timeZone,
    afterLessonId: assessment.afterLessonId,
    coverageMode: assessment.coverageMode,
    lessonIds: assessment.coverageMode === 'custom' ? [...assessment.lessonIds] : [],
    excludedCardIds: [...assessment.excludedCardIds],
    needsAuthorConfirmation: assessment.needsAuthorConfirmation,
    specificationPaperId: assessment.specificationPaperId,
    specificationPointIds: assessment.specificationPointIds,
  };
}

export function emptyAssessmentDraft(lessons: Lesson[], timeZone?: string): AssessmentDraft {
  return {
    name: '',
    schedulingMode: 'exam',
    examDate: Date.now(),
    timeZone,
    afterLessonId: lessons[lessons.length - 1]?.id ?? null,
    coverageMode: 'prefix',
    lessonIds: [],
    excludedCardIds: [],
  };
}

export function assessmentChanges(draft: AssessmentDraft): Partial<CourseAssessment> {
  const common = {
    name: draft.name.trim() || 'Untitled assessment',
    schedulingMode: draft.schedulingMode === 'steady' ? ('steady' as const) : undefined,
    examDate: draft.schedulingMode === 'exam' ? draft.examDate : undefined,
    timeZone: draft.schedulingMode === 'exam' ? draft.timeZone : undefined,
    afterLessonId: draft.afterLessonId,
    excludedCardIds: draft.excludedCardIds,
    needsAuthorConfirmation: draft.needsAuthorConfirmation,
  };
  if (draft.coverageMode === 'specification') {
    return draft.specificationPaperId
      ? {
          ...common,
          coverageMode: 'specification',
          specificationPaperId: draft.specificationPaperId,
          specificationPointIds: undefined,
          lessonIds: undefined,
        }
      : {
          ...common,
          coverageMode: 'specification',
          specificationPaperId: undefined,
          specificationPointIds: draft.specificationPointIds ?? [],
          lessonIds: undefined,
        };
  }
  const lessonCoverage = {
    ...common,
    specificationPaperId: undefined,
    specificationPointIds: undefined,
  };
  return draft.coverageMode === 'custom'
    ? { ...lessonCoverage, coverageMode: 'custom', lessonIds: draft.lessonIds }
    : { ...lessonCoverage, coverageMode: 'prefix', lessonIds: undefined };
}

interface AssessmentEditorProps {
  courseId: string;
  kind: CourseAssessment['kind'];
  draft: AssessmentDraft;
  onChange: (draft: AssessmentDraft) => void;
  lessons: Lesson[];
  cards: Card[];
  links: LessonCardLink[];
  timeZone?: string;
  initialNameFocusTarget?: boolean;
}

export function AssessmentEditor({
  courseId,
  kind,
  draft,
  onChange,
  lessons,
  cards,
  links,
  timeZone,
  initialNameFocusTarget = false,
}: AssessmentEditorProps) {
  const specificationContext = useAssessmentSpecification(courseId);
  const { course } = specificationContext;
  const spec = course?.specificationData;
  const selection = course?.specificationRef;
  const papers = spec && selection ? papersForSelection(spec, selection) : [];
  const points = spec && selection ? pointsForSelection(spec, selection) : [];
  const assessment = useMemo(
    () =>
      ({
        id: 'draft',
        courseId,
        kind,
        createdAt: 0,
        updatedAt: 0,
        ...assessmentChanges(draft),
      }) as CourseAssessment,
    [courseId, draft, kind],
  );
  const resolved = useMemo(
    () =>
      resolveAssessmentCoverage(assessment, lessons, cards, links, undefined, specificationContext),
    [assessment, cards, lessons, links, specificationContext],
  );
  const candidates = useMemo(
    () =>
      resolveAssessmentCoverage(
        { ...assessment, excludedCardIds: [] },
        lessons,
        cards,
        links,
        undefined,
        specificationContext,
      ),
    [assessment, cards, lessons, links, specificationContext],
  );
  const pointIds = draft.specificationPointIds ?? [];

  return (
    <div className="flex flex-col">
      <SettingField label="Name">
        <Input
          data-assessment-name={initialNameFocusTarget ? '' : undefined}
          value={draft.name}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          placeholder={kind === 'final' ? 'Final exam' : 'e.g. Mock exam'}
        />
      </SettingField>

      {kind === 'final' && (
        <SettingRow label="Study target">
          <SegmentedPills
            label="Study target"
            size="sm"
            value={draft.schedulingMode}
            onChange={(schedulingMode: CourseSchedulingMode) =>
              onChange({ ...draft, schedulingMode })
            }
            options={[
              { value: 'exam', label: 'Exam date' },
              { value: 'steady', label: 'Steady retention' },
            ]}
          />
        </SettingRow>
      )}

      <AnimatedDisclosure open={kind === 'checkpoint' || draft.schedulingMode === 'exam'}>
        <SettingRow label="Date">
          <DateTimePicker
            value={draft.examDate}
            onChange={(examDate) => onChange({ ...draft, examDate })}
            timeZone={draft.timeZone ?? timeZone}
            label="Date and time"
            hideLabel
          />
        </SettingRow>
      </AnimatedDisclosure>

      <SettingField label="Comes after">
        <Select
          value={draft.afterLessonId ?? ''}
          onChange={(event) => onChange({ ...draft, afterLessonId: event.target.value || null })}
          className="max-w-full"
        >
          <option value="">The start</option>
          {lessons.map((lesson) => (
            <option key={lesson.id} value={lesson.id}>
              {lesson.name}
            </option>
          ))}
        </Select>
      </SettingField>

      <SettingRow label="Covers">
        <SegmentedPills
          label="Covers"
          size="sm"
          value={draft.coverageMode}
          onChange={(coverageMode: AssessmentDraft['coverageMode']) =>
            onChange({ ...draft, coverageMode })
          }
          options={[
            { value: 'prefix' as const, label: 'Everything so far' },
            { value: 'custom' as const, label: 'Chosen lessons' },
            ...(papers.length ? [{ value: 'specification' as const, label: 'Specification' }] : []),
          ]}
        />
      </SettingRow>

      <div className="setting-under">
        <ExamCoverage
          courseId={courseId}
          lessons={lessons}
          cards={cards}
          covered={resolved}
          excluded={draft.excludedCardIds}
        />

        {resolved.validation.issues.length > 0 && (
          <div role="alert" className="mt-2 text-sm text-negative">
            {resolved.validation.issues.map((issue) => (
              <p key={`${issue.code}-${issue.referenceId ?? ''}`}>{issue.message}</p>
            ))}
          </div>
        )}
        {resolved.validation.needsAuthorConfirmation && resolved.validation.issues.length === 0 && (
          <div className="-mx-3">
            <TickRow
              checked={!draft.needsAuthorConfirmation}
              onChange={() =>
                onChange({ ...draft, needsAuthorConfirmation: !draft.needsAuthorConfirmation })
              }
            >
              I have checked this assessment’s placement and scope.
            </TickRow>
          </div>
        )}

        <AnimatedDisclosure open={draft.coverageMode === 'custom'}>
          <div className="pt-3">
            <AssessmentLessonPicker
              lessons={lessons}
              lessonIds={draft.lessonIds}
              onChange={(lessonIds) => onChange({ ...draft, lessonIds })}
            />
          </div>
        </AnimatedDisclosure>

        {spec && (
          <AnimatedDisclosure open={draft.coverageMode === 'specification'}>
            <div className="pt-3">
              <Select
                aria-label="Paper"
                className="max-w-full"
                value={draft.specificationPaperId ?? ''}
                onChange={(event) =>
                  onChange({
                    ...draft,
                    specificationPaperId: event.target.value || undefined,
                    specificationPointIds: event.target.value ? undefined : [],
                  })
                }
              >
                <option value="">Chosen points</option>
                {papers.map((paper) => (
                  <option key={paper.id} value={paper.id}>
                    {paper.ref}: {paper.title}
                  </option>
                ))}
              </Select>
              <AnimatedDisclosure open={!draft.specificationPaperId}>
                <section className="tick-list pt-2" aria-label="Covered specification points">
                  <div className="tick-list-scroll">
                    {points.map((point) => {
                      const id = `${spec.id}:${point.id}`;
                      const chosen = pointIds.includes(id);
                      return (
                        <TickRow
                          key={id}
                          checked={chosen}
                          onChange={() =>
                            onChange({
                              ...draft,
                              specificationPointIds: chosen
                                ? pointIds.filter((value) => value !== id)
                                : [...pointIds, id],
                            })
                          }
                        >
                          {point.ref}: {point.title}
                        </TickRow>
                      );
                    })}
                  </div>
                </section>
              </AnimatedDisclosure>
            </div>
          </AnimatedDisclosure>
        )}

        {candidates.cards.length > 0 && (
          <InlineSettingsDisclosure
            header={
              draft.excludedCardIds.length
                ? `${countOf(draft.excludedCardIds.length, 'card')} left out`
                : 'Leave cards out'
            }
            headerClassName="setting-more"
          >
            <ExcludedCards
              lessons={candidates.coveredLessons}
              cards={candidates.cards}
              links={links}
              excluded={draft.excludedCardIds}
              onChange={(excludedCardIds) => onChange({ ...draft, excludedCardIds })}
            />
          </InlineSettingsDisclosure>
        )}
      </div>
    </div>
  );
}

export function assessmentDraftIsSaveable(
  courseId: string,
  kind: CourseAssessment['kind'],
  draft: AssessmentDraft,
  lessons: Lesson[],
  cards: Card[],
  links: LessonCardLink[],
  specificationContext?: AssessmentSpecificationContext,
): boolean {
  const resolved = resolveAssessmentCoverage(
    {
      id: 'draft',
      courseId,
      kind,
      createdAt: 0,
      updatedAt: 0,
      ...assessmentChanges(draft),
    } as CourseAssessment,
    lessons,
    cards,
    links,
    undefined,
    specificationContext,
  );
  return resolved.validation.valid && !resolved.validation.needsAuthorConfirmation;
}
