import { useInputMode, type InputMode } from '../../state/inputMode';
import { SegmentedPills, SettingRow, SettingsGroup } from './SettingsUi';

const INPUT_OPTIONS: { value: InputMode; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'keyboard', label: 'Keyboard' },
  { value: 'touch', label: 'Touch' },
];

export function InputModeSection() {
  const [inputMode, setInputMode] = useInputMode();

  return (
    <SettingsGroup id="settings-input">
      <SettingRow label="Controls for">
        <SegmentedPills
          label="Controls for"
          value={inputMode}
          options={INPUT_OPTIONS}
          onChange={setInputMode}
        />
      </SettingRow>
    </SettingsGroup>
  );
}
