// Full-page composer for creating and editing an Occlusion (a labelled diagram that
// derives ordinary front/back FSRS cards, one per masked region). Mirrors
// SequenceEditor's shape closely: the route decides create vs edit mode, a sticky
// action bar drives save/cancel, and deletion (edit mode only) uses the app's
// undo-toast idiom via DangerZoneSection.
// Route: course/:courseId/occlusion/new, course/:courseId/occlusion/:occlusionId/edit,
// and the lesson-scoped course/:courseId/lesson/:lessonId/occlusion/new variant.

import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useEditorKeys } from '../hooks/dialogKeys';
import { useParams } from 'react-router-dom';
import { MissingRecord } from '../components/course/MissingRecord';
import { EditorFoot } from '../components/editor/EditorFoot';
import { EditorHead } from '../components/editor/EditorHead';
import { SheetName } from '../components/editor/SheetName';
import { useCourse, useLesson, useOcclusion } from '../state/useCourseData';
import { canEditLessons } from '../course/lessonViewMode';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { DangerZoneSection } from './settings/DangerZoneSection';
import {
  OcclusionCanvas,
  type OcclusionDrawTool,
  type DrawnRegionRect,
} from '../components/occlusion/OcclusionCanvas';
import { OcclusionRegionPane } from '../components/occlusion/OcclusionRegionPane';
import { useRegionDeletionUndo } from '../components/occlusion/useRegionDeletionUndo';
import { RefreshIcon } from '../components/ui/icons';
import { makeId } from '../db/schema';
import { generateCards } from '../db/occlusionGeneration';
import { resolveAssetUrl } from '../db/assetCache';
import { storeOcclusionDiagram } from '../db/occlusionImage';
import {
  createOcclusion,
  deleteOcclusion,
  restoreOcclusion,
  snapshotOcclusion,
  updateOcclusion,
  type OcclusionSnapshot,
} from '../db/occlusionRepository';
import { useReturn } from '../utils/editorOrigin';
import type { Occlusion, OcclusionRegion } from '@lacuna/core/db/types';
import { useEditorLeaveGuard } from './useEditorLeaveGuard';

