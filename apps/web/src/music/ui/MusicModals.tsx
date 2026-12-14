import { useRef, useState, type ChangeEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import { StudyDrawing } from '../../components/ui/StudyDrawing';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { toDateTimeLocalValue } from '../../utils/datetime';
import { Button } from '../../components/ui/Button';
import { DialogHeader, DialogPanel } from '../../components/ui/DialogPanel';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import {
  exportMusicBackup,
  importMusicBackup,
  type MusicBackupPayload,
  type MusicCourseSettings,
  type MusicHighScore,
} from '../store/musicDb';
import { MUSIC_MODULES } from '../store/musicCourse';
import { INSTRUMENT_ENTRIES } from '../curriculum/instruments';

export function CourseSettingsModal({
  open,
  onClose,
  settings,
  onSave,
  onBackupImported,
}: {
  open: boolean;
  onClose: () => void;
  settings: MusicCourseSettings;
  onSave: (patch: Partial<Omit<MusicCourseSettings, 'id'>>) => Promise<void>;
  onBackupImported: () => Promise<void>;
}) {
  const trapRef = useFocusTrap(open);
  const [section, setSection] = useState<'study' | 'backup' | 'credits'>('study');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [examDateStr, setExamDateStr] = useState(
    settings.examDate ? toDateTimeLocalValue(settings.examDate).slice(0, 10) : '',
  );
  const [retention, setRetention] = useState(Math.round(settings.requestRetention * 100));
  const [status, setStatus] = useState<string | null>(null);

  async function handleSave() {
    const examDate = examDateStr ? new Date(`${examDateStr}T09:00:00`).getTime() : null;
    await onSave({ examDate, requestRetention: retention / 100 });
    setStatus('Saved settings.');
  }

  async function handleExport() {
    const payload = await exportMusicBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lacuna-music-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Exported full backup.');
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as MusicBackupPayload;
      await importMusicBackup(parsed);
      await onBackupImported();
      setRetention(Math.round(parsed.settings.requestRetention * 100));
      setExamDateStr(
        parsed.settings.examDate ? toDateTimeLocalValue(parsed.settings.examDate).slice(0, 10) : '',
      );
      setStatus('Backup restored.');
    } catch {
      setStatus('Could not restore backup — invalid file.');
    } finally {
      e.target.value = '';
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <DialogPanel
          label="Course settings and backup"
          trapRef={trapRef}
          className="h-[min(468px,82dvh)] max-w-lg"
          onBackdropClick={onClose}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
        >
          <DialogHeader title="Course settings" onClose={onClose} closeLabel="Close" />
          <div className="px-6 pt-5">
            <SegmentedPills
              value={section}
              label="Course settings"
              onChange={(value) => {
                setSection(value);
                setStatus(null);
              }}
              options={[
                { value: 'study', label: 'Practice' },
                { value: 'backup', label: 'Backups' },
                { value: 'credits', label: 'Licences' },
              ]}
            />
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
            {section === 'study' && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="music-exam-date" className="text-sm font-medium text-ink">
                    Cambridge IGCSE Music exam date
                  </label>
                  <input
                    id="music-exam-date"
                    type="date"
                    value={examDateStr}
                    onChange={(e) => setExamDateStr(e.target.value)}
                    className="h-10 rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                  />
                  <p className="text-xs text-ink-faint">
                    Your exam countdown appears on the practice page.
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="music-retention" className="font-medium text-ink">
                      Target retention
                    </label>
                    <span className="font-mono text-xs text-ink-soft">{retention}%</span>
                  </div>
                  <input
                    id="music-retention"
                    type="range"
                    min={80}
                    max={97}
                    value={retention}
                    onChange={(e) => setRetention(Number(e.target.value))}
                    className="accent-[hsl(var(--accent))]"
                  />
                  <p className="text-xs text-ink-faint">
                    Higher targets mean more frequent reviews. The default is 90%.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button variant="primary" onClick={() => void handleSave()}>
                    Save preferences
                  </Button>
                  {status && <span className="text-xs text-ink-soft">{status}</span>}
                </div>
              </>
            )}
            {section === 'backup' && (
              <>
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-semibold text-ink">Back up your progress</h3>
                  <p className="text-xs text-ink-soft">
                    Your reviews, settings and high scores are stored on this device. Importing a
                    backup replaces them.
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => void handleExport()}>
                      Export backup
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                      Import backup
                    </Button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={(e) => void handleImportFile(e)}
                    />
                  </div>
                </div>
                {status && (
                  <p role="status" className="text-sm text-ink-soft">
                    {status}
                  </p>
                )}
              </>
            )}
            {section === 'credits' && (
              <>
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-semibold text-ink">Licences &amp; attributions</h3>
                  <p className="text-xs text-ink-soft">
                    Music notation glyphs: Bravura © Steinberg Media Technologies GmbH (SIL OFL
                    1.1). Instrument listening clips ({INSTRUMENT_ENTRIES.length} instruments) are
                    openly licensed (CC0, Public Domain, CC BY, CC BY-SA, and University of Iowa
                    MIS):
                  </p>
                  <div className="text-xs leading-relaxed text-ink-faint">
                    {INSTRUMENT_ENTRIES.map((entry) => {
                      const uniqueSources = [...new Set(entry.clips.map((c) => c.attribution))];
                      return (
                        <div key={entry.id} className="mb-2 last:mb-0">
                          <strong className="text-ink-soft">{entry.name}:</strong>{' '}
                          {uniqueSources.join(' | ')}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </DialogPanel>
      )}
    </AnimatePresence>
  );
}

export function HighScoresModal({
  open,
  onClose,
  scores,
}: {
  open: boolean;
  onClose: () => void;
  scores: readonly MusicHighScore[];
}) {
  const trapRef = useFocusTrap(open);

  return (
    <AnimatePresence>
      {open && (
        <DialogPanel
          label="Sprint high scores"
          trapRef={trapRef}
          className="h-[min(468px,82dvh)] max-w-lg"
          onBackdropClick={onClose}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
        >
          <DialogHeader title="High scores" onClose={onClose} closeLabel="Close" />
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {scores.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                <StudyDrawing kind="time" />
                <h3 className="text-xl">No sprints yet</h3>
                <p className="max-w-xs text-sm text-ink-soft">
                  Finish a timed sprint to see your best scores here.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {scores.map((row) => {
                  const mod = MUSIC_MODULES.find((m) => m.id === row.moduleId);
                  return (
                    <li
                      key={row.key}
                      className="flex items-center justify-between gap-3 border-b border-line py-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-ink">
                          {mod?.title ?? row.moduleId}
                        </div>
                        <div className="truncate text-xs text-ink-faint">{row.variant}</div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <div className="font-display text-lg font-semibold text-ink">
                          {row.score}
                        </div>
                        <div className="text-xs text-ink-faint">
                          {Math.round(row.accuracy * 100)}% accuracy
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogPanel>
      )}
    </AnimatePresence>
  );
}
