import { useEffect, useState } from 'react';
import { loadImportPanel } from '../../routes/loaders';
import { getLoadedRouteModule, loadRouteModule } from '../../routes/routeModule';
import { CourseFoot } from '../course/CourseFoot';
import '../course/coursePage.css';
import { Button } from '../ui/Button';
import { PageLoading } from '../ui/PageLoadingBoundary';

/** The import steps, fetched when they are first needed and offered again if that fails. */
export function ImportSurface({
  startWithClass,
  file,
  onClose,
}: {
  startWithClass: boolean;
  /** A file already chosen, which opens straight into its own steps. */
  file?: File;
  onClose: () => void;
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
        page
        key={startWithClass ? 'class' : 'sources'}
        initialFile={file}
        onClose={onClose}
      />
    );
  return (
    <>
      <header className="course-head">
        <h1>Import</h1>
        <Button variant="ghost" onClick={onClose}>
          Back
        </Button>
      </header>
      {failed ? (
        <>
          <p role="alert">Couldn’t open the importer.</p>
          <CourseFoot
            form={
              <Button
                variant="primary"
                size="lg"
                className="w-full max-w-md"
                onClick={() => {
                  setFailed(false);
                  setAttempt((value) => value + 1);
                }}
              >
                Try again
              </Button>
            }
          />
        </>
      ) : (
        <PageLoading />
      )}
    </>
  );
}
