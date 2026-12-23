import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, LazyMotion, MotionConfig, m as motion, useIsPresent } from 'motion/react';
import { streamBars } from '../components/share/cardStream';
import { Button } from '../components/ui/Button';
import { ChartIcon, MoonIcon, SettingsIcon, SunIcon } from '../components/ui/icons';
import { ModalBackdrop } from '../components/ui/ModalBackdrop';
import { scaledSpring } from '../components/ui/motion';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { useTheme } from '../state/ThemeContext';
import '../components/learn/StudyFrame.css';
import './music.css';
import { clipPlayer } from './audio/clipPlayer';
import { pianoSynth } from './audio/pianoSynth';
import { CadencesDrill } from './drills/CadencesDrill';
import { ChordsDrill } from './drills/ChordsDrill';
import { DictationDrill } from './drills/DictationDrill';
import { InstrumentListeningDrill } from './drills/InstrumentListeningDrill';
import { IntervalsDrill } from './drills/IntervalsDrill';
import { KeySignaturesDrill } from './drills/KeySignaturesDrill';
import { NoteReadingDrill } from './drills/NoteReadingDrill';
import { TerminologyDrill } from './drills/TerminologyDrill';
import { TranspositionDrill } from './drills/TranspositionDrill';
import { MUSIC_MODULES, MUSIC_SKILLS, type MusicModuleId } from './store/musicCourse';
import {
  getCourseSettings,
  getHighScores,
  getSkillStandings,
  selectNextDueSkill,
  updateCourseSettings,
  type MusicCourseSettings,
  type MusicHighScore,
  type SkillStanding,
} from './store/musicDb';
import type { PracticeMode } from './ui/DrillShell';
import { MusicSidebar } from './ui/MusicSidebar';
import { CourseSettings, HighScores, MusicTool } from './ui/MusicTools';
import { Piano } from './ui/Piano';
import { PracticeFrameContext, type PracticeFrame, type SprintView } from './ui/practiceFrame';
import { SkillMap, type SkillGroup, type SkillMapHandle } from './ui/SkillMap';
import type { CommonDrillProps } from './ui/useDrillSession';
import { useMusicShortcuts } from './ui/useMusicShortcuts';

const loadMotion = () => import('../motionFeatures').then((m) => m.default);
const PLACES = ['today', ...MUSIC_MODULES.map((module) => module.id)] as const;
type Place = (typeof PLACES)[number];
const DONE = 'hsl(var(--accent))';

export function MusicApp() {
  return (
    <LazyMotion features={loadMotion}>
      <MotionConfig reducedMotion="user">
        <MusicShell />
      </MotionConfig>
    </LazyMotion>
  );
}

const WIDE = '(min-width: 1024px)';
function useWide(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(WIDE);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    () => window.matchMedia(WIDE).matches,
  );
}

function renderDrill(id: MusicModuleId, props: CommonDrillProps) {
  switch (id) {
    case 'note-reading':
      return <NoteReadingDrill {...props} />;
    case 'key-signatures':
      return <KeySignaturesDrill {...props} />;
    case 'intervals':
      return <IntervalsDrill {...props} />;
    case 'chords':
      return <ChordsDrill {...props} />;
    case 'cadences':
      return <CadencesDrill {...props} />;
    case 'transposition':
      return <TranspositionDrill {...props} />;
    case 'dictation':
      return <DictationDrill {...props} />;
    case 'terms':
      return <TerminologyDrill {...props} />;
    case 'orchestral':
    case 'world':
      return <InstrumentListeningDrill category={id} {...props} />;
  }
}

/** The page is the module you are in, or everything due when you are in none. */
function groupsFor(place: Place, standings: ReadonlyMap<string, SkillStanding>): SkillGroup[] {
  if (place === 'today') {
    const all = MUSIC_MODULES.map((module) => ({
      name: module.title,
      ids: MUSIC_SKILLS.filter((skill) => skill.moduleId === module.id).map((skill) => skill.id),
    }));
    const busy = all
      .map(({ name, ids }) => ({
        name,
        ids: ids.filter((id) => (standings.get(id)?.tone ?? 'rest') !== 'rest'),
      }))
      .filter((group) => group.ids.length);
    return busy.length ? busy : all;
  }
  const groups = new Map<string, string[]>();
  for (const { id, moduleId, topic } of MUSIC_SKILLS)
    if (moduleId === place) groups.set(topic, [...(groups.get(topic) ?? []), id]);
  return [...groups].map(([name, ids]) => ({ name, ids }));
}

