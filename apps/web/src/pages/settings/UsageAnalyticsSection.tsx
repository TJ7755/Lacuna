import {
  saveUsagePreference,
  usageAnalyticsAvailable,
  useUsagePreference,
  useUsagePrivacyBlocked,
} from '../../usage/preference';
import { PillSwitch, SettingRow, SettingsGroup } from './SettingsUi';

export function UsageAnalyticsSection() {
  if (!usageAnalyticsAvailable()) return null;
  return <UsageAnalyticsSetting />;
}

function UsageAnalyticsSetting() {
  const preference = useUsagePreference();
  const privacyBlocked = useUsagePrivacyBlocked();
  const unavailable = preference === 'unavailable';

  return (
    <SettingsGroup id="settings-usage-analytics">
      <div data-usage-private="">
        <SettingRow label="Share usage figures">
          <PillSwitch
            checked={preference === 'on' && !privacyBlocked}
            onChange={saveUsagePreference}
            ariaLabel="Share usage figures"
            disabled={privacyBlocked || unavailable}
          />
          {(privacyBlocked || unavailable) && (
            <span className="setting-aside">
              {privacyBlocked ? 'Off by browser preference' : 'Browser storage unavailable'}
            </span>
          )}
        </SettingRow>
      </div>
    </SettingsGroup>
  );
}
