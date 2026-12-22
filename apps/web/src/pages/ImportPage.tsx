import { useState } from 'react';
import { ImportSurface } from '../components/import/ImportSurface';
import { Button } from '../components/ui/Button';
import './AddCourse.css';

export function ImportPage({
  startWithClass,
  file,
  onClose,
}: {
  startWithClass: boolean;
  file?: File;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="add-course" data-import="">
      <header>
        <h1>Import</h1>
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          Back
        </Button>
      </header>
      <ImportSurface
        startWithClass={startWithClass}
        file={file}
        onClose={onClose}
        onBusyChange={setBusy}
      />
    </div>
  );
}
