import { useId, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { InfoPopover } from '../../components/analytics/InfoPopover';
import { Button } from '../../components/ui/Button';
import { AlertIcon, LockIcon } from '../../components/ui/icons';
import { fieldLabelClassName } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { TickRow } from '../../components/course/TickRow';
import { canEditLessons } from '../../course/lessonViewMode';
import { updateCourse } from '../../db/courseRepository';
import { db } from '../../db/schema';
import type { CourseRecord } from '@lacuna/core/db/types';
import type { SpecificationReference } from '@lacuna/core/specifications/links';
import { previewSpecificationSelection } from '../../specifications/selectionPreview';
import { papersForSelection } from '@lacuna/core/specifications/selection';

const qualifications = {
  gcse: 'GCSE',
  'international-gcse': 'International GCSE',
  'cambridge-igcse-9-1': 'Cambridge IGCSE (9–1)',
  fsmq: 'FSMQ',
};
const boards = {
  aqa: 'AQA',
  'pearson-edexcel': 'Pearson Edexcel',
  ocr: 'OCR',
  cambridge: 'Cambridge',
};

export function CourseSpecificationSection({ course }: { course: CourseRecord }) {
  const [draft, setDraft] = useState<SpecificationReference>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const initialSource = useRef('');
  const changeButton = useRef<HTMLButtonElement>(null);
  const tierId = useId();
  const spec = course.specificationData;
  const reference = course.specificationRef;
  const source = JSON.stringify([reference, spec]);
  const evidence = useLiveQuery(
    () =>
      db.transaction('r', [db.concepts, db.courseAssessments], async () => ({
        concepts: await db.concepts.where('courseId').equals(course.id).toArray(),
        assessments: await db.courseAssessments.where('courseId').equals(course.id).toArray(),
      })),
    [course.id],
  );

  if (!spec) {
    return (
      <p className="text-sm text-ink-soft">
        {reference
          ? `No metadata for specification ${reference.specificationId}.`
          : 'Custom course: no specification metadata supplied.'}
      </p>
    );
  }

  const selected = draft ?? reference ?? { specificationId: spec.id };
  const preview = evidence
    ? previewSpecificationSelection(course, selected, evidence.concepts, evidence.assessments)
    : undefined;
  const changedElsewhere = draft !== undefined && initialSource.current !== source;
  const editable = canEditLessons(course);
  const unsupportedRoutes =
    selected.routeIds?.filter((id) => !spec.routes.some((route) => route.id === id)) ?? [];
  const unavailableTier = selected.tier && !spec.tiers.some((tier) => tier.id === selected.tier);
  const papers = papersForSelection(spec, selected);
  const hasChoices =
    spec.tiers.length > 0 ||
    spec.routes.length > 0 ||
    !!reference?.tier ||
    !!reference?.routeIds?.length;

  function close() {
    setDraft(undefined);
    setError('');
    requestAnimationFrame(() => changeButton.current?.focus());
  }

  async function save() {
    if (!draft || !preview || changedElsewhere || !editable || saving) return;
    setSaving(true);
    setError('');
    try {
      await updateCourse(course.id, { specificationRef: draft });
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save specification selection.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-label="Supplied specification"
      className="flex flex-col"
      onKeyDown={(event) => {
        if (draft && event.key === 'Escape' && !saving) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <div className="setting-row setting-row-tall">
        <div className="setting-name">Specification</div>
        <div className="setting-control">
          <div className="min-w-0 flex-1 py-2">
            <h3 className="text-base font-medium tracking-normal text-ink">{spec.title}</h3>
            <p className="setting-aside">
              {boards[spec.board]} {qualifications[spec.qualification]} {spec.code}, first exam{' '}
              {spec.firstExamination}
            </p>
            {papers.length > 0 && (
              <ul aria-label="Available papers" className="mt-3 flex flex-col gap-1.5">
                {papers.map((paper) => (
                  <li key={paper.id} className="flex min-w-0 items-baseline gap-3">
                    <span className="setting-aside min-w-8 shrink-0 tabular">{paper.ref}</span>
                    <span className="min-w-0">{paper.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <InfoPopover label="About this specification">
            <p>Edition: {spec.source.issue}.</p>
            <p className="break-words">Source: {spec.source.document}.</p>
            <p>Course-supplied metadata; coverage is not independently verified.</p>
          </InfoPopover>
        </div>
      </div>
      <div className="setting-under flex flex-col gap-3 empty:hidden">
        {!editable && (
          <p className="flex items-start gap-2 text-sm text-ink-soft">
            <LockIcon width={16} height={16} className="mt-0.5 shrink-0" />
            Detach the course to change its specification.
          </p>
        )}
        {draft ? (
          <fieldset disabled={saving || !editable} className="flex min-w-0 flex-col gap-4">
            <legend className="sr-only">Choose tier and routes</legend>
            {(spec.tiers.length > 0 || unavailableTier) && (
              <label htmlFor={tierId} className={`${fieldLabelClassName} flex flex-col gap-2`}>
                Tier
                <Select
                  id={tierId}
                  className="w-full sm:max-w-sm"
                  autoFocus
                  value={selected.tier ?? ''}
                  onChange={(event) =>
                    setDraft({ ...selected, tier: event.target.value || undefined })
                  }
                >
                  <option value="">
                    {spec.tiers.length ? 'Choose a tier' : 'No tier required'}
                  </option>
                  {unavailableTier && (
                    <option value={selected.tier}>Unavailable tier: {selected.tier}</option>
                  )}
                  {spec.tiers.map((tier) => (
                    <option key={tier.id} value={tier.id}>
                      {tier.name}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {(spec.routes.length > 0 || unsupportedRoutes.length > 0) && (
              <fieldset className="-mx-3 flex flex-col">
                <legend className="mb-1 px-3 text-sm font-medium text-ink-soft">Routes</legend>
                {[
                  ...spec.routes,
                  ...unsupportedRoutes.map((id) => ({ id, name: `Unavailable route: ${id}` })),
                ].map((route, index) => (
                  <TickRow
                    key={route.id}
                    autoFocus={spec.tiers.length === 0 && !unavailableTier && index === 0}
                    checked={selected.routeIds?.includes(route.id) ?? false}
                    onChange={() =>
                      setDraft({
                        ...selected,
                        routeIds: selected.routeIds?.includes(route.id)
                          ? selected.routeIds.filter((id) => id !== route.id)
                          : [...(selected.routeIds ?? []), route.id],
                      })
                    }
                  >
                    {route.name}
                  </TickRow>
                ))}
              </fieldset>
            )}
          </fieldset>
        ) : (
          hasChoices && (
            <div className="setting-aside flex flex-wrap gap-x-5 gap-y-1">
              {(spec.tiers.length > 0 || reference?.tier) && (
                <span>
                  Tier (
                  {spec.tiers.find((tier) => tier.id === reference?.tier)?.name ??
                    (reference?.tier ? `Unavailable (${reference.tier})` : 'Not chosen')}
                  )
                </span>
              )}
              {(spec.routes.length > 0 || reference?.routeIds?.length) && (
                <span>
                  Routes (
                  {reference?.routeIds?.length
                    ? reference.routeIds
                        .map(
                          (id) =>
                            spec.routes.find((route) => route.id === id)?.name ??
                            `Unavailable (${id})`,
                        )
                        .join(', ')
                    : 'Not chosen'}
                  )
                </span>
              )}
            </div>
          )
        )}
        <div
          role="region"
          aria-label="Selection consequences"
          aria-live="polite"
          className="flex flex-col gap-2 text-sm"
        >
          {!preview ? (
            <p>
              <span className="invisible" aria-hidden="true">
                Loading point links and paper coverage…
              </span>
              <span className="sr-only">Loading point links and paper coverage…</span>
            </p>
          ) : (
            <>
              {preview.selectionError && <p className="text-negative">{preview.selectionError}</p>}
              {preview.unavailableLinks.length > 0 && (
                <>
                  <p className="flex items-center gap-2 text-warning">
                    <AlertIcon width={16} height={16} className="shrink-0" />
                    {preview.unavailableLinks.length} unsupported Concept point link
                    {preview.unavailableLinks.length === 1 ? '' : 's'}. All links are retained.
                  </p>
                  {draft && (
                    <ul className="max-h-48 list-disc overflow-auto pl-5 text-ink-soft">
                      {preview.unavailableLinks.map((link) => (
                        <li
                          key={`${link.conceptId}:${link.specificationPointId}`}
                          className="break-words"
                        >
                          {link.conceptName}: {link.specificationPointId} (
                          {link.reason.replaceAll('-', ' ')})
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {draft && preview.paperCoverage.length > 0 && (
                <ul className="list-disc pl-5">
                  {preview.paperCoverage.map((paper) => (
                    <li key={paper.id}>
                      {paper.name}:{' '}
                      {paper.error
                        ? `Cannot save: ${paper.error}`
                        : `${paper.added.length} points added, ${paper.removed.length} removed from coverage.`}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
        {changedElsewhere && (
          <p role="alert" className="text-sm text-negative">
            The course specification changed while editing. Cancel and reopen to review the latest
            selection.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-negative">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            ref={changeButton}
            size="sm"
            hidden={draft !== undefined || !hasChoices}
            disabled={!editable}
            onClick={() => {
              initialSource.current = source;
              setError('');
              setDraft({
                ...reference,
                specificationId: spec.id,
                tier: reference?.tier ?? (spec.tiers.length === 1 ? spec.tiers[0].id : undefined),
                routeIds: reference?.routeIds?.length
                  ? reference.routeIds
                  : spec.routes.length === 1
                    ? [spec.routes[0].id]
                    : [],
              });
            }}
          >
            Change selection
          </Button>
          {draft && (
            <>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void save()}
                disabled={
                  saving ||
                  !editable ||
                  !preview ||
                  changedElsewhere ||
                  !!preview.selectionError ||
                  preview.paperCoverage.some((paper) => paper.error)
                }
              >
                Save selection
              </Button>
              <Button variant="ghost" size="sm" onClick={close} disabled={saving}>
                Cancel
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
