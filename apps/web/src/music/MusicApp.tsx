import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, LazyMotion, MotionConfig, m } from 'motion/react';
import { expandingActionSpring, motionTransition } from '../components/ui/motion';
import { speedMultiplier } from '../state/motionSpeed';
import { AppLink } from '../components/ui/AppLink';
import { Button } from '../components/ui/Button';
import { ModeSwitch } from './ui/ModeSwitch';
import { PracticeTarget } from './ui/DrillShell';
import { ModuleMark } from './ui/ModuleMark';
import { Piano } from './ui/Piano';
import './music.css';
import {
  ChevronLeftIcon,
  ChartIcon,
  PlayIcon,
  LacunaIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
} from '../components/ui/icons';
import { useTheme } from '../state/ThemeContext';
import { pianoSynth } from './audio/pianoSynth';
import { clipPlayer } from './audio/clipPlayer';
import {
  MUSIC_MODULES,
  type MusicModuleId,
  MUSIC_SKILLS,
  MUSIC_SKILLS_BY_ID,
} from './store/musicCourse';
import {
  getAllModuleProgress,
  getCourseSettings,
  getHighScores,
  getOverviewStats,
  selectNextDueSkill,
  updateCourseSettings,
  type ModuleProgressSummary,
  type MusicCourseSettings,
  type MusicHighScore,
  type MusicOverviewStats,
} from './store/musicDb';
import type { PracticeMode } from './ui/DrillShell';
import { CourseSettings, HighScores, MusicTool } from './ui/MusicTools';
import { useMusicShortcuts } from './ui/useMusicShortcuts';
import { NoteReadingDrill } from './drills/NoteReadingDrill';
import { KeySignaturesDrill } from './drills/KeySignaturesDrill';
import { IntervalsDrill } from './drills/IntervalsDrill';
import { ChordsDrill } from './drills/ChordsDrill';
import { CadencesDrill } from './drills/CadencesDrill';
import { TranspositionDrill } from './drills/TranspositionDrill';
import { DictationDrill } from './drills/DictationDrill';
import { TerminologyDrill } from './drills/TerminologyDrill';
import { InstrumentListeningDrill } from './drills/InstrumentListeningDrill';

const loadMotion = () => import('../motionFeatures').then((m) => m.default);

type ActiveView = 'overview' | MusicModuleId;

const split = Math.ceil(MUSIC_MODULES.length / 2);
const moduleColumns = [MUSIC_MODULES.slice(0, split), MUSIC_MODULES.slice(split)];

export function MusicApp() {
  return (
    <LazyMotion features={loadMotion}>
      <MotionConfig reducedMotion="user">
        <MusicShell />
      </MotionConfig>
    </LazyMotion>
  );
}

function resolveView(moduleId: string | undefined): ActiveView {
  return MUSIC_MODULES.find((mod) => mod.id === moduleId)?.id ?? 'overview';
}