function MusicShell() {
  const { resolvedTheme, setTheme } = useTheme();
  const { moduleId } = useParams<{ moduleId?: string }>();
  const navigate = useNavigate();
  const place: Place = MUSIC_MODULES.find((module) => module.id === moduleId)?.id ?? 'today';
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const wide = useWide();

  const [chosenMode, setMode] = useState<PracticeMode>('fsrs');
  const mode = place === 'today' ? 'fsrs' : chosenMode;
  // A topic belongs to the page it was chosen on.
  const [kept, setKept] = useState<{ place: Place; topic: string }>();
  const topic = mode === 'fsrs' && kept?.place === place ? kept.topic : undefined;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);
  const [pianoOpen, setPianoOpen] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const drawerOpen = drawer && !wide;
  const toolOpen = settingsOpen || scoresOpen || pianoOpen || drawerOpen;

  const [settings, setSettings] = useState<MusicCourseSettings>({
    id: 'singleton',
    examDate: null,
    requestRetention: 0.9,
    dailyNewLimit: 20,
  });
  const [scores, setScores] = useState<MusicHighScore[]>([]);
  const [standings, setStandings] = useState<ReadonlyMap<string, SkillStanding>>(() => new Map());

  const map = useRef<SkillMapHandle>(null);
  const landing = useRef(0);
  const timers = useRef(new Set<number>());
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  /** A bar only grows once the answer flying to it has landed. */
  const settle = useCallback((apply: () => void) => {
    const wait = landing.current - performance.now();
    if (wait <= 0) return apply();
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      apply();
    }, wait);
    timers.current.add(timer);
  }, []);

  const refreshData = useCallback(async () => {
    const [nextSettings, nextScores, nextStandings] = await Promise.all([
      getCourseSettings(),
      getHighScores(),
      getSkillStandings(),
    ]);
    setSettings(nextSettings);
    setScores(nextScores);
    settle(() => setStandings(nextStandings));
  }, [settle]);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshData();
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [refreshData]);

  useEffect(
    () => () => {
      pianoSynth.stopAll();
      clipPlayer.stop();
    },
    [place],
  );

  const [acts, setActs] = useState<HTMLElement | null>(null);
  const [sprint, setSprint] = useState<SprintView | null>(null);
  const sprintNow = useRef<SprintView | null>(null);
  const frame = useMemo<PracticeFrame>(
    () => ({
      acts,
      report(view) {
        sprintNow.current = view;
        settle(() => setSprint(sprintNow.current));
      },
      fly(target, from) {
        const to = map.current?.spot(target);
        if (!to || !from || !m) return;
        streamBars(
          [{ rect: from.getBoundingClientRect(), colour: DONE }],
          [{ rect: to, colour: DONE }],
          m,
        );
        landing.current = performance.now() + 260 * m;
      },
    }),
    [acts, m, settle],
  );

  const go = (next: Place) => void navigate(next === 'today' ? '/music' : `/music/${next}`);
  const chooseTopic = (name: string) =>
    setKept(topic === name ? undefined : { place, topic: name });
  const leave = () => {
    if (topic) setKept(undefined);
    else if (place !== 'today') go('today');
  };

  useMusicShortcuts(
    (event) => {
      const step = { j: 1, k: -1 }[event.key.toLowerCase()];
      if (!step) return;
      const next = PLACES[PLACES.indexOf(place) + step];
      if (!next) return;
      event.preventDefault();
      go(next);
    },
    { enabled: !toolOpen },
  );

  const groups = useMemo(() => groupsFor(place, standings), [place, standings]);
  const drill: CommonDrillProps = {
    scores,
    mode,
    onModeChange: setMode,
    onProgressChange: refreshData,
    modalOpen: toolOpen,
    topic,
    onExit: leave,
  };

  const drawerRef = useFocusTrap(drawerOpen, { autoFocusSelector: '[data-mobile-close]' });
  const tools = (
    <div className="music-tools">
      <MusicTool label="Piano" rise icon={<PianoIcon />} open={pianoOpen} onChange={setPianoOpen}>
        <Piano enabled={pianoOpen} />
      </MusicTool>
      <MusicTool
        label="High scores"
        rise
        icon={<ChartIcon />}
        open={scoresOpen}
        onChange={setScoresOpen}
      >
        <HighScores scores={scores} onChange={refreshData} />
      </MusicTool>
      <MusicTool
        label="Course settings"
        rise
        icon={<SettingsIcon />}
        open={settingsOpen}
        onChange={setSettingsOpen}
      >
        <CourseSettings
          settings={settings}
          onSave={async (patch) => setSettings(await updateCourseSettings(patch))}
          onBackupImported={refreshData}
        />
      </MusicTool>
      <Button
        variant="ghost"
        aria-label="Toggle colour theme"
        title="Toggle colour theme"
        onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      >
        {resolvedTheme === 'dark' ? <SunIcon /> : <MoonIcon />}
      </Button>
    </div>
  );
  const sidebar = { place, standings, tools };

  return (
    <div
      className="music-app"
      onClick={(event) => {
        // Keep pointer use from redirecting the next practice keystroke to a button.
        if (!settingsOpen && !scoresOpen && event.detail && event.target instanceof Element)
          event.target.closest('button')?.blur();
      }}
    >
      {wide && (
        <div className="music-side">
          <MusicSidebar {...sidebar} />
        </div>
      )}
      <AnimatePresence>
        {drawerOpen && (
          <Drawer className="fixed inset-0 z-40">
            <motion.div
              className="absolute inset-0"
              initial={m ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              exit={m ? { opacity: 0 } : undefined}
              transition={{ duration: 0.18 * m, ease: [0.16, 1, 0.3, 1] }}
            >
              <ModalBackdrop onClick={() => setDrawer(false)} />
            </motion.div>
            <motion.div
              ref={drawerRef}
              className="absolute inset-y-0 left-0 w-full md:w-[264px]"
              initial={m ? { x: '-100%' } : false}
              animate={{ x: 0 }}
              exit={m ? { x: '-100%' } : undefined}
              transition={scaledSpring(m, 260, 30)}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest('a')) setDrawer(false);
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || event.defaultPrevented) return;
                event.preventDefault();
                setDrawer(false);
              }}
            >
              <button
                type="button"
                data-mobile-close
                className="music-bars z-30"
                aria-label="Close navigation"
                title="Close navigation (Esc)"
                onClick={() => setDrawer(false)}
              >
                <ListBars />
              </button>
              <MusicSidebar {...sidebar} drawer />
            </motion.div>
          </Drawer>
        )}
      </AnimatePresence>
      <main aria-hidden={drawerOpen || undefined} inert={drawerOpen}>
        {!wide && (
          <button
            type="button"
            className="music-bars z-10"
            aria-label="Open navigation"
            onClick={() => setDrawer(true)}
          >
            <ListBars />
          </button>
        )}
        <div className="study-page">
          <header className="study-page-head">
            <h1>{MUSIC_MODULES.find((module) => module.id === place)?.title ?? 'Due today'}</h1>
            <div ref={setActs} className="study-acts" />
          </header>
          <SkillMap
            ref={map}
            groups={groups}
            standings={standings}
            noun={place === 'today' ? 'module' : 'topic'}
            topic={topic}
            onTopic={chooseTopic}
            sprint={place === 'today' ? null : sprint}
            multiplier={m}
          />
          <PracticeFrameContext.Provider value={frame}>
            {place === 'today' ? (
              <DueToday {...drill} />
            ) : (
              <div key={place} className="music-practice">
                {renderDrill(place, drill)}
              </div>
            )}
          </PracticeFrameContext.Provider>
        </div>
      </main>
    </div>
  );
}

