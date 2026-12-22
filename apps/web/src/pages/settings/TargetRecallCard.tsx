// Target recall for a course: the requestRetention figure with a slider and
// three named presets. The slider tracks a drag live via `onChange` but only writes through
// `onCommit`, fired once when the drag or keyboard interaction ends (or a preset is picked),
// so dragging does not write on every intermediate tick.

import type { CSSProperties } from 'react';
import { SegmentedPills, SettingRow } from './SettingsUi';
import { MAX_REQUEST_RETENTION, MIN_REQUEST_RETENTION } from '@lacuna/core/fsrs/params';

/** Named anchor points for the target-retention slider. */
const RETENTION_PRESETS = [
  { label: 'Relaxed', value: '85' },
  { label: 'Balanced', value: '90' },
  { label: 'Thorough', value: '95' },
];

export function TargetRecallCard({
  retention,
  onChange,
  onCommit,
}: {
  retention: number;
  /** Updates the live figure as the slider is dragged; does not commit. */
  onChange: (value: number) => void;
  /** Commits the value once the drag or keyboard interaction ends, or a preset is picked. */
  onCommit: (value: number) => void;
}) {
  const percent = Math.round(retention * 100);
  const at =
    ((retention - MIN_REQUEST_RETENTION) / (MAX_REQUEST_RETENTION - MIN_REQUEST_RETENTION)) * 100;

  return (
    <SettingRow label="Target recall" className="setting-row-tall">
      <input
        type="range"
        min={MIN_REQUEST_RETENTION}
        max={MAX_REQUEST_RETENTION}
        step={0.01}
        value={retention}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={(e) => onCommit(Number(e.currentTarget.value))}
        onKeyUp={(e) => onCommit(Number(e.currentTarget.value))}
        aria-label="Target recall"
        className="setting-range"
        style={{ '--at': `${at}%` } as CSSProperties}
      />
      <output className="tabular">{percent}%</output>
      <SegmentedPills
        label="Target recall presets"
        size="sm"
        value={String(percent)}
        options={RETENTION_PRESETS}
        onChange={(value) => onCommit(Number(value) / 100)}
      />
    </SettingRow>
  );
}
