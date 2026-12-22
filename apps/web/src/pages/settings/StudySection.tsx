import type { ReactNode } from 'react';
import { MIN_OPTIMISE_REVIEWS } from '../../fsrs/optimiseConfig';
import { useAdvancedDetails } from '../../state/advancedDetails';
import { useAnswerInput } from '../../state/answerInput';
import { useAnswerStrictness } from '../../state/answerStrictness';
import {
  AUDIO_PLAYBACK_SPEEDS,
  useAudioSettings,
  type AudioPlaybackSpeed,
} from '../../state/audioSettings';
import { useAfterFinalExamPolicy } from '../../state/finalExamLifecycle';
import { useStartInFocusMode } from '../../state/focusModePreference';
import { useGradingMode } from '../../state/gradingMode';
import { useAutoOptimiseDefault } from '../../state/optimiseSetting';
import { usePracticeDefaults } from '../../state/practiceDefaults';
import { useRecitationInput } from '../../state/recitationInput';
import { InlineSettingsDisclosure } from './InlineSettingsDisclosure';
import { NumberField } from './NumberField';
import { PillSwitch, SegmentedPills, SettingRow, SettingsGroup } from './SettingsUi';

export function StudySection() {
  const [answerInput, setAnswerInput] = useAnswerInput();
  const [gradingMode, setGradingMode] = useGradingMode();
  const [answerStrictness, setAnswerStrictness] = useAnswerStrictness();
  const [startInFocusMode, setStartInFocusMode] = useStartInFocusMode();
  const [audioSettings, setAudioSettings] = useAudioSettings();
  const [recitationInput, setRecitationInput] = useRecitationInput();

  return (
    <>
      <SettingsGroup id="settings-study">
        <ChoiceRow
          label="Answer cards by"
          value={answerInput}
          options={[
            { value: 'course', label: 'Card’s setting' },
            { value: 'type', label: 'Typing' },
            { value: 'reveal', label: 'Revealing' },
          ]}
          onChange={setAnswerInput}
        />
        <ChoiceRow
          label="Typed answers"
          value={answerStrictness}
          options={[
            { value: 'lenient', label: 'Words only' },
            { value: 'standard', label: 'Ignore capitals' },
            { value: 'exact', label: 'Exact' },
          ]}
          onChange={setAnswerStrictness}
        />
        <ChoiceRow
          label="Grade with"
          value={gradingMode}
          options={[
            { value: 'manual', label: 'Again to Easy' },
            { value: 'silent', label: 'No or Yes' },
          ]}
          onChange={setGradingMode}
        />
        <SwitchRow
          label="Hide course list"
          checked={startInFocusMode}
          onChange={setStartInFocusMode}
        />
      </SettingsGroup>
      <SettingsGroup name="Sound">
        <SwitchRow
          label="Play automatically"
          checked={audioSettings.autoplay}
          onChange={(autoplay) => setAudioSettings({ ...audioSettings, autoplay })}
        />
        <ChoiceRow
          label="Audio speed"
          value={String(audioSettings.playbackSpeed)}
          options={AUDIO_PLAYBACK_SPEEDS.map((speed) => ({
            value: String(speed),
            label: `${speed}×`,
          }))}
          onChange={(speed) =>
            setAudioSettings({
              ...audioSettings,
              playbackSpeed: Number(speed) as AudioPlaybackSpeed,
            })
          }
        />
        <SwitchRow
          label="Recite lines aloud"
          checked={recitationInput === 'aloud'}
          onChange={(checked) => setRecitationInput(checked ? 'aloud' : 'type')}
        />
      </SettingsGroup>
    </>
  );
}

export function CourseDefaultsSection() {
  const [showAdvancedDetails, setShowAdvancedDetails] = useAdvancedDetails();
  const [practiceDefaults, setPracticeDefaults] = usePracticeDefaults();
  const [autoOptimise, setAutoOptimise] = useAutoOptimiseDefault();
  const [afterFinalExam, setAfterFinalExam] = useAfterFinalExamPolicy();

  return (
    <SettingsGroup id="settings-course-defaults" name="New courses">
      <SwitchRow
        label="Practice between lessons"
        checked={practiceDefaults.autoPractice}
        onChange={(checked) => setPracticeDefaults({ ...practiceDefaults, autoPractice: checked })}
      />
      <ChoiceRow
        label="After final exam"
        value={afterFinalExam}
        options={[
          { value: 'ask', label: 'Ask me' },
          { value: 'archive', label: 'Archive' },
          { value: 'keep-revising', label: 'Keep revising' },
        ]}
        onChange={setAfterFinalExam}
      />
      <SwitchRow
        label="Show more details"
        checked={showAdvancedDetails}
        onChange={setShowAdvancedDetails}
      />
      {showAdvancedDetails && (
        <InlineSettingsDisclosure headerClassName="setting-more" header="Scheduling">
          <SwitchRow
            label="Optimise schedule"
            checked={autoOptimise}
            onChange={setAutoOptimise}
            aside={`After ${MIN_OPTIMISE_REVIEWS} reviews`}
          />
          {(
            [
              ['Backlog before revision', 'practiceThresholdMinutesFar', 'min', 1, 999],
              ['Backlog during revision', 'practiceThresholdMinutesNear', 'min', 1, 999],
              ['Revision starts', 'practiceUrgentWindowDays', 'days before', 0, 365],
              ['Longest gap', 'practiceMaxGap', 'lessons', 1, 99],
            ] as const
          ).map(([label, key, suffix, min, max]) => (
            <SettingRow key={key} label={label}>
              <NumberField
                label=""
                ariaLabel={label}
                value={practiceDefaults[key]}
                suffix={suffix}
                min={min}
                max={max}
                onCommit={(value) => setPracticeDefaults({ ...practiceDefaults, [key]: value })}
              />
            </SettingRow>
          ))}
        </InlineSettingsDisclosure>
      )}
    </SettingsGroup>
  );
}

function SwitchRow({
  label,
  checked,
  onChange,
  aside,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  aside?: ReactNode;
}) {
  return (
    <SettingRow label={label}>
      <PillSwitch checked={checked} onChange={onChange} ariaLabel={label} />
      {aside && <span className="setting-aside">{aside}</span>}
    </SettingRow>
  );
}

function ChoiceRow<T extends string>({
  label,
  ...pills
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <SettingRow label={label}>
      <SegmentedPills label={label} {...pills} />
    </SettingRow>
  );
}
