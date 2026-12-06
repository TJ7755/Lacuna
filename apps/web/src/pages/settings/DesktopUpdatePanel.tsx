import { WebLink } from '../../components/ui/WebLink';
import { Button } from '../../components/ui/Button';
import { cn } from '../../components/ui/cn';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useDesktopUpdater } from '../../electron/useDesktopUpdater';
import type { DesktopUpdateState, ManualUpdateReason } from '../../electron/updateTypes';
import { formatUpdateBytes } from '../../electron/updatePresentation';

const MANUAL_UPDATE_COPY: Record<ManualUpdateReason, string> = {
  development: 'This development build does not check for packaged updates.',
  'unsigned-macos':
    'This unsigned macOS beta updates manually. Download the new Apple Silicon build and replace the existing app.',
  'windows-portable':
    'Portable Windows builds update manually. Download the new portable executable and replace the old one.',
  'linux-deb':
    'DEB packages update manually. Download the new package and install it with your package manager.',
};

export function DesktopUpdatePanel() {
  const { state, checkForUpdates, restartAndInstall } = useDesktopUpdater();

  if (state?.mode === 'manual') {
    return (
      <div className="border-t border-line pt-5">
        <div className="text-sm font-medium text-ink">Desktop updates</div>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          {MANUAL_UPDATE_COPY[state.manualReason ?? 'development']}{' '}
          <WebLink
            href="https://github.com/TJ7755/Lacuna/releases"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-ink underline underline-offset-2"
          >
            Download the latest release
          </WebLink>
          .
        </p>
      </div>
    );
  }

  const phase = state?.phase;
  const busy = !phase || phase === 'checking' || phase === 'available' || phase === 'downloading';
  const ready = phase === 'downloaded';
  const progress = phase === 'downloading' ? state?.progress : undefined;

  return (
    <div className="border-t border-line pt-5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-medium text-ink">Desktop updates</div>
          <p
            role="status"
            className={cn(
              'text-sm',
              phase === 'error'
                ? 'text-negative'
                : ready || phase === 'up-to-date'
                  ? 'text-positive'
                  : 'text-ink-soft',
            )}
          >
            {updateStatus(phase, state?.availableVersion)}
          </p>
        </div>
        <Button
          size="sm"
          variant={ready ? 'primary' : 'secondary'}
          className="shrink-0"
          aria-busy={busy}
          disabled={busy}
          onClick={() => void (ready ? restartAndInstall() : checkForUpdates())}
        >
          {ready ? 'Restart and install' : 'Check for updates'}
        </Button>
      </div>
      {progress && (
        <div className="mt-3">
          <p className="mb-2 text-xs tabular text-ink-soft">
            {formatUpdateBytes(progress.transferred)} of {formatUpdateBytes(progress.total)}
          </p>
          <ProgressBar value={progress.percent / 100} label="Update download" height={6} />
        </div>
      )}
    </div>
  );
}

function updateStatus(phase?: DesktopUpdateState['phase'], version?: string): string {
  switch (phase) {
    case 'checking':
      return 'Checking for updates…';
    case 'up-to-date':
      return 'Lacuna is up to date.';
    case 'error':
      return 'Update failed. Check your connection.';
    case 'available':
      return 'Preparing the download…';
    case 'downloading':
      return version ? `Downloading version ${version}…` : 'Downloading the update…';
    case 'downloaded':
      return version ? `Version ${version} is ready to install.` : 'Update ready to install.';
    case 'idle':
      return 'Checks automatically after launch.';
    default:
      return 'Loading update status…';
  }
}
