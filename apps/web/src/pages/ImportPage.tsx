import { ImportSurface } from '../components/import/ImportSurface';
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
  return (
    <div className="add-course" data-import="">
      <ImportSurface startWithClass={startWithClass} file={file} onClose={onClose} />
    </div>
  );
}
