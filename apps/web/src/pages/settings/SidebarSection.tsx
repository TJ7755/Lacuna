import { useSidebarSettings } from '../../state/sidebarSettings';
import { PillSwitch, SettingRow, SettingsGroup } from './SettingsUi';

export function SidebarSection() {
  const [sidebarSettings, setSidebarSettings] = useSidebarSettings();
  return (
    <SettingsGroup id="settings-sidebar" name="Course list">
      <SettingRow label="Show due cards">
        <PillSwitch
          checked={sidebarSettings.showDueCounts}
          onChange={(checked) => setSidebarSettings({ showDueCounts: checked })}
          ariaLabel="Show due cards"
        />
      </SettingRow>
      <SettingRow label="Show bars">
        <PillSwitch
          checked={!sidebarSettings.compactMode}
          onChange={(checked) => setSidebarSettings({ compactMode: !checked })}
          ariaLabel="Show bars"
        />
      </SettingRow>
    </SettingsGroup>
  );
}
