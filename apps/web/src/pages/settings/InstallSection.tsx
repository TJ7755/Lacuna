import { WebLink } from '../../components/ui/WebLink';
import { Button } from '../../components/ui/Button';
import { IosShareIcon } from '../../components/ui/icons';
import type { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { DesktopUpdatePanel } from './DesktopUpdatePanel';
import { SettingRow, SettingsGroup } from './SettingsUi';

type InstallState = ReturnType<typeof useInstallPrompt>;

export function InstallSection({ install, version }: { install: InstallState; version: string }) {
  return (
    <SettingsGroup id="settings-install" name="This device">
      <InstallPanel install={install} />
      <SettingRow label="Version">
        <span className="tabular">{version}</span>
      </SettingRow>
    </SettingsGroup>
  );
}

function InstallPanel({ install }: { install: InstallState }) {
  const { isInstalled, method, promptInstall } = install;
  const isWindows = typeof navigator !== 'undefined' && navigator.platform?.startsWith('Win');

  if (window.electronAPI?.isElectron) return <DesktopUpdatePanel />;

  if (isInstalled) {
    return (
      <SettingRow label="App">
        <span className="setting-aside">Installed and available offline</span>
      </SettingRow>
    );
  }

  return (
    <SettingRow label="App">
      {method === 'manual-ios' ? (
        // iOS has no one-tap install. The glyph is what the learner has to find on screen.
        <p className="setting-aside">
          Tap{' '}
          <IosShareIcon
            width={16}
            height={16}
            className="inline-block align-text-bottom text-accent-ink"
          />
          <span className="sr-only">Share</span> in Safari, then Add to Home Screen.
        </p>
      ) : method === 'unavailable' ? (
        <span className="setting-aside">This browser cannot install web apps.</span>
      ) : (
        <>
          <Button variant="secondary" size="sm" onClick={promptInstall}>
            Install
          </Button>
          <span className="setting-aside">Works offline</span>
        </>
      )}
      {isWindows && method !== 'manual-ios' && (
        <WebLink
          href="https://github.com/TJ7755/Lacuna/releases"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent-ink underline underline-offset-2"
        >
          Download for Windows
        </WebLink>
      )}
    </SettingRow>
  );
}
