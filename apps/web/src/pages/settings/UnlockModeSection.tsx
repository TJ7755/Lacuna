import { useId } from 'react';
import { DateTimePicker } from '../../components/ui/DateTimePicker';
import type { UnlockMode } from '@lacuna/core/db/types';
import { SegmentedPills, SettingRow } from './SettingsUi';
import { NumberField } from './NumberField';

const MODES: readonly { value: UnlockMode; label: string; description: string }[] = [
  {
    value: 'open',
    label: 'Open',
    description: 'All lessons are open from the start.',
  },
  {
    value: 'semi-linear',
    label: 'Semi-linear',
    description: 'Complete each lesson to unlock the next.',
  },
  {
    value: 'linear',
    label: 'Linear',
    description: 'Lessons unlock by date, using your device clock.',
  },
];

const OPTIONS = MODES.map(({ value, label }) => ({ value, label }));

export interface UnlockModeSectionProps {
  unlockMode: UnlockMode;
  onUnlockModeChange: (mode: UnlockMode) => void;
  linearCadence: { anchorDate: number; intervalDays: number };
  /** Discrete date pick — the caller commits this immediately, like a select. */
  onAnchorDateChange: (anchorDate: number) => void;
  /** Free-typed field — called only with a valid value, on Enter or blur. */
  onIntervalDaysCommit: (intervalDays: number) => void;
  timeZone?: string;
}

/**
 * Course-only unlock-mode picker: `open` | `semi-linear` | `linear`. Only the selected mode is
 * described, and the anchor-date/interval cadence inputs appear only under `linear`. Pure controlled
 * component — all state lives with the caller, which also owns the instant-commit
 * mechanics (see the prop docs above).
 */
export function UnlockModeSection({
  unlockMode,
  onUnlockModeChange,
  linearCadence,
  onAnchorDateChange,
  onIntervalDaysCommit,
  timeZone,
}: UnlockModeSectionProps) {
  const descriptionId = useId();
  const selected = MODES.find((mode) => mode.value === unlockMode) ?? MODES[0];
  return (
    <>
      <SettingRow label="Lesson unlocking" className="setting-row-tall">
        <SegmentedPills
          label="Lesson unlocking"
          size="sm"
          value={unlockMode}
          options={OPTIONS}
          onChange={onUnlockModeChange}
          describedBy={descriptionId}
          className="w-fit max-w-full"
        />
        <p id={descriptionId} className="setting-aside basis-full">
          {selected.description}
        </p>
      </SettingRow>

      {unlockMode === 'linear' && (
        <div className="setting-under grid gap-4 pt-2 sm:grid-cols-2">
          <DateTimePicker
            value={linearCadence.anchorDate}
            onChange={onAnchorDateChange}
            timeZone={timeZone}
            label="First lesson unlocks on"
          />
          <NumberField
            label="Days between lessons"
            value={linearCadence.intervalDays}
            min={1}
            onCommit={onIntervalDaysCommit}
            hint="Changing an unlock date moves later dates too."
          />
        </div>
      )}
    </>
  );
}
