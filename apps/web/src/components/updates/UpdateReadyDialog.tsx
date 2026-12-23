import { WebLink } from '../ui/WebLink';
import { useIsPresent } from 'motion/react';
import { useId, useState } from 'react';
import { Button } from '../ui/Button';
import { DialogPanel } from '../ui/DialogPanel';
import { AnimatedDisclosure } from '../ui/AnimatedDisclosure';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { ChevronDownIcon } from '../ui/icons';
import { UpdateReleaseNotes } from './UpdateReleaseNotes';
import './UpdateReadyDialog.css';

export function UpdateReadyDialog({
  version,
  releaseNotes,
  onInstall,
  onLater,
}: {
  version: string;
  releaseNotes?: string;
  onInstall: () => void;
  onLater: () => void;
}) {
  const present = useIsPresent();
  const trapRef = useFocusTrap(present, { autoFocusSelector: '[data-update-install]' });
  const [notesOpen, setNotesOpen] = useState(false);
  const notesId = useId();
  const descriptionId = useId();
  return (
    <DialogPanel
      trapRef={trapRef}
      label="Update ready"
      describedBy={descriptionId}
      overlayClassName="update-ready z-[70]"
      className="max-w-md"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onLater();
      }}
    >
      <div className="update-ready-panel">
        <div className="update-ready-content">
          <h2>Update ready</h2>
          <p id={descriptionId}>Restart to install Lacuna {version}.</p>
          {releaseNotes?.trim() && (
            <div className="update-ready-notes">
              <button
                type="button"
                className="update-ready-disclosure"
                aria-expanded={notesOpen}
                aria-controls={notesId}
                onClick={() => setNotesOpen(!notesOpen)}
              >
                What’s new <ChevronDownIcon width={18} height={18} aria-hidden="true" />
              </button>
              <AnimatedDisclosure open={notesOpen}>
                <div
                  id={notesId}
                  role="region"
                  aria-label={`Changes in version ${version}`}
                  tabIndex={0}
                  className="update-ready-notes-scroll"
                >
                  <UpdateReleaseNotes source={releaseNotes} />
                  <WebLink
                    href={`https://github.com/TJ7755/Lacuna/releases/tag/v${encodeURIComponent(version)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="update-ready-release-link"
                  >
                    Full release notes
                  </WebLink>
                </div>
              </AnimatedDisclosure>
            </div>
          )}
        </div>
        <div className="update-ready-actions">
          <Button variant="ghost" onClick={onLater}>
            Later
          </Button>
          <Button data-update-install variant="primary" onClick={onInstall}>
            Restart Lacuna
          </Button>
        </div>
      </div>
    </DialogPanel>
  );
}