export function OcclusionEditor() {
  const { occlusionId, courseId, lessonId } = useParams<{
    occlusionId?: string;
    courseId?: string;
    lessonId?: string;
  }>();
  const lessonMode = Boolean(lessonId);
  const { notify } = useToast();

  const course = useCourse(courseId);
  const lesson = useLesson(lessonId);
  const editing = Boolean(occlusionId);
  const storedOcclusion = useOcclusion(occlusionId);
  const occlusion =
    storedOcclusion && storedOcclusion.courseId !== courseId ? null : storedOcclusion;

  const [name, setName] = useState('');
  const [assetHash, setAssetHash] = useState<string | null>(null);
  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const [regions, setRegions] = useState<OcclusionRegion[]>([]);
  const [tool, setTool] = useState<OcclusionDrawTool>('label');
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [confirmingReplace, setConfirmingReplace] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const regionHistory = useRegionDeletionUndo(regions, setRegions, setSelectedRegionId);

  // Seed the form from the occlusion being edited once it has loaded.
  useEffect(() => {
    if (loaded) return;
    if (!editing) {
      setLoaded(true);
      return;
    }
    if (occlusion) {
      setName(occlusion.name);
      setAssetHash(occlusion.assetHash);
      setRegions(occlusion.regions);
      setLoaded(true);
    }
  }, [editing, occlusion, loaded]);

  // Resolve the diagram's asset hash to a displayable object URL whenever it changes
  // (initial load, or a freshly uploaded/replaced diagram).
  useEffect(() => {
    if (!assetHash) {
      setAssetUrl(null);
      return;
    }
    let cancelled = false;
    void resolveAssetUrl(assetHash).then((url) => {
      if (!cancelled) setAssetUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [assetHash]);

  const lessonPath = `/course/${courseId}/lesson/${lessonId}`;
  const bankPath = `/course/${courseId}/cards`;
  const returnTo = useReturn({
    path: lessonMode ? lessonPath : bankPath,
    label: (lessonMode ? lesson?.name : 'Cards') ?? 'Back',
  });
  const backPath = returnTo.to;
  const backLabel = returnTo.label;
  const leaveGuard = useEditorLeaveGuard(loaded, { name, assetHash, regions }, returnTo);

  // A draft Occlusion built from current form state, purely so the pure generation
  // module (never re-implemented here) can compute the live card-count preview.
  const draftOcclusion: Occlusion = useMemo(
    () => ({
      id: occlusion?.id ?? 'preview',
      courseId: courseId ?? '',
      primaryLessonId: lessonId ?? null,
      name: name.trim() || 'Untitled occlusion',
      assetHash: assetHash ?? '',
      regions,
      createdAt: occlusion?.createdAt ?? 0,
      updatedAt: occlusion?.updatedAt ?? occlusion?.createdAt ?? 0,
    }),
    [occlusion, courseId, lessonId, name, assetHash, regions],
  );
  const preview = useMemo(
    () => (loaded ? generateCards(draftOcclusion) : []),
    [loaded, draftOcclusion],
  );
  const saveRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLElement>(null);
  const nameId = useId();
  const editorKeys = useEditorKeys({
    onCancel: leaveGuard.requestLeave,
    onSubmit: () => void handleSave(),
  });

  if (
    (lessonMode ? course === undefined || lesson === undefined : course === undefined) ||
    (editing && occlusion === undefined && !loaded)
  ) {
    return <PageLoading />;
  }
  if (course === null) {
    return (
      <MissingRecord message="This course could not be found." to="/">
        Back to Today
      </MissingRecord>
    );
  }
  if (lessonMode && lesson === null) {
    return (
      <MissingRecord
        message="This lesson could not be found."
        to={courseId ? `/course/${courseId}` : '/'}
      >
        {courseId ? 'Back to course' : 'Back to Today'}
      </MissingRecord>
    );
  }
  if (editing && occlusion === null) {
    return (
      <MissingRecord message="This occlusion could not be found." to={backPath}>
        Back to {backLabel}
      </MissingRecord>
    );
  }

  const editable = Boolean(course && canEditLessons(course));
  const canSave =
    editable && !uploading && name.trim().length > 0 && assetHash !== null && regions.length > 0;

  function addRegion(rect: DrawnRegionRect) {
    const region: OcclusionRegion = {
      id: makeId(),
      role: tool === 'feature' ? 'feature' : 'label',
      shape: 'rectangle',
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
    };
    setRegions((prev) => [...prev, region]);
    setSelectedRegionId(region.id);
  }

  function updateRegion(id: string, patch: Partial<OcclusionRegion>) {
    setRegions((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  // Focus scrolling ignores the sticky action bar, so lift a field it would cover.
  function keepClearOfDock(target: HTMLElement) {
    const dock = dockRef.current;
    if (!dock || dock.contains(target)) return;
    const overlap = target.getBoundingClientRect().bottom + 12 - dock.getBoundingClientRect().top;
    if (overlap > 0) target.closest('main')?.scrollBy({ top: overlap });
  }

  function focusCanvas() {
    gridRef.current?.querySelector<HTMLElement>('[data-testid="occlusion-canvas"]')?.focus();
  }

  // Replacing the diagram of an occlusion that already exists regenerates every card
  // it owns (§6.4), so warn before applying the new file. A first-time upload (new
  // occlusion, or an edit that never had a diagram) has nothing to regenerate yet.
  function handleFileSelected(file: File) {
    if (editing && assetHash) {
      setPendingFile(file);
      setConfirmingReplace(true);
      return;
    }
    void applyFile(file);
  }

  function confirmReplace() {
    setConfirmingReplace(false);
    if (pendingFile) void applyFile(pendingFile);
    setPendingFile(null);
  }

  function cancelReplace() {
    setConfirmingReplace(false);
    setPendingFile(null);
  }

  async function applyFile(file: File) {
    setUploading(true);
    try {
      const asset = await storeOcclusionDiagram(file);
      setAssetHash(asset.hash);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not add that image.', 'negative');
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    if (!editable) return;
    if (!canSave || saving || !courseId || !assetHash) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (editing && occlusion) {
        await updateOcclusion({ ...occlusion, name: name.trim(), assetHash, regions });
        notify('Occlusion updated.', 'positive');
      } else {
        await createOcclusion(courseId, lessonId ?? null, name, assetHash, regions);
        notify('Occlusion added.', 'positive');
      }
      leaveGuard.markSaved();
      leaveGuard.requestLeave();
    } catch {
      setSaveError('Could not save the occlusion. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="course-column course-body"
      {...editorKeys}
      onFocus={(event) => keepClearOfDock(event.target)}
    >
      {leaveGuard.dialog}
      <EditorHead
        title={editing ? 'Edit occlusion' : 'New occlusion'}
        backLabel={backLabel}
        link={leaveGuard.linkProps}
      >
        {editable && editing && occlusion && (
          <DangerZoneSection
            bare
            entityLabel="occlusion"
            entityName={occlusion.name}
            snapshot={() => snapshotOcclusion(occlusion.id)}
            onDelete={async () => {
              if (editable) await deleteOcclusion(occlusion.id);
            }}
            onRestore={(snap) => restoreOcclusion(snap as OcclusionSnapshot)}
            onDeleted={() => {
              leaveGuard.markSaved();
              leaveGuard.requestLeave();
            }}
          />
        )}
      </EditorHead>

      <div className="editor-body">
        <div className="sheet">
          <SheetName
            id={nameId}
            value={name}
            onChange={setName}
            placeholder="e.g. The plant cell"
          />
          <div ref={gridRef} className="occlusion-work">
            <OcclusionCanvas
              assetUrl={assetUrl}
              alt={name.trim() || 'Diagram'}
              regions={regions}
              selectedRegionId={selectedRegionId}
              tool={tool}
              onToolChange={setTool}
              onRegionDrawn={addRegion}
              onSelectRegion={setSelectedRegionId}
              onRegionChanged={updateRegion}
              onFileSelected={handleFileSelected}
              uploading={uploading}
              confirmingReplace={confirmingReplace}
              onConfirmReplace={confirmReplace}
              onCancelReplace={cancelReplace}
            />
            <OcclusionRegionPane
              regions={regions}
              selectedRegionId={selectedRegionId}
              onSelect={setSelectedRegionId}
              onDelete={regionHistory.deleteRegion}
              onUpdate={updateRegion}
              onEmptied={focusCanvas}
            />
          </div>
        </div>
      </div>

      <EditorFoot
        ref={dockRef}
        label="Occlusion editor actions"
        error={saveError}
        tally={`${preview.length} card${preview.length === 1 ? '' : 's'}`}
      >
        <Button
          ref={saveRef}
          variant="primary"
          size="lg"
          data-lead=""
          onClick={handleSave}
          disabled={!canSave || saving}
        >
          {editing ? 'Save changes' : 'Add occlusion'}
        </Button>
        <Button variant="ghost" size="lg" onClick={leaveGuard.requestLeave} disabled={saving}>
          Cancel
        </Button>
        {regionHistory.canUndo && (
          <Button
            variant="ghost"
            size="lg"
            aria-label="Undo region deletion"
            title="Undo region deletion"
            disabled={saving}
            onClick={regionHistory.undo}
          >
            <RefreshIcon className="-scale-x-100" />
          </Button>
        )}
      </EditorFoot>
    </div>
  );
}
