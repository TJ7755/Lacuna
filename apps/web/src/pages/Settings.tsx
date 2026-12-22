import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { m as motion } from 'motion/react';
import { SlidingTabs } from '../components/course/SlidingTabs';
import { feedbackFormId, FeedbackSection } from '../components/feedback/FeedbackSection';
import { motionTransition } from '../components/ui/motion';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { AppearanceSection } from './settings/AppearanceSection';
import { BackupsSection } from './settings/BackupsSection';
import { DataLinksSection } from './settings/DataLinksSection';
import { DataPortabilitySection } from './settings/DataPortabilitySection';
import { ForecastRangeSection } from './settings/ForecastRangeSection';
import { InputModeSection } from './settings/InputModeSection';
import { InstallSection } from './settings/InstallSection';
import { JevSection } from './settings/JevSection';
import { McpSection } from './settings/McpSection';
import { PomodoroSection } from './settings/PomodoroSection';
import { SettingsHeadingLevelProvider } from './settings/SettingsSectionHeading';
import { ShortcutsSection } from './settings/ShortcutsSection';
import { SidebarSection } from './settings/SidebarSection';
import { CourseDefaultsSection, StudySection } from './settings/StudySection';
import { SyncSection } from './settings/SyncSection';
import { UsageAnalyticsSection } from './settings/UsageAnalyticsSection';
import { walkSettingRows } from './settings/walkSettingRows';
import '../components/course/coursePage.css';

declare const __APP_VERSION__: string;

function appVersion(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev';
}

/** `anchors` are the sections other pages link to; `was` keeps links to the old groups working. */
const groups = [
  {
    id: 'look',
    label: 'Look',
    anchors: ['settings-appearance', 'settings-themes', 'settings-sidebar', 'settings-dashboard'],
    was: ['display', 'themes', 'appearance'],
  },
  {
    id: 'studying',
    label: 'Studying',
    anchors: ['settings-study', 'settings-pomodoro', 'settings-course-defaults'],
    was: ['study', 'course-defaults'],
  },
  {
    id: 'data',
    label: 'Data',
    anchors: [
      'settings-backups',
      'settings-data-links',
      'settings-sync',
      'settings-export',
      'settings-usage-analytics',
    ],
    was: [],
  },
  {
    id: 'connections',
    label: 'Connections',
    anchors: ['settings-jev', 'settings-mcp', 'settings-install'],
    was: ['integrations', 'feedback'],
  },
  {
    id: 'keys',
    label: 'Keys',
    anchors: ['settings-input', 'settings-shortcuts'],
    was: ['input'],
  },
] as const;

type Group = (typeof groups)[number];

function fragment(hash: string) {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return '';
  }
}

function holds(group: Group, target: string) {
  return (
    [group.id, ...group.was].some((id) => target === 'settings-group-' + id) ||
    group.anchors.some((anchor) => anchor === target)
  );
}

export function Settings() {
  const install = useInstallPrompt();
  const [motionSpeed] = useMotionSpeed();
  const { hash } = useLocation();
  const frame = useRef<HTMLDivElement>(null);
  const target = fragment(hash);
  const selected = groups.find((group) => holds(group, target)) ?? groups[0];

  useEffect(() => {
    const section =
      selected.anchors.some((anchor) => anchor === target) && document.getElementById(target);
    (section || frame.current)?.scrollIntoView({ block: 'start' });
  }, [selected, target]);

  const panels: Record<Group['id'], ReactNode> = {
    look: (
      <>
        <AppearanceSection />
        <SidebarSection />
        <ForecastRangeSection />
      </>
    ),
    studying: (
      <>
        <StudySection />
        <PomodoroSection />
        <CourseDefaultsSection />
      </>
    ),
    data: (
      <BackupsSection>
        <DataLinksSection />
        <SyncSection />
        <DataPortabilitySection motionMultiplier={speedMultiplier(motionSpeed)} />
        <UsageAnalyticsSection />
      </BackupsSection>
    ),
    connections: (
      <>
        <JevSection />
        {window.electronAPI?.isElectron && <McpSection />}
        <InstallSection install={install} version={appVersion()} />
        {feedbackFormId() && <FeedbackSection />}
      </>
    ),
    keys: (
      <>
        <InputModeSection />
        <ShortcutsSection />
      </>
    ),
  };

  return (
    <div
      ref={frame}
      className="course-column course-body settings-page"
      onKeyDownCapture={walkSettingRows}
    >
      <header className="course-head">
        <h1>Settings</h1>
        <SlidingTabs
          label="Settings sections"
          tabs={groups.map(({ id, label }) => ({ label, to: '#settings-group-' + id }))}
          activeIndex={groups.indexOf(selected)}
        />
      </header>
      {groups.map((group) => (
        <SettingsPanel key={group.id} active={group === selected} group={group}>
          {panels[group.id]}
        </SettingsPanel>
      ))}
    </div>
  );
}

// Defer expensive reads until first visit, then keep drafts and pending operations alive.
function SettingsPanel({
  active,
  group,
  children,
}: {
  active: boolean;
  group: Group;
  children: ReactNode;
}) {
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);

  return (
    <motion.div
      id={'settings-group-' + group.id}
      className="settings-panel"
      hidden={!active}
      initial={false}
      animate={{ opacity: active ? 1 : 0 }}
      transition={active ? motionTransition('feedback', multiplier) : { duration: 0 }}
    >
      {visited && (
        <>
          <h2 className="sr-only">{group.label}</h2>
          <SettingsHeadingLevelProvider level={3}>{children}</SettingsHeadingLevelProvider>
        </>
      )}
    </motion.div>
  );
}