/** One question at a time from whichever module is due, until nothing is. */
function DueToday(props: CommonDrillProps) {
  const only = MUSIC_MODULES.find((module) => module.title === props.topic)?.id;
  const [question, setQuestion] = useState<{
    skillId: string;
    moduleId: MusicModuleId;
    n: number;
  }>();
  const [done, setDone] = useState(false);
  // Someone new, or who asks to keep going, meets skills that are not due.
  const extra = useRef(false);
  const turn = useRef(0);

  const pick = useCallback(
    async (last?: string) => {
      const n = ++turn.current;
      const standings = await getSkillStandings();
      if (![...standings.values()].some((standing) => standing.recall > 0)) extra.current = true;
      const isDue = (id?: string) => standings.get(id ?? '')?.tone === 'due';
      const lastModule = MUSIC_SKILLS.find((skill) => skill.id === last)?.moduleId;
      let next = await selectNextDueSkill({ moduleId: only, excludeId: last });
      if (!isDue(next?.skillId) && last && isDue(last) && (!only || lastModule === only))
        next = { skillId: last, moduleId: lastModule!, isNew: false };
      if (n !== turn.current) return;
      if (next && (isDue(next.skillId) || extra.current)) {
        setQuestion({ ...next, n });
        setDone(false);
      } else setDone(true);
    },
    [only],
  );
  useEffect(() => {
    const current = turn;
    void pick();
    return () => void current.current++;
  }, [pick]);

  const more = () => {
    extra.current = true;
    void pick(question?.skillId);
  };
  useMusicShortcuts(
    (event) => {
      if (event.key === 'Escape') props.onExit();
      else if (event.key === 'Enter') more();
      else return;
      event.preventDefault();
    },
    { enabled: done && !props.modalOpen },
  );

  if (done)
    return (
      <>
        <div className="study-words">
          <h2 className="study-line">Done for today</h2>
        </div>
        <div className="music-again">
          <Button variant="secondary" size="lg" onClick={more}>
            Keep going
          </Button>
        </div>
      </>
    );
  if (!question) return null;
  return (
    <div key={question.n} className="music-practice">
      {renderDrill(question.moduleId, {
        ...props,
        topic: undefined,
        initialSkillId: question.skillId,
        onNext: () => void pick(question.skillId),
      })}
    </div>
  );
}

function ListBars() {
  return (
    <span className="list-bars" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

function Drawer(props: ComponentProps<typeof motion.div>) {
  const present = useIsPresent();
  return <motion.div {...props} inert={!present} aria-hidden={!present || undefined} />;
}

function PianoIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9 13v7M15 13v7" />
      <path d="M7.5 4h3v9h-3zM13.5 4h3v9h-3z" fill="currentColor" stroke="none" />
    </svg>
  );
}
