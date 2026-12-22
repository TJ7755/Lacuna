import { InlineSettingsDisclosure } from './InlineSettingsDisclosure';
import { SettingField, SettingRow } from './SettingsUi';
import { Input } from '../../components/ui/Field';
import { Toggle } from '../../components/ui/Toggle';
import { useAdvancedDetails } from '../../state/advancedDetails';

export interface PracticeSettingsSectionProps {
  autoPractice: boolean;
  onAutoPracticeChange: (value: boolean) => void;
  practiceThresholdMinutesFar: string;
  onPracticeThresholdMinutesFarChange: (value: string) => void;
  onPracticeThresholdMinutesFarBlur: () => void;
  practiceThresholdMinutesNear: string;
  onPracticeThresholdMinutesNearChange: (value: string) => void;
  onPracticeThresholdMinutesNearBlur: () => void;
  practiceUrgentWindowDays: string;
  onPracticeUrgentWindowDaysChange: (value: string) => void;
  onPracticeUrgentWindowDaysBlur: () => void;
  practiceMaxGap: string;
  onPracticeMaxGapChange: (value: string) => void;
  onPracticeMaxGapBlur: () => void;
}

/**
 * Course-only auto-practice settings: whether the system inserts practice nodes
 * between lessons, the minutes-to-clear thresholds that trigger one (far vs near
 * the exam), the days-until-exam cutoff between those two thresholds, and the
 * backstop maximum lesson gap. The decision stays visible while the numeric policy sits behind
 * Advanced practice timing. Pure controlled component — all state lives with
 * the caller, which parses these strings and falls back to the current course
 * value on blur (see the `on*Blur` callbacks).
 */
export function PracticeSettingsSection({
  autoPractice,
  onAutoPracticeChange,
  practiceThresholdMinutesFar,
  onPracticeThresholdMinutesFarChange,
  onPracticeThresholdMinutesFarBlur,
  practiceThresholdMinutesNear,
  onPracticeThresholdMinutesNearChange,
  onPracticeThresholdMinutesNearBlur,
  practiceUrgentWindowDays,
  onPracticeUrgentWindowDaysChange,
  onPracticeUrgentWindowDaysBlur,
  practiceMaxGap,
  onPracticeMaxGapChange,
  onPracticeMaxGapBlur,
}: PracticeSettingsSectionProps) {
  const [showAdvancedDetails] = useAdvancedDetails();
  return (
    <>
      <SettingRow label="Auto-practice">
        <Toggle checked={autoPractice} onChange={onAutoPracticeChange} ariaLabel="Auto-practice" />
      </SettingRow>
      {showAdvancedDetails && (
        <InlineSettingsDisclosure
          headerClassName="setting-more"
          header={<span>Advanced practice timing</span>}
        >
          <SettingField label="Backlog before revision period (min)">
            <Input
              type="number"
              aria-label="Backlog before revision period (min)"
              min={0}
              inputMode="numeric"
              value={practiceThresholdMinutesFar}
              onChange={(e) => onPracticeThresholdMinutesFarChange(e.target.value)}
              onBlur={onPracticeThresholdMinutesFarBlur}
            />
          </SettingField>
          <SettingField label="Backlog during revision period (min)">
            <Input
              type="number"
              aria-label="Backlog during revision period (min)"
              min={0}
              inputMode="numeric"
              value={practiceThresholdMinutesNear}
              onChange={(e) => onPracticeThresholdMinutesNearChange(e.target.value)}
              onBlur={onPracticeThresholdMinutesNearBlur}
            />
          </SettingField>
          <SettingField label="Revision period (days before exam)">
            <Input
              type="number"
              aria-label="Revision period (days before exam)"
              min={0}
              inputMode="numeric"
              value={practiceUrgentWindowDays}
              onChange={(e) => onPracticeUrgentWindowDaysChange(e.target.value)}
              onBlur={onPracticeUrgentWindowDaysBlur}
            />
          </SettingField>
          <SettingField label="Maximum lesson gap">
            <Input
              type="number"
              aria-label="Maximum lesson gap for automatic practice"
              min={1}
              inputMode="numeric"
              value={practiceMaxGap}
              onChange={(e) => onPracticeMaxGapChange(e.target.value)}
              onBlur={onPracticeMaxGapBlur}
            />
          </SettingField>
        </InlineSettingsDisclosure>
      )}
    </>
  );
}
