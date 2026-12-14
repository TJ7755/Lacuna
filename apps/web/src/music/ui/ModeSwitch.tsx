import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { ClockIcon, RefreshIcon } from '../../components/ui/icons';
import type { PracticeMode } from './DrillShell';

export function ModeSwitch({
  mode,
  onChange,
}: {
  mode: PracticeMode;
  onChange: (mode: PracticeMode) => void;
}) {
  return (
    <SegmentedPills
      value={mode}
      label="Practice mode"
      onChange={onChange}
      size="sm"
      options={[
        {
          value: 'fsrs',
          label: (
            <>
              <RefreshIcon width={16} /> Study
            </>
          ),
          description: 'Adaptive revision',
        },
        {
          value: 'timed',
          label: (
            <>
              <ClockIcon width={16} /> Timed
            </>
          ),
          description: 'Answer against the clock',
        },
      ]}
      className="mode-switch"
    />
  );
}
