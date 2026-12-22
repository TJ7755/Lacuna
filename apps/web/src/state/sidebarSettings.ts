import { createLocalSetting, parseJson } from './localSetting';

// Device-local sidebar preferences.

export interface SidebarSettings {
  showDueCounts: boolean;
  /** Course names without their bars. */
  compactMode: boolean;
}

const DEFAULTS: SidebarSettings = { showDueCounts: true, compactMode: false };

const setting = createLocalSetting<SidebarSettings>({
  key: 'lacuna.sidebarSettings',
  event: 'lacuna:sidebar-settings',
  parse: (raw) =>
    parseJson(
      raw,
      () => ({ ...DEFAULTS }),
      (value) => {
        const parsed = value as Partial<SidebarSettings>;
        return {
          showDueCounts: parsed.showDueCounts ?? DEFAULTS.showDueCounts,
          compactMode: parsed.compactMode ?? DEFAULTS.compactMode,
        };
      },
    ),
  serialise: JSON.stringify,
});

export function useSidebarSettings(): [SidebarSettings, (patch: Partial<SidebarSettings>) => void] {
  const [settings, setSettings] = setting.use();
  return [settings, (patch) => setSettings({ ...setting.read(), ...patch })];
}
