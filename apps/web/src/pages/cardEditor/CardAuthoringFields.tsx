import { AnimatePresence, m as motion } from 'motion/react';
import { CardAnswerModeField } from '../../components/cards/AnswerModeControl';
import { AudioCardEditor } from '../../components/cards/AudioCardEditor';
import { MarkdownEditor } from '../../components/markdown/MarkdownEditor';
import { NumericAnswerEditor } from '../../components/items/NumericAnswerEditor';
import { MarkSchemeEditor } from '../../components/items/MarkSchemeEditor';
import { TagInput } from '../../components/ui/TagInput';
import { Select } from '../../components/ui/Select';
import { Toggle } from '../../components/ui/Toggle';
import { CheckIcon } from '../../components/ui/icons';
import { cn } from '../../components/ui/cn';
import { scaledSpring } from '../../components/ui/motion';
import { useToast } from '../../components/ui/Toast';
import { buildMarkSchemeDraftPrompt } from '../../items/prompts';
import type { CardEditorDraft } from './useCardEditorDraft';
import type { CardEditorFocus } from './useCardEditorFocus';
import type { CardEditorSave } from './useCardEditorSave';

/** Pops onto the sheet's corner as a card is saved; the status text says it aloud. */
function SavedTick({ shown, m }: { shown: boolean; m: number }) {
  return (
    <AnimatePresence>
      {shown && (
        <motion.span
          aria-hidden="true"
          initial={m > 0 ? { scale: 0, rotate: -20, opacity: 0 } : false}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          exit={m > 0 ? { scale: 0.6, opacity: 0 } : undefined}
          transition={scaledSpring(m, 520, 16)}
          className="pointer-events-none absolute -right-2 -top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-positive text-paper"
        >
          <CheckIcon width={20} height={20} strokeWidth={1.6} />
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export function CardAuthoringFields({
  draft,
  focus,
  save,
  editing,
  courseId,
  tagSuggestions,
  m,
}: {
  draft: CardEditorDraft;
  focus: CardEditorFocus;
  save: CardEditorSave;
  editing: boolean;
  courseId: string | undefined;
  tagSuggestions: string[];
  m: number;
}) {
  const {
    front,
    back,
    numericAnswer,
    workingSource,
    workingFixtures,
    tags,
    answerMode,
    requireCorrectSpelling,
    alsoReverse,
  } = draft.values;
  const {
    setFront,
    setBack,
    setNumericAnswer,
    setWorkingSource,
    setWorkingFixtures,
    setTags,
    setAnswerMode,
    setRequireCorrectSpelling,
    setAlsoReverse,
    setDraftDirty,
  } = draft.setters;
  const { modifyDraftField, formDirection } = draft;
  const {
    frontRef,
    backRef,
    numericRef,
    schemeRef,
    audioEntryRef,
    audioPromptRef,
    audioAnswerRef,
    focusSaveButton,
  } = focus;
  const {
    isCloze,
    isAudio,
    isNumeric,
    isWorking,
    isStructured,
    clozeValid,
    canReverse,
    canConfigureSpelling,
    formKind,
    formKey,
    shakeField,
  } = save;
  const { notify } = useToast();
  async function copyMarkSchemePrompt() {
    if (!front.trim()) return;
    try {
      await navigator.clipboard.writeText(buildMarkSchemeDraftPrompt(front));
      notify('Mark-scheme prompt copied to the clipboard.', 'positive');
    } catch {
      notify('Could not copy the mark-scheme prompt.', 'negative');
    }
  }

  return (
    <section aria-label="Card content" className="sheet">
      <SavedTick shown={save.showSaved} m={m} />
      <AnimatePresence initial={false}>
        <motion.div
          key={formKind}
          initial={m > 0 ? { opacity: 0, x: 16 * formDirection } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={scaledSpring(m, 380, 38)}
          className="sheet-rows"
        >
          {isCloze ? (
            <>
              <div
                key="cloze"
                className={cn(
                  shakeField === 'front' || shakeField === 'cloze' ? 'shake-field' : '',
                )}
              >
                <MarkdownEditor
                  inline
                  key={`cloze-${formKey}`}
                  inputRef={frontRef}
                  autoFocus={!editing}
                  label="Text"
                  value={front}
                  onChange={(value) => modifyDraftField(setFront, value)}
                  minRows={8}
                  allowCloze
                  clozePreview="front"
                  placeholder="The chemical symbol for water is {{c1::H2O}}."
                  onError={(m) => notify(m, 'negative')}
                  onTabForward={focusSaveButton}
                />
              </div>
              {!clozeValid && front.trim().length > 0 && (
                <p className="sheet-pad text-sm text-negative">
                  Add at least one cloze deletion using the Cloze button, e.g.{' '}
                  <code className="font-mono">{'{{c1::answer}}'}</code>.
                </p>
              )}
            </>
          ) : isAudio ? (
            <div
              key={`audio-${formKey}`}
              className={cn(shakeField === 'front' || shakeField === 'back' ? 'shake-field' : '')}
            >
              <AudioCardEditor
                front={front}
                back={back}
                autoFocus={!editing}
                entryRef={audioEntryRef}
                promptRef={audioPromptRef}
                answerRef={audioAnswerRef}
                onTabForward={focusSaveButton}
                onFrontChange={(value) => modifyDraftField(setFront, value)}
                onBackChange={(value) => modifyDraftField(setBack, value)}
                onError={(message) => notify(message, 'negative')}
                onBusyChange={save.setMediaBusy}
              />
            </div>
          ) : isNumeric || isWorking ? (
            <>
              <div key="front" className={cn(shakeField === 'front' ? 'shake-field' : '')}>
                <MarkdownEditor
                  inline
                  key={`structured-front-${formKey}`}
                  inputRef={frontRef}
                  autoFocus={!editing}
                  onTabForward={() => (isNumeric ? numericRef.current : schemeRef.current)?.focus()}
                  label="Question"
                  value={front}
                  onChange={(value) => modifyDraftField(setFront, value)}
                  minRows={8}
                  placeholder="Question or prompt"
                  onError={(message) => notify(message, 'negative')}
                />
              </div>
              {isNumeric ? (
                <div key="answer" className={cn(shakeField === 'answer' ? 'shake-field' : '')}>
                  <NumericAnswerEditor
                    inputRef={numericRef}
                    onTabForward={focusSaveButton}
                    onTabBackward={() => frontRef.current?.focus()}
                    value={numericAnswer}
                    onChange={(value) => modifyDraftField(setNumericAnswer, value)}
                    invalid={shakeField === 'answer'}
                  />
                </div>
              ) : (
                <div key="scheme" className={cn(shakeField === 'scheme' ? 'shake-field' : '')}>
                  <MarkSchemeEditor
                    key={formKey}
                    sourceRef={schemeRef}
                    onTabForward={focusSaveButton}
                    onTabBackward={() => frontRef.current?.focus()}
                    value={workingSource}
                    onChange={(value) => modifyDraftField(setWorkingSource, value)}
                    fixtures={workingFixtures}
                    onFixturesChange={(fixtures) => {
                      setWorkingFixtures(fixtures);
                      setDraftDirty(true);
                    }}
                    onDraftMarkScheme={() => void copyMarkSchemePrompt()}
                    draftDisabled={!front.trim()}
                    invalid={shakeField === 'scheme'}
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <div key="front" className={cn(shakeField === 'front' ? 'shake-field' : '')}>
                <MarkdownEditor
                  inline
                  key={`front-${formKey}`}
                  inputRef={frontRef}
                  autoFocus={!editing}
                  label="Front"
                  value={front}
                  onChange={(value) => modifyDraftField(setFront, value)}
                  minRows={4}
                  placeholder="Question or prompt"
                  onError={(m) => notify(m, 'negative')}
                  onTabForward={() => backRef.current?.focus()}
                />
              </div>
              <div key="back" className={cn(shakeField === 'back' ? 'shake-field' : '')}>
                <MarkdownEditor
                  inline
                  inputRef={backRef}
                  label="Back"
                  value={back}
                  onChange={(value) => modifyDraftField(setBack, value)}
                  minRows={4}
                  placeholder="Answer"
                  onError={(m) => notify(m, 'negative')}
                  onTabForward={focusSaveButton}
                  onTabBackward={() => frontRef.current?.focus()}
                />
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="sheet-options">
        <div className="sheet-tags">
          <TagInput
            tags={tags}
            onChange={(nextTags) => {
              setTags(nextTags);
              setDraftDirty(true);
            }}
            suggestions={tagSuggestions}
            placeholder="Add tags"
          />
        </div>
        {(!isStructured || canConfigureSpelling || canReverse) && (
          <div className="sheet-choices">
            {!isStructured && (
              <CardAnswerModeField
                courseId={courseId}
                value={answerMode}
                onChange={(value) => modifyDraftField(setAnswerMode, value)}
              />
            )}
            {canConfigureSpelling && (
              <label className="sheet-choice">
                <span>Spelling</span>
                <Select
                  value={
                    requireCorrectSpelling === undefined
                      ? 'inherit'
                      : String(requireCorrectSpelling)
                  }
                  onChange={(event) => {
                    const value = event.target.value;
                    modifyDraftField(
                      setRequireCorrectSpelling,
                      value === 'inherit' ? undefined : value === 'true',
                    );
                  }}
                >
                  <option value="inherit">Lesson default</option>
                  <option value="true">Must be correct</option>
                  <option value="false">Mistakes allowed</option>
                </Select>
              </label>
            )}
            {canReverse && (
              <div className="sheet-choice">
                <label htmlFor="also-reverse">Also create reverse</label>
                <Toggle
                  id="also-reverse"
                  checked={alsoReverse}
                  onChange={() => {
                    setAlsoReverse((v) => !v);
                    setDraftDirty(true);
                  }}
                  ariaLabel="Also create reverse"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
