import { useState } from 'react';
import {
  loadPomodoroSettings,
  savePomodoroSettings,
  type PomodoroSettings,
} from '../../hooks/usePomodoro';
import { RangeField } from './RangeField';
import { PillSwitch, SettingRow, SettingsGroup } from './SettingsUi';

const DURATIONS = [
  { label: 'Focus', key: 'workMinutes', max: 120 },
  { label: 'Short break', key: 'shortBreakMinutes', max: 60 },
  { label: 'Long break', key: 'longBreakMinutes', max: 60 },
] as const;

export function PomodoroSection() {
  const [settings, setSettings] = useState<PomodoroSettings>(loadPomodoroSettings);

  function update(next: PomodoroSettings) {
    setSettings(next);
    savePomodoroSettings(next);
  }

  return (
    <SettingsGroup id="settings-pomodoro" name="Focus timer">
      {DURATIONS.map(({ label, key, max }) => (
        <SettingRow key={key} label={label}>
          <RangeField
            label={label}
            min={1}
            max={max}
            unit="min"
            value={settings[key]}
            onChange={(value) => update({ ...settings, [key]: value })}
          />
        </SettingRow>
      ))}
      <SettingRow label="Start breaks automatically">
        <PillSwitch
          checked={settings.autoStartBreaks}
          onChange={(checked) => update({ ...settings, autoStartBreaks: checked })}
          ariaLabel="Start breaks automatically"
        />
      </SettingRow>
    </SettingsGroup>
  );
}
