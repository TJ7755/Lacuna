import { useEffect, useState } from 'react';
import { loadImportPanel } from '../../routes/loaders';
import { getLoadedRouteModule, loadRouteModule } from '../../routes/routeModule';
import { Button } from '../ui/Button';
import { PageLoading } from '../ui/PageLoadingBoundary';

/** The import steps, fetched when they are first needed and offered again if that fails. */
export function ImportSurface({
  startWithClass,
  file,
  onClose,
  onBusyChange,
}: {
  startWithClass: boolean;
  /** A file already chosen, which opens straight into its own steps. */
  file?: File;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [panelModule, setPanelModule] = useState(() => getLoadedRouteModule(loadImportPanel));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const ImportPanel = panelModule?.default;

  useEffect(() => {
    if (panelModule) return;
    let cancelled = false;
    void loadRouteModule(loadImportPanel).then(
      (module) => {
        if (!cancelled) setPanelModule(module);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [panelModule, attempt]);

  if (ImportPanel)
    return (
      <ImportPanel
        key={startWithClass ? 'class' : 'sources'}
        initialFile={file}
        onClose={onClose}
        onBusyChange={onBusyChange}
      />
    );
  if (!failed) return <PageLoading />;
  return (
    <div className="grid justify-items-start gap-3">
      <p role="alert">Couldn’t open the importer.</p>
      <Button
        onClick={() => {
          setFailed(false);
          setAttempt((value) => value + 1);
        }}
      >
        Retry
      </Button>
    </div>
  );
}
