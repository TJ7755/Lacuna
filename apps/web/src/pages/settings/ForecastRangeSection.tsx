import { useForecastRange, type ForecastRange } from '../../state/forecastRange';
import { SegmentedPills, SettingRow, SettingsGroup } from './SettingsUi';

const RANGES: { value: ForecastRange; label: string }[] = [
  { value: 'fortnight', label: '2 weeks' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: '3 months' },
];

export function ForecastRangeSection() {
  const [range, setRange] = useForecastRange();
  return (
    <SettingsGroup id="settings-dashboard" name="Progress">
      <SettingRow label="Forecast">
        <SegmentedPills label="Forecast" value={range} options={RANGES} onChange={setRange} />
      </SettingRow>
    </SettingsGroup>
  );
}
