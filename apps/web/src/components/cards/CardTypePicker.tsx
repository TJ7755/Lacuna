// The one place to choose what to make: every kind in a single row as wide as the sheet
// beneath it. Kinds with editors of their own (sequence, picture) open them instead.

import { EditorKinds } from '../editor/EditorKinds';
import type { PillToggleOption } from './PillToggleGroup';
import type { CardType } from '@lacuna/core/db/types';

/** Authoring types: the stored card types plus the structured and audio variants. */
export type EditorCardType = CardType | 'numeric' | 'working' | 'audio';

type PickerValue = EditorCardType | 'sequence' | 'occlusion';

const TYPES = [
  { value: 'front_back', label: 'Front / back' },
  { value: 'cloze', label: 'Cloze', description: 'Hide words in a sentence' },
  { value: 'basic_reversed', label: 'Reversed', description: 'Test both sides' },
  { value: 'numeric', label: 'Number', description: 'Check a number or expression' },
  { value: 'working', label: 'Working', description: 'Check each step of the working' },
  { value: 'audio', label: 'Audio' },
] as const satisfies readonly PillToggleOption<EditorCardType>[];

/** Every editor type, in picker order. Lets a form transition move the way the pill did. */
export const EDITOR_TYPE_ORDER: readonly EditorCardType[] = TYPES.map((option) => option.value);

export function CardTypePicker({
  value,
  onChange,
  onNewSequence,
  onNewOcclusion,
}: {
  value: EditorCardType;
  onChange: (type: EditorCardType) => void;
  /** Opens the sequence editor instead. */
  onNewSequence?: () => void;
  /** Opens the image-occlusion editor instead. */
  onNewOcclusion?: () => void;
}) {
  const options: PillToggleOption<PickerValue>[] = [...TYPES];
  if (onNewSequence) options.push({ value: 'sequence', label: 'Sequence' });
  if (onNewOcclusion) options.push({ value: 'occlusion', label: 'Picture' });

  return (
    <EditorKinds<PickerValue>
      label="Card type"
      semantics="pressed"
      options={options}
      value={value}
      onChange={(next) => {
        if (next === 'sequence') onNewSequence?.();
        else if (next === 'occlusion') onNewOcclusion?.();
        else onChange(next);
      }}
    />
  );
}
