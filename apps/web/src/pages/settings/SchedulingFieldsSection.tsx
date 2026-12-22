import { Input } from '../../components/ui/Field';
import { Toggle } from '../../components/ui/Toggle';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { SettingField, SettingRow } from './SettingsUi';
import { InlineSettingsDisclosure } from './InlineSettingsDisclosure';

export interface SchedulingFieldsSectionProps {
  /** Select a group for course settings; other callers retain the complete form. */
  section?: 'workload' | 'advanced';
  newCardsPerDay: string;
  onNewCardsPerDayChange: (value: string) => void;
  /** Commits the current value to the repository. Fired on blur, not on every keystroke. */
  onNewCardsPerDayBlur: () => void;
  maxReviewsPerDay: string;
  onMaxReviewsPerDayChange: (value: string) => void;
  onMaxReviewsPerDayBlur: () => void;
  enableFuzz: boolean;
  onEnableFuzzChange: (value: boolean) => void;
  maxInterval: string;
  onMaxIntervalChange: (value: string) => void;
  onMaxIntervalBlur: () => void;
  /** Placeholder shown when the field is blank, typically the entity's current maximum_interval. */
  maxIntervalPlaceholder: string;
  learningSteps: string;
  onLearningStepsChange: (value: string) => void;
  onLearningStepsBlur: () => void;
  relearningSteps: string;
  onRelearningStepsChange: (value: string) => void;
  onRelearningStepsBlur: () => void;
  leechThreshold: string;
  onLeechThresholdChange: (value: string) => void;
  onLeechThresholdBlur: () => void;
  leechAction: 'suspend' | 'tag' | 'none';
  onLeechActionChange: (value: 'suspend' | 'tag' | 'none') => void;
  dailyReviewGoal: string;
  onDailyReviewGoalChange: (value: string) => void;
  onDailyReviewGoalBlur: () => void;
  sessionTimeLimit: string;
  onSessionTimeLimitChange: (value: string) => void;
  onSessionTimeLimitBlur: () => void;
}

/**
 * Shared scheduling fields for deck/course settings pages: new/review daily caps, target
 * retention, interval fuzz, maximum interval, learning/relearning steps, and leech detection.
 * Task-facing workload and session limits stay visible; low-level scheduler mechanics are grouped
 * in the Advanced scheduling disclosure.
 * Pure controlled component — all state lives with the caller, which also owns the instant-commit
 * mechanics: text/numeric fields commit on blur via the `on*Blur` callbacks (so a half-typed value
 * never reaches the repository), toggles/selects commit directly through their `on*Change`
 * callback. Target recall lives in TargetRecallCard, which leads the settings page.
 */
export function SchedulingFieldsSection({
  section,
  newCardsPerDay,
  onNewCardsPerDayChange,
  onNewCardsPerDayBlur,
  maxReviewsPerDay,
  onMaxReviewsPerDayChange,
  onMaxReviewsPerDayBlur,
  enableFuzz,
  onEnableFuzzChange,
  maxInterval,
  onMaxIntervalChange,
  onMaxIntervalBlur,
  maxIntervalPlaceholder,
  learningSteps,
  onLearningStepsChange,
  onLearningStepsBlur,
  relearningSteps,
  onRelearningStepsChange,
  onRelearningStepsBlur,
  leechThreshold,
  onLeechThresholdChange,
  onLeechThresholdBlur,
  leechAction,
  onLeechActionChange,
  dailyReviewGoal,
  onDailyReviewGoalChange,
  onDailyReviewGoalBlur,
  sessionTimeLimit,
  onSessionTimeLimitChange,
  onSessionTimeLimitBlur,
}: SchedulingFieldsSectionProps) {
  const advancedFields = (
    <div>
      <SettingRow label="Vary review intervals">
        <Toggle
          checked={enableFuzz}
          onChange={onEnableFuzzChange}
          ariaLabel="Vary review intervals"
        />
      </SettingRow>
      <SettingField label="Maximum interval (days)">
        <Input
          type="number"
          min={1}
          inputMode="numeric"
          value={maxInterval}
          onChange={(e) => onMaxIntervalChange(e.target.value)}
          onBlur={onMaxIntervalBlur}
          placeholder={maxIntervalPlaceholder}
        />
      </SettingField>
      <SettingField label="Learning steps">
        <Input
          value={learningSteps}
          onChange={(e) => onLearningStepsChange(e.target.value)}
          onBlur={onLearningStepsBlur}
          placeholder="1m, 10m, 1h, 1d"
        />
      </SettingField>
      <SettingField label="Relearning steps">
        <Input
          value={relearningSteps}
          onChange={(e) => onRelearningStepsChange(e.target.value)}
          onBlur={onRelearningStepsBlur}
          placeholder="10m"
        />
      </SettingField>
      <SettingField label="Misses before flagging">
        <Input
          type="number"
          min={1}
          inputMode="numeric"
          value={leechThreshold}
          onChange={(e) => onLeechThresholdChange(e.target.value)}
          onBlur={onLeechThresholdBlur}
          placeholder="8"
        />
      </SettingField>
      <SettingRow label="Often missed cards">
        <SegmentedPills
          label="Often missed cards"
          size="sm"
          value={leechAction}
          onChange={onLeechActionChange}
          options={[
            { value: 'suspend', label: 'Pause card' },
            { value: 'tag', label: 'Add a tag' },
            { value: 'none', label: 'Show a badge' },
          ]}
        />
      </SettingRow>
    </div>
  );

  return (
    <>
      {section !== 'advanced' && (
        <div>
          <SettingField label="New cards per day" hint="Blank for unlimited.">
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={newCardsPerDay}
              onChange={(e) => onNewCardsPerDayChange(e.target.value)}
              onBlur={onNewCardsPerDayBlur}
              placeholder="Unlimited"
            />
          </SettingField>
          <SettingField label="Maximum reviews per day" hint="Blank for unlimited.">
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={maxReviewsPerDay}
              onChange={(e) => onMaxReviewsPerDayChange(e.target.value)}
              onBlur={onMaxReviewsPerDayBlur}
              placeholder="Unlimited"
            />
          </SettingField>
          <SettingField
            label="Daily review goal"
            hint="Ends the session at this count. Blank for no goal."
          >
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={dailyReviewGoal}
              onChange={(e) => onDailyReviewGoalChange(e.target.value)}
              onBlur={onDailyReviewGoalBlur}
              placeholder="No goal"
            />
          </SettingField>
          <SettingField label="Session time limit (min)" hint="Blank for no limit.">
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={sessionTimeLimit}
              onChange={(e) => onSessionTimeLimitChange(e.target.value)}
              onBlur={onSessionTimeLimitBlur}
              placeholder="No limit"
            />
          </SettingField>
        </div>
      )}
      {section === 'advanced' ? (
        advancedFields
      ) : section !== 'workload' ? (
        <InlineSettingsDisclosure
          headerClassName="setting-more"
          header={<span>Advanced scheduling</span>}
        >
          {advancedFields}
        </InlineSettingsDisclosure>
      ) : null}
    </>
  );
}
