import { useEffect, type ReactNode, useRef, useState, type ChangeEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import { ExpandingActionPanel } from '../../components/ui/ExpandingActionPanel';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { toDateTimeLocalValue } from '../../utils/datetime';
import { Button } from '../../components/ui/Button';
import {
  clearSprintScores,
  exportMusicBackup,
  importMusicBackup,
  type MusicBackupPayload,
  type MusicCourseSettings,
  type MusicHighScore,
} from '../store/musicDb';
import { MUSIC_MODULES } from '../store/musicCourse';
import { points } from './SkillMap';
import { INSTRUMENT_ENTRIES } from '../curriculum/instruments';

export function CourseSettings({
  settings,
  onSave,
  onBackupImported,
}: {
  settings: MusicCourseSettings;
  onSave: (patch: Partial<Omit<MusicCourseSettings, 'id'>>) => Promise<void>;
  onBackupImported: () => Promise<void>;
}) {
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
    <>
      <div className="px-5 pt-5">
        <h2 className="mb-4 text-xl">Course settings</h2>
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
                Cambridge Music exam date
              </label>
              <input
                id="music-exam-date"
                type="date"
                value={examDateStr}
                onChange={(e) => setExamDateStr(e.target.value)}
                className="h-10 rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="music-retention" className="font-medium text-ink">
                  Target recall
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
                Your reviews, settings and high scores are stored on this device. Importing a backup
                replaces them.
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
                Music notation glyphs: Bravura © Steinberg Media Technologies GmbH (SIL OFL 1.1).
                Instrument listening clips ({INSTRUMENT_ENTRIES.length} instruments) are openly
                licensed (CC0, Public Domain, CC BY, CC BY-SA, and University of Iowa MIS):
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
    </>
  );
}

export function HighScores({
  scores,
  onChange,
}: {
  scores: readonly MusicHighScore[];
  onChange: () => Promise<void>;
}) {
  const [confirmClear, setConfirmClear] = useState<(typeof MUSIC_MODULES)[number]['id'] | null>(
    null,
  );
  return (
    <div className="px-6 py-5">
      {scores.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
          <h3 className="text-xl">No sprints yet</h3>
          <p className="max-w-xs text-sm text-ink-soft">
            Finish a timed sprint to see your best scores here.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {scores.map((row) => {
            const mod = MUSIC_MODULES.find((m) => m.id === row.moduleId);
            if (row.rounds)
              return (
                <li key={row.key} className="border-b border-line py-3">
                  <details>
                    <summary className="cursor-pointer">
                      {mod?.title} · {row.variant} · {points(row.score)}
                    </summary>
                    <table className="mt-3 w-full text-left text-xs tabular-nums">
                      <thead>
                        <tr>
                          <th>Points</th>
                          <th>
                            {row.moduleId === 'terms'
                              ? 'Terms'
                              : row.moduleId === 'dictation'
                                ? 'Phrases'
                                : row.moduleId === 'orchestral' || row.moduleId === 'world'
                                  ? 'Clips'
                                  : 'Questions'}
                          </th>
                          <th>First try</th>
                          <th>Completed</th>
                        </tr>
                      </thead>
                      <tbody>
                        {row.rounds.map((r, i) => (
                          <tr key={i}>
                            <td>{r.score}</td>
                            <td>{'answered' in r ? r.answered : '—'}</td>
                            <td>{'correctCount' in r ? r.correctCount : '—'}</td>
                            <td>
                              {new Date(r.achievedAt).toLocaleString('en-GB', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                </li>
              );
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
                  <div className="font-display text-lg font-semibold text-ink">{row.score}</div>
                  <div className="text-xs text-ink-faint">
                    {Math.round(row.accuracy * 100)}% accuracy
                  </div>
                </div>
              </li>
            );
          })}
          {MUSIC_MODULES.map(({ id, title: label }) => {
            return (
              scores.some((s) => s.moduleId === id) && (
                <li key={id}>
                  {confirmClear === id ? (
                    <>
                      <p>Clear all {label} scores?</p>
                      <Button
                        variant="secondary"
                        onClick={async () => {
                          await clearSprintScores(id);
                          await onChange();
                          setConfirmClear(null);
                        }}
                      >
                        Clear scores
                      </Button>
                      <Button variant="ghost" onClick={() => setConfirmClear(null)}>
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button variant="ghost" onClick={() => setConfirmClear(id)}>
                      Clear {label} scores
                    </Button>
                  )}
                </li>
              )
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function MusicTool({
  label,
  icon,
  rise = false,
  open,
  onChange,
  children,
}: {
  label: string;
  icon?: ReactNode;
  /** Opens upwards and to the right, from the foot of the sidebar. */
  rise?: boolean;
  open: boolean;
  onChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) onChange(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onChange(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open, onChange]);
  return (
    <div ref={root} className={open ? 'relative isolate z-30' : 'relative isolate z-10'}>
      <Button
        ref={trigger}
        variant="ghost"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => onChange(!open)}
      >
        {icon ?? label}
      </Button>
      <AnimatePresence>
        {open && trigger.current && (
          <ExpandingActionPanel
            anchor={trigger.current}
            label={label}
            align={rise ? 'start' : 'end'}
            rise={rise}
            width={440}
            className="max-h-[calc(100dvh-136px)] overflow-y-auto overscroll-contain"
          >
            {children}
          </ExpandingActionPanel>
        )}
      </AnimatePresence>
    </div>
  );
}
