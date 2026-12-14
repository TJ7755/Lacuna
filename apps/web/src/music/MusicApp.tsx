import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LazyMotion, MotionConfig } from 'motion/react';
import { AppLink } from '../components/ui/AppLink';
import { Button } from '../components/ui/Button';
import { ModeSwitch } from './ui/ModeSwitch';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ModuleMark } from './ui/ModuleMark';
import { Piano } from './ui/Piano';
import './music.css';
import {
  ChevronLeftIcon,
  CalendarIcon,
  ChartIcon,
  PlayIcon,
  ClockIcon,
  FlameIcon,
  ChevronRightIcon,
  LacunaIcon,
  MoonIcon,
  CheckIcon,
  SettingsIcon,
  SunIcon,
} from '../components/ui/icons';
import { useTheme } from '../state/ThemeContext';
import { calendarDaysUntil, formatDate } from '../utils/datetime';
import { pianoSynth } from './audio/pianoSynth';
import { clipPlayer } from './audio/clipPlayer';
import {
  MUSIC_MODULES,
  type MusicModuleId,
  MUSIC_SKILLS,
  MUSIC_SKILLS_BY_ID,
  skillsForModule,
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
import { CourseSettingsModal, HighScoresModal } from './ui/MusicModals';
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
    window.scrollTo({ top: 0, behavior: 'instant' });
    return () => {
      pianoSynth.stopAll();
      clipPlayer.stop();
    };
  }, [activeView]);

  const navigate = useCallback(
    (view: ActiveView) => {
      void routerNavigate(view === 'overview' ? '/music' : `/music/${view}`);
    },
    [routerNavigate],
  );

  async function startDueStudy() {
    const next = await selectNextDueSkill();
    setInitialSkillId(next?.skillId);

    navigate(next?.moduleId ?? 'terms');
  }

  const anyModalOpen = settingsOpen || scoresOpen;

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
    { enabled: !anyModalOpen },
  );

  useMusicShortcuts(
    (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setSettingsOpen(false);
      setScoresOpen(false);
    },
    { enabled: anyModalOpen },
  );

  const daysUntilExam =
    settings.examDate && settings.examDate > Date.now()
      ? calendarDaysUntil(settings.examDate, Date.now())
      : null;

  const commonDrillProps = {
    mode,
    onModeChange: setMode,
    onProgressChange: refreshData,
    modalOpen: anyModalOpen,
    initialSkillId:
      initialSkillId && MUSIC_SKILLS_BY_ID.get(initialSkillId)?.moduleId === activeView
        ? initialSkillId
        : undefined,
    onExit: () => navigate('overview'),
  };

  function renderMain() {
    if (activeView === 'overview') {
      return (
        <MusicOverview
          mode={mode}
          onModeChange={setMode}
          enabled={!anyModalOpen}
          stats={stats}
          settings={settings}
          daysUntilExam={daysUntilExam}
          progress={progress}
          onStartDue={() => void startDueStudy()}
          onSelectModule={(id) => navigate(id)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      );
    }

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
        if (!anyModalOpen && event.detail && event.target instanceof Element)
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
          <Button variant="ghost" onClick={() => navigate('overview')}>
            <ChevronLeftIcon width={16} /> All modules
          </Button>
        )}
        <nav className="ml-auto flex items-center" aria-label="Practice tools">
          <Button variant="ghost" onClick={() => setScoresOpen(true)}>
            <ChartIcon /> High scores
          </Button>
          <Button
            variant="ghost"
            className="px-0"
            aria-label="Course settings"
            title="Course settings"
            onClick={() => setSettingsOpen(true)}
          >
            <SettingsIcon />
          </Button>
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
      <main key={activeView}>{renderMain()}</main>
      <CourseSettingsModal
        key={String(settingsOpen)}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSave={async (patch) => {
          const updated = await updateCourseSettings(patch);
          setSettings(updated);
        }}
        onBackupImported={refreshData}
      />
      <HighScoresModal open={scoresOpen} onClose={() => setScoresOpen(false)} scores={scores} />
    </div>
  );
}

function MusicOverview({
  mode,
  onModeChange,
  enabled,
  stats,
  settings,
  daysUntilExam,
  progress,
  onStartDue,
  onSelectModule,
  onOpenSettings,
}: {
  mode: PracticeMode;
  onModeChange: (mode: PracticeMode) => void;
  enabled: boolean;
  stats: MusicOverviewStats;
  settings: MusicCourseSettings;
  daysUntilExam: number | null;
  progress: Map<MusicModuleId, ModuleProgressSummary>;
  onStartDue: () => void;
  onSelectModule: (id: MusicModuleId) => void;
  onOpenSettings: () => void;
}) {
  return (
    <>
      <section className="today">
        <div>
          <h1>Today’s practice</h1>
          <div className="daily-stats">
            <span>
              <ClockIcon />
              {stats.dueTotal} due
            </span>
            <span>
              <CheckIcon />
              {stats.reviewedToday} reviewed
            </span>
            <span>
              <FlameIcon />
              {stats.streak}-day streak
            </span>
          </div>
          <Button variant="primary" size="lg" onClick={onStartDue}>
            <PlayIcon width={16} />
            {mode === 'timed'
              ? 'Set up sprint'
              : stats.dueTotal
                ? 'Review due skills'
                : stats.reviewedSkills
                  ? 'Continue practising'
                  : 'Start practising'}
          </Button>
        </div>
        <Piano enabled={enabled} />
      </section>

      <div className="library-heading">
        <h2>Practice modules</h2>
        <ModeSwitch mode={mode} onChange={onModeChange} />
      </div>
      <nav className="library" aria-label="Practice modules">
        {MUSIC_MODULES.map((mod) => {
          const p = progress.get(mod.id);
          const total = p?.total ?? skillsForModule(mod.id).length;
          return (
            <button
              className="module-row"
              key={mod.id}
              type="button"
              data-group={mod.group}
              aria-keyshortcuts={mod.shortcut}
              onClick={() => onSelectModule(mod.id)}
            >
              <ModuleMark id={mod.id} />
              <span className="module-copy">
                <strong>{mod.title}</strong>
                <span>{mod.description}</span>
              </span>
              <span className="module-count">
                {p?.due ? (
                  <strong>{p.due} due</strong>
                ) : p?.reviewed ? (
                  `${p.reviewed}/${total} seen`
                ) : (
                  `${total} skills`
                )}
              </span>
              <ChevronRightIcon className="module-arrow" width={17} />
            </button>
          );
        })}
      </nav>
      <footer className="course-summary">
        <AppLink to="/">← Back to Lacuna</AppLink>
        <span>Cambridge IGCSE Music (0410 / 0978)</span>
        <ProgressBar
          className="flex-1"
          height={6}
          value={stats.masteredTotal / stats.totalSkills}
          label="Course mastery"
        />
        <span>
          {stats.masteredTotal} of {stats.totalSkills} skills mastered
        </span>
        <Button variant="ghost" size="sm" onClick={onOpenSettings}>
          <CalendarIcon width={16} />
          {daysUntilExam !== null
            ? `${daysUntilExam} days to exam`
            : settings.examDate
              ? formatDate(settings.examDate)
              : 'Set exam date'}
        </Button>
      </footer>
    </>
  );
}
