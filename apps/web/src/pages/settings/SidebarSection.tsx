import { SettingsSectionHeading } from './SettingsSectionHeading';
import { cn } from '../../components/ui/cn';
import { MenuIcon } from '../../components/ui/icons';
import { useSidebarSettings } from '../../state/sidebarSettings';
import { PillSwitch, SETTINGS_HEADING_ROW_CLASS, SettingRow, SettingsCard } from './SettingsUi';

export function SidebarSection() {
  const [sidebarSettings, setSidebarSettings] = useSidebarSettings();
  return (
    <SettingsCard id="settings-sidebar">
      <div className={cn('mb-5', SETTINGS_HEADING_ROW_CLASS)}>
        <MenuIcon width={18} height={18} />
        <SettingsSectionHeading className="font-display text-xl font-semibold tracking-tight">
          Courses list
        </SettingsSectionHeading>
      </div>
      <SettingRow label="Show cards due">
        <PillSwitch
          checked={sidebarSettings.showDueCounts}
          onChange={(checked) => setSidebarSettings({ showDueCounts: checked })}
          ariaLabel="Show cards due"
        />
      </SettingRow>
      <SettingRow label="Show bars">
        <PillSwitch
          checked={!sidebarSettings.compactMode}
          onChange={(checked) => setSidebarSettings({ compactMode: !checked })}
          ariaLabel="Show bars"
        />
      </SettingRow>
    </SettingsCard>
  );
}