function MusicShell() {
  const { resolvedTheme, setTheme } = useTheme();
  const { moduleId } = useParams<{ moduleId?: string }>();
  const routerNavigate = useNavigate();
  const activeView = resolveView(moduleId);
  const [main, setMain] = useState<HTMLElement | null>(null);
  const [initialSkillId, setInitialSkillId] = useState<string>();
  const [mode, setMode] = useState<PracticeMode>('fsrs');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);

  const [settings, setSettings] = useState<MusicCourseSettings>({
    id: 'singleton',
    examDate: null,
    requestRetention: 0.9,
    dailyNewLimit: 20,
  });
  const [stats, setStats] = useState<MusicOverviewStats>({
    totalSkills: MUSIC_SKILLS.length,
    reviewedSkills: 0,
    dueTotal: 0,
    masteredTotal: 0,
    reviewedToday: 0,
    streak: 0,
  });
  const [progress, setProgress] = useState<Map<MusicModuleId, ModuleProgressSummary>>(
    () => new Map(),
  );
  const [scores, setScores] = useState<MusicHighScore[]>([]);

  const refreshData = useCallback(async () => {
    const [nextSettings, nextStats, nextProgress, nextScores] = await Promise.all([
      getCourseSettings(),
      getOverviewStats(),
      getAllModuleProgress(),
      getHighScores(),
    ]);
    setSettings(nextSettings);
    setStats(nextStats);
    setProgress(nextProgress);
    setScores(nextScores);
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  useEffect(() => {
    pianoSynth.stopAll();
    clipPlayer.stop();
    if (activeView === 'overview') setInitialSkillId(undefined);

    return () => {
      pianoSynth.stopAll();
      clipPlayer.stop();
    };
  }, [activeView]);

  const returning = useRef<{ id: MusicModuleId; bounds: DOMRect } | null>(null);
  const [landing, setLanding] = useState<{ from: DOMRect; to: DOMRect } | null>(null);
  useLayoutEffect(() => {
    const origin = returning.current;
    returning.current = null;
    if (!origin || activeView !== 'overview') return;
    const row = main?.querySelector<HTMLElement>(`[data-module="${origin.id}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    row.focus({ preventScroll: true });
    if (speedMultiplier()) setLanding({ from: origin.bounds, to: row.getBoundingClientRect() });
  }, [activeView, main]);

  const navigate = useCallback(
    (view: ActiveView) => {
      const desk = main?.querySelector('.practice-desk');
      if (view === 'overview' && activeView !== 'overview' && desk) {
        returning.current = { id: activeView, bounds: desk.getBoundingClientRect() };
      }
      setLanding(null);
      void routerNavigate(view === 'overview' ? '/music' : `/music/${view}`);
    },
    [routerNavigate, activeView, main],
  );

  async function startDueStudy() {
    const next = await selectNextDueSkill();
    setInitialSkillId(next?.skillId);

    const target = next?.moduleId ?? 'terms';
    if (activeView === target) {
      main?.querySelector<HTMLButtonElement>('.module-options .setup-body > button')?.focus();
      return;
    }
    navigate(target);
  }

  const toolOpen = settingsOpen || scoresOpen;

  useMusicShortcuts(
    (e) => {
      if (activeView === 'overview' && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setMode(mode === 'fsrs' ? 'timed' : 'fsrs');
      } else if (activeView === 'overview') {
        const module = MUSIC_MODULES.find((mod) => mod.shortcut === e.key);
        if (module) {
          e.preventDefault();
          navigate(module.id);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          void startDueStudy();
        }
      }
    },
    { enabled: !toolOpen },
  );

  const commonDrillProps = {
    mode,
    onModeChange: setMode,
    onProgressChange: refreshData,
    modalOpen: toolOpen,
    initialSkillId:
      initialSkillId && MUSIC_SKILLS_BY_ID.get(initialSkillId)?.moduleId === activeView
        ? initialSkillId
        : undefined,
    onExit: () => navigate('overview'),
  };

  function renderMain() {
    switch (activeView) {
      case 'note-reading':
        return <NoteReadingDrill {...commonDrillProps} />;
      case 'key-signatures':
        return <KeySignaturesDrill {...commonDrillProps} />;
      case 'intervals':
        return <IntervalsDrill {...commonDrillProps} />;
      case 'chords':
        return <ChordsDrill {...commonDrillProps} />;
      case 'cadences':
        return <CadencesDrill {...commonDrillProps} />;
      case 'transposition':
        return <TranspositionDrill {...commonDrillProps} />;
      case 'dictation':
        return <DictationDrill {...commonDrillProps} />;
      case 'terms':
        return <TerminologyDrill {...commonDrillProps} />;
      case 'orchestral':
        return <InstrumentListeningDrill category="orchestral" {...commonDrillProps} />;
      case 'world':
        return <InstrumentListeningDrill category="world" {...commonDrillProps} />;
    }
  }

  return (
    <div
      className="music-app"
      onClick={(event) => {
        // Keep pointer use from redirecting the next practice keystroke to a button.
        if (!toolOpen && event.detail && event.target instanceof Element)
          event.target.closest('button')?.blur();
      }}
    >
      <header className="music-header">
        <button
          type="button"
          className="music-brand"
          onClick={() => navigate('overview')}
          aria-label="Lacuna Music home"
        >
          <LacunaIcon width={38} height={38} />
          Lacuna <span>Music</span>
        </button>
        {activeView !== 'overview' && (
          <Button className="all-modules" variant="ghost" onClick={() => navigate('overview')}>
            <ChevronLeftIcon width={16} /> All modules
          </Button>
        )}
        <nav className="ml-auto flex items-center" aria-label="Practice tools">
          <MusicTool
            label="High scores"
            icon={
              <>
                <ChartIcon /> High scores
              </>
            }
            open={scoresOpen}
            onChange={setScoresOpen}
          >
            <HighScores scores={scores} />
          </MusicTool>
          <MusicTool
            label="Course settings"
            icon={<SettingsIcon />}
            open={settingsOpen}
            onChange={setSettingsOpen}
          >
            <CourseSettings
              settings={settings}
              onSave={async (patch) => {
                const updated = await updateCourseSettings(patch);
                setSettings(updated);
              }}
              onBackupImported={refreshData}
            />
          </MusicTool>
          <Button
            variant="ghost"
            className="px-0"
            aria-label="Toggle colour theme"
            title="Toggle colour theme"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          >
            {resolvedTheme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </Button>
        </nav>
      </header>
      <main ref={setMain}>
        <PracticeTarget.Provider value={main}>
          <MusicOverview
            mode={mode}
            onModeChange={setMode}
            enabled={!toolOpen && activeView === 'overview'}
            stats={stats}
            progress={progress}
            onStartDue={() => void startDueStudy()}
            selected={activeView}
            onSelectModule={(id) => navigate(activeView === id ? 'overview' : id)}
          >
            {renderMain()}
          </MusicOverview>
        </PracticeTarget.Provider>
      </main>
      {landing && (
        <m.div
          aria-hidden="true"
          className="module-return"
          style={{
            left: landing.to.left,
            top: landing.to.top,
            width: landing.to.width,
            height: landing.to.height,
          }}
          initial={{
            x: landing.from.left - landing.to.left,
            y: landing.from.top - landing.to.top,
            scaleX: landing.from.width / landing.to.width,
            scaleY: landing.from.height / landing.to.height,
            opacity: 1,
          }}
          animate={{ x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 0 }}
          transition={{
            ...expandingActionSpring(speedMultiplier()),
            opacity: motionTransition('local', speedMultiplier(), 'linear'),
          }}
          onAnimationComplete={() => setLanding(null)}
        />
      )}
    </div>
  );
}

function MusicOverview({
  mode,
  onModeChange,
  enabled,
  stats,
  progress,
  onStartDue,
  onSelectModule,
  selected,
  children,
}: {
  selected: ActiveView;
  children: ReactNode;
  mode: PracticeMode;
  onModeChange: (mode: PracticeMode) => void;
  enabled: boolean;
  stats: MusicOverviewStats;
  progress: Map<MusicModuleId, ModuleProgressSummary>;
  onStartDue: () => void;
  onSelectModule: (id: MusicModuleId) => void;
}) {
  return (
    <>
      <section className="today">
        <div>
          <h1>Today’s practice</h1>
          <ModeSwitch mode={mode} onChange={onModeChange} />
          <Button variant="primary" size="lg" onClick={onStartDue}>
            <PlayIcon width={16} />
            {mode === 'timed'
              ? 'Set up sprint'
              : stats.dueTotal
                ? `Review ${stats.dueTotal} due ${stats.dueTotal === 1 ? 'skill' : 'skills'}`
                : stats.reviewedSkills
                  ? 'Continue practising'
                  : 'Start practising'}
          </Button>
        </div>
        <Piano enabled={enabled} />
      </section>

      <nav className="library" aria-label="Practice modules">
        {moduleColumns.map((column) => (
          <div key={column[0]!.id}>
            {column.map((mod) => {
              const expanded = selected === mod.id;
              const p = progress.get(mod.id);
              return (
                <div key={mod.id} className="module-entry">
                  <button
                    className="module-row"
                    aria-expanded={expanded}
                    type="button"
                    data-module={mod.id}
                    data-group={mod.group}
                    aria-keyshortcuts={mod.shortcut}
                    onClick={() => onSelectModule(mod.id)}
                  >
                    <ModuleMark id={mod.id} />
                    <strong>{mod.title}</strong>
                    {p?.due ? <span className="module-count">{p.due} due</span> : null}
                  </button>
                  <AnimatePresence>{expanded && children}</AnimatePresence>
                </div>
              );
            })}
          </div>
        ))}
      </nav>
      <footer className="course-summary">
        <AppLink to="/">← Back to Lacuna</AppLink>
      </footer>
    </>
  );
}
