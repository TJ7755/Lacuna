import type { RefObject } from 'react';
import type { Sequence } from '@lacuna/core/db/types';
import type { getPreset } from '../db/sequencePresets';
import { SequenceOutlineEditor } from '../components/sequences/SequenceOutlineEditor';
import type { generateCards } from '../db/sequenceGeneration';
import type { Outline } from '../components/sequences/sequenceOutline';
import { inputFrameClassName } from '../components/ui/Field';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { Select } from '../components/ui/Select';
import { Toggle } from '../components/ui/Toggle';
import { cn } from '../components/ui/cn';
import { plainText } from '../utils/plainText';
import {
  MAX_RECITATION_CHUNK_SIZE,
  MIN_RECITATION_CHUNK_SIZE,
  hasStanzas,
} from './learn/recitation/recitationFlow';

export function SequenceOptions({
  description,
  setDescription,
  cueWindow,
  setCueWindow,
  saved,
  itemTerm,
  itemPlural,
  mode,
  chunkChoice,
  setRecitationChunkSize,
  chunkLabel,
  generateLabelCards,
  setGenerateLabelCards,
}: {
  description: string;
  setDescription: (value: string) => void;
  cueWindow: number;
  setCueWindow: (value: number) => void;
  saved: Outline;
  itemTerm: string;
  itemPlural: string;
  mode: Sequence['mode'];
  chunkChoice: string;
  setRecitationChunkSize: (value: number | undefined) => void;
  chunkLabel: string;
  generateLabelCards: boolean;
  setGenerateLabelCards: (value: boolean) => void;
}) {
  return (
    <div className="sheet-settings">
      <label>
        <span>Description</span>
        <input
          aria-label="Sequence description"
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What this sequence covers"
          className={cn(inputFrameClassName, 'min-h-11 min-w-0 flex-1')}
        />
      </label>
      <label>
        <span>Cue</span>
        <span className="flex flex-wrap items-center gap-2">
          Previous
          <input
            type="number"
            aria-label="Cue window"
            min={1}
            max={Math.max(1, saved.items.length - 1)}
            value={cueWindow}
            onChange={(e) => setCueWindow(Math.max(1, Number(e.target.value) || 1))}
            className={cn(inputFrameClassName, 'min-h-11 w-20 text-center tabular-nums')}
          />
          {cueWindow === 1 ? itemTerm : itemPlural.toLowerCase()}
        </span>
      </label>
      {mode === 'lines' && (
        <label>
          <span>Learn in</span>
          <Select
            aria-label="Learn in"
            value={chunkChoice}
            onChange={(e) =>
              setRecitationChunkSize(
                e.target.value === 'stanza' ? undefined : Number(e.target.value),
              )
            }
          >
            {hasStanzas(saved) && <option value="stanza">{chunkLabel.toLowerCase()}s</option>}
            {Array.from(
              { length: MAX_RECITATION_CHUNK_SIZE - MIN_RECITATION_CHUNK_SIZE + 1 },
              (_, i) => MIN_RECITATION_CHUNK_SIZE + i,
            ).map((size) => (
              <option key={size} value={size}>
                {size} {itemPlural.toLowerCase()}
              </option>
            ))}
          </Select>
        </label>
      )}
      <div data-toggle="">
        <span>
          Label cards
          <small>
            Give {itemPlural.toLowerCase()} a label, such as 11 for sodium, and recall each from its
            label too.
          </small>
        </span>
        <Toggle
          checked={generateLabelCards}
          onChange={setGenerateLabelCards}
          ariaLabel="Also generate label to value cards"
        />
      </div>
    </div>
  );
}

export function SequenceItems({
  itemPlural,
  saved,
  usesSpeakers,
  partRef,
  speakers,
  mySpeaker,
  setMySpeaker,
  setSpeakerError,
  setSaveError,
  speakerError,
  outline,
  setOutline,
  preset,
  generateLabelCards,
  saveRef,
}: {
  itemPlural: string;
  saved: Outline;
  usesSpeakers: boolean;
  partRef: RefObject<HTMLDivElement | null>;
  speakers: string[];
  mySpeaker: string;
  setMySpeaker: (value: string) => void;
  setSpeakerError: (value: boolean) => void;
  setSaveError: (value: string | null) => void;
  speakerError: boolean;
  outline: Outline;
  setOutline: (value: Outline) => void;
  preset: ReturnType<typeof getPreset>;
  generateLabelCards: boolean;
  saveRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <>
      {usesSpeakers && (
        <div ref={partRef} className="sheet-line" data-wrap="">
          <h2>Your part</h2>
          {speakers.length > 0 ? (
            <SegmentedPills
              label="Your part"
              size="sm"
              value={mySpeaker}
              options={speakers.map((speaker) => ({ value: speaker, label: speaker }))}
              onChange={(speaker) => {
                setMySpeaker(speaker);
                setSpeakerError(false);
                setSaveError(null);
              }}
              className={speakerError ? 'ring-1 ring-negative/60' : undefined}
            />
          ) : (
            <p className="sheet-count">Type “NAME: line”, or paste a script.</p>
          )}
        </div>
      )}
      <section aria-labelledby="sequence-items-heading">
        <div className="sheet-line">
          <h2 id="sequence-items-heading">{itemPlural}</h2>
          <span className="sheet-count">{saved.items.length || ''}</span>
        </div>
        <div className="sheet-outline">
          <SequenceOutlineEditor
            outline={outline}
            onChange={setOutline}
            preset={preset}
            mySpeaker={usesSpeakers ? mySpeaker : undefined}
            speakers={speakers}
            showLabels={generateLabelCards}
            onTabForward={() => saveRef.current?.focus()}
          />
        </div>
      </section>
    </>
  );
}

export function SequencePreview({
  preview,
  itemPlural,
}: {
  preview: ReturnType<typeof generateCards>;
  itemPlural: string;
}) {
  return preview.length === 0 ? (
    <p className="sheet-empty">Cards appear here as you add {itemPlural.toLowerCase()}.</p>
  ) : (
    <ol className="sheet-pairs">
      {preview.map((payload, i) => (
        <li key={i}>
          <span>{plainText(payload.front)}</span>
          <span>{plainText(payload.back)}</span>
        </li>
      ))}
    </ol>
  );
}
