// Full-page composer for creating and editing a Sequence (an overlapping-cloze
// source document that derives ordinary front/back FSRS cards). Mirrors
// CardEditor's shape: the route decides create vs edit mode, a sticky action
// bar drives save/cancel, and deletion (edit mode only) uses the app's
// undo-toast idiom via DangerZoneSection. Items are written in a keyboard-first
// outline (SequenceOutlineEditor); settings with good defaults wait under Options.
// Route: course/:courseId/sequence/new, course/:courseId/sequence/:sequenceId/edit,
// and the lesson-scoped course/:courseId/lesson/:lessonId/sequence/new variant.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MissingRecord } from '../components/course/MissingRecord';
import { EditorFoot } from '../components/editor/EditorFoot';
import { EditorHead } from '../components/editor/EditorHead';
import { EditorKinds } from '../components/editor/EditorKinds';
import { SheetFold } from '../components/editor/SheetFold';
import { SheetName } from '../components/editor/SheetName';
import { compactSections, type Outline } from '../components/sequences/sequenceOutline';
import { Button } from '../components/ui/Button';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { useToast } from '../components/ui/Toast';
import { canEditLessons } from '../course/lessonViewMode';
import { makeId } from '../db/schema';
import { generateCards } from '../db/sequenceGeneration';
import { SEQUENCE_PRESETS, getPreset, presetForSequence } from '../db/sequencePresets';
import {
  createSequence,
  deleteSequence,
  restoreSequence,
  snapshotSequence,
  updateSequence,
  type SequenceSnapshot,
} from '../db/sequenceRepository';
import type { SequencePresetId } from '@lacuna/core/db/types';
import { useEditorKeys } from '../hooks/dialogKeys';
import { useCourse, useLesson, useSequence } from '../state/useCourseData';
import { useReturn } from '../utils/editorOrigin';
import { DEFAULT_RECITATION_CHUNK_SIZE, hasStanzas } from './learn/recitation/recitationFlow';
import { SequenceItems, SequenceOptions, SequencePreview } from './SequenceEditorViews';
import { DangerZoneSection } from './settings/DangerZoneSection';
import { useEditorLeaveGuard } from './useEditorLeaveGuard';

/** Empty items are scaffolding, never content: they are not previewed or saved. */
function withoutEmptyItems(outline: Outline): Outline {
  return compactSections({
    items: outline.items.filter((item) => item.value.trim()),
    chunkLabels: outline.chunkLabels,
  });
}

export function SequenceEditor() {
  const { sequenceId, courseId, lessonId } = useParams<{
    sequenceId?: string;
    courseId?: string;
    lessonId?: string;
  }>();
  const lessonMode = Boolean(lessonId);
  const { notify } = useToast();

  const course = useCourse(courseId);
  const lesson = useLesson(lessonId);
  const editing = Boolean(sequenceId);
  const storedSequence = useSequence(sequenceId);
  const sequence = storedSequence && storedSequence.courseId !== courseId ? null : storedSequence;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [outline, setOutline] = useState<Outline>({ items: [], chunkLabels: [] });
  const [cueWindow, setCueWindow] = useState(2);
  const [generateLabelCards, setGenerateLabelCards] = useState(false);
  const [presetId, setPresetId] = useState<SequencePresetId>('list');
  const [mySpeaker, setMySpeaker] = useState('');
  const [recitationChunkSize, setRecitationChunkSize] = useState<number | undefined>();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [speakerError, setSpeakerError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const preset = getPreset(presetId);
  const mode = preset.mode;
  const usesSpeakers = preset.usesSpeakers;
  const { item: itemTerm, itemPlural, chunkLabel } = preset.terminology;
  const partRef = useRef<HTMLDivElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);

  // Seed the form from the sequence being edited once it has loaded (new sequences start
  // with one blank item to type into).
  useEffect(() => {
    if (loaded) return;
    if (!editing) {
      setOutline({ items: [{ id: makeId(), value: '' }], chunkLabels: [] });
      setLoaded(true);
      return;
    }
    if (sequence) {
      setName(sequence.name);
      setDescription(sequence.description ?? '');
      setOutline({ items: sequence.items, chunkLabels: sequence.chunkLabels ?? [] });
      setCueWindow(sequence.cueWindow);
      setGenerateLabelCards(sequence.generateLabelCards ?? false);
      setPresetId(presetForSequence(sequence).id);
      setMySpeaker(sequence.mySpeaker ?? '');
      setRecitationChunkSize(sequence.recitationChunkSize);
      setLoaded(true);
    }
  }, [editing, sequence, loaded]);

  const lessonPath = `/course/${courseId}/lesson/${lessonId}`;
  const bankPath = `/course/${courseId}/cards`;
  // Where the caller navigated from, when that differs from what the route alone
  // implies. Sequence editing has no lesson-scoped edit route (only "new" does),
  // so origin state is the only signal that an edit was opened from a lesson —
  // absent on direct loads and hard refreshes, which fall back to the bank.
  const returnTo = useReturn({
    path: lessonMode ? lessonPath : bankPath,
    label: (lessonMode ? lesson?.name : 'Cards') ?? 'Back',
  });
  const backPath = returnTo.to;
  const backLabel = returnTo.label;
  const leaveGuard = useEditorLeaveGuard(
    loaded,
    {
      name,
      description,
      outline,
      cueWindow,
      generateLabelCards,
      presetId,
      mySpeaker,
      recitationChunkSize,
    },
    returnTo,
  );

  const saved = useMemo(() => withoutEmptyItems(outline), [outline]);

  // Distinct speakers seen across items, in order of first appearance, for the
  // "your part" choice and the speaker suggestions.
  const speakers = useMemo(() => {
    const seen = new Set<string>();
    const order: string[] = [];
    for (const item of outline.items) {
      const speaker = item.speaker?.trim();
      if (speaker && !seen.has(speaker)) {
        seen.add(speaker);
        order.push(speaker);
      }
    }
    return order;
  }, [outline.items]);

  const preview = useMemo(() => {
    if (!loaded) return [];
    return generateCards({
      id: sequence?.id ?? 'preview',
      courseId: courseId ?? '',
      primaryLessonId: lessonId ?? null,
      name: name.trim() || 'Untitled sequence',
      description,
      mode,
      items: saved.items,
      cueWindow,
      chunkLabels: saved.chunkLabels,
      generateLabelCards,
      mySpeaker: usesSpeakers ? mySpeaker || undefined : undefined,
      createdAt: sequence?.createdAt ?? 0,
      updatedAt: sequence?.updatedAt ?? sequence?.createdAt ?? 0,
    });
  }, [
    loaded,
    sequence,
    courseId,
    lessonId,
    name,
    description,
    mode,
    saved,
    cueWindow,
    generateLabelCards,
    mySpeaker,
    usesSpeakers,
  ]);

  // Selecting a preset (new sequences only) seeds its default cue window so the field
  // isn't left at whatever an earlier preset choice happened to leave it at.
  function selectPreset(id: SequencePresetId) {
    const nextPreset = getPreset(id);
    setPresetId(id);
    setCueWindow(nextPreset.defaultCueWindow);
    // Sections still carrying their automatic name ("Verse 2") follow the new type's term.
    const automatic = new RegExp(`^${preset.terminology.chunkLabel} (\\d+)$`);
    setOutline((prev) => ({
      ...prev,
      chunkLabels: prev.chunkLabels.map((label) =>
        label.replace(automatic, `${nextPreset.terminology.chunkLabel} $1`),
      ),
    }));
    if (!nextPreset.usesSpeakers) {
      setOutline((prev) => ({
        ...prev,
        items: prev.items.map(({ speaker: _speaker, ...item }) => item),
      }));
      setMySpeaker('');
    }
  }

  const editorKeys = useEditorKeys({
    onCancel: leaveGuard.requestLeave,
    onSubmit: () => void handleSave(),
  });

  if (
    (lessonMode ? course === undefined || lesson === undefined : course === undefined) ||
    (editing && sequence === undefined && !loaded)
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
  if (editing && sequence === null) {
    return (
      <MissingRecord message="This sequence could not be found." to={backPath}>
        Back to {backLabel}
      </MissingRecord>
    );
  }

  const editable = Boolean(course && canEditLessons(course));

  async function handleSave() {
    if (!editable || saving || !courseId) return;

    const missingName = name.trim().length === 0;
    const missingSpeaker = usesSpeakers && mySpeaker.trim().length === 0;
    const missingCards = !missingSpeaker && preview.length === 0;

    setNameError(missingName ? 'Enter a name before saving.' : null);
    setSpeakerError(missingSpeaker);
    setSaveError(
      missingSpeaker
        ? 'Choose your part before saving.'
        : missingCards
          ? usesSpeakers && saved.items.length > 0
            ? `None of the ${itemPlural.toLowerCase()} are ${mySpeaker}’s.`
            : `Add your first ${itemTerm} to make cards.`
          : null,
    );

    if (missingName) {
      document.getElementById('sequence-name')?.focus();
      return;
    }
    if (missingSpeaker) {
      partRef.current?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus();
      return;
    }
    if (missingCards) return;

    setSaving(true);
    try {
      const opts = {
        description: description.trim() || undefined,
        mode,
        presetId,
        cueWindow,
        chunkLabels: saved.chunkLabels.length > 0 ? saved.chunkLabels : undefined,
        generateLabelCards,
        mySpeaker: usesSpeakers ? mySpeaker.trim() : undefined,
        recitationChunkSize: mode === 'lines' ? recitationChunkSize : undefined,
      };
      if (editing && sequence) {
        await updateSequence({ ...sequence, name: name.trim(), items: saved.items, ...opts });
        notify('Sequence updated.', 'positive');
      } else {
        await createSequence(courseId, lessonId ?? null, name, saved.items, opts);
        notify('Sequence added.', 'positive');
      }
      leaveGuard.markSaved();
      leaveGuard.requestLeave();
    } catch {
      setSaveError('Could not save the sequence. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const cardCount = `${preview.length} card${preview.length === 1 ? '' : 's'}`;
  const chunkChoice =
    recitationChunkSize !== undefined
      ? String(recitationChunkSize)
      : hasStanzas(saved)
        ? 'stanza'
        : String(DEFAULT_RECITATION_CHUNK_SIZE);

  return (
    <div className="course-column course-body" {...editorKeys}>
      {leaveGuard.dialog}
      <EditorHead
        title={editing ? 'Edit sequence' : 'New sequence'}
        backLabel={backLabel}
        link={leaveGuard.linkProps}
      >
        {editable && editing && sequence && (
          <DangerZoneSection
            bare
            entityLabel="sequence"
            entityName={sequence.name}
            snapshot={() => snapshotSequence(sequence.id)}
            onDelete={() => deleteSequence(sequence.id)}
            onRestore={(snap) => restoreSequence(snap as SequenceSnapshot)}
            onDeleted={() => {
              leaveGuard.markSaved();
              leaveGuard.requestLeave();
            }}
          />
        )}
      </EditorHead>

      <div className="editor-body">
        {!editing && (
          <EditorKinds<SequencePresetId>
            label="Type"
            value={presetId}
            options={SEQUENCE_PRESETS.map((option) => ({
              value: option.id,
              label: option.name,
              description: option.description,
            }))}
            onChange={selectPreset}
          />
        )}
        <div className="sheet">
          <SheetName
            id="sequence-name"
            label="Sequence name"
            value={name}
            onChange={(value) => {
              setName(value);
              if (value.trim()) setNameError(null);
            }}
            aside={editing ? preset.name : undefined}
            error={nameError}
            placeholder="e.g. The Krebs cycle"
          />
          <SequenceItems
            itemPlural={itemPlural}
            saved={saved}
            usesSpeakers={usesSpeakers}
            partRef={partRef}
            speakers={speakers}
            mySpeaker={mySpeaker}
            setMySpeaker={setMySpeaker}
            setSpeakerError={setSpeakerError}
            setSaveError={setSaveError}
            speakerError={speakerError}
            outline={outline}
            setOutline={setOutline}
            preset={preset}
            generateLabelCards={generateLabelCards}
            saveRef={saveRef}
          />
          <SheetFold
            title="Options"
            summary={`Cue: ${cueWindow} ${cueWindow === 1 ? itemTerm : itemPlural.toLowerCase()}`}
            open={optionsOpen}
            onToggle={() => setOptionsOpen((open) => !open)}
          >
            <SequenceOptions
              description={description}
              setDescription={setDescription}
              cueWindow={cueWindow}
              setCueWindow={setCueWindow}
              saved={saved}
              itemTerm={itemTerm}
              itemPlural={itemPlural}
              mode={mode}
              chunkChoice={chunkChoice}
              setRecitationChunkSize={setRecitationChunkSize}
              chunkLabel={chunkLabel}
              generateLabelCards={generateLabelCards}
              setGenerateLabelCards={setGenerateLabelCards}
            />
          </SheetFold>
          <SheetFold
            title="Preview"
            summary={cardCount}
            open={previewOpen}
            onToggle={() => setPreviewOpen((open) => !open)}
          >
            <SequencePreview preview={preview} itemPlural={itemPlural} />
          </SheetFold>
        </div>
      </div>

      <EditorFoot label="Sequence editor actions" error={saveError} tally={cardCount}>
        <Button
          ref={saveRef}
          variant="primary"
          size="lg"
          data-lead=""
          onClick={handleSave}
          disabled={!editable || saving}
        >
          {editing ? 'Save changes' : 'Add sequence'}
        </Button>
        <Button variant="ghost" size="lg" onClick={leaveGuard.requestLeave} disabled={saving}>
          Cancel
        </Button>
      </EditorFoot>
    </div>
  );
}
