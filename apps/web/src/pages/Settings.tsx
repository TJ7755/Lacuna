import { PAGE_FRAME, PAGE_HEADER, PAGE_TITLE } from '../components/course/coursePageLayout';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { m as motion } from 'motion/react';
import { motionTransition } from '../components/ui/motion';
import { Select } from '../components/ui/Select';
import { useSidebarSettings } from '../state/sidebarSettings';
import { cn } from '../components/ui/cn';
import { NavItem } from '../components/layout/SidebarNavItem';
import {
  MoonIcon,
  ImageIcon,
  GridIcon,
  KeyboardIcon,
  BookIcon,
  CardsIcon,
  FolderIcon,
  SettingsIcon,
  EditIcon,
} from '../components/ui/icons';
import { ThemesSection } from './settings/ThemeChoices';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { AppearanceSection } from './settings/AppearanceSection';
import { BackupsSection } from './settings/BackupsSection';
import { DashboardSection } from './settings/DashboardSection';
import { DataLinksSection } from './settings/DataLinksSection';
import { DataPortabilitySection } from './settings/DataPortabilitySection';
import { InputModeSection } from './settings/InputModeSection';
import { InstallSection } from './settings/InstallSection';
import { McpSection } from './settings/McpSection';
import { PomodoroSection } from './settings/PomodoroSection';
import { ShortcutsSection } from './settings/ShortcutsSection';
import { SidebarSection } from './settings/SidebarSection';
import { CourseHeaderSection } from './settings/CourseHeaderSection';
import { CourseDefaultsSection, StudySection } from './settings/StudySection';
import { SyncSection } from './settings/SyncSection';
import { JevSection } from './settings/JevSection';
import { UsageAnalyticsSection } from './settings/UsageAnalyticsSection';
import { SettingsHeadingLevelProvider } from './settings/SettingsSectionHeading';
import { Rise } from '../components/analytics/Arrival';
import { feedbackFormId, FeedbackSection } from '../components/feedback/FeedbackSection';

declare const __APP_VERSION__: string;

function appVersion(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev';
}

const groups = [
  { id: 'display', label: 'Appearance', Icon: MoonIcon, anchors: ['settings-appearance'] },
  { id: 'themes', label: 'Themes', Icon: ImageIcon, anchors: ['settings-themes'] },
  {
    id: 'appearance',
    label: 'Layout',
    Icon: GridIcon,
    anchors: ['settings-sidebar', 'settings-dashboard', 'settings-course-header'],
  },
  {
    id: 'input',
    label: 'Input & shortcuts',
    Icon: KeyboardIcon,
    anchors: ['settings-input', 'settings-shortcuts'],
  },
  {
    id: 'study',
    label: 'Study behaviour',
    Icon: BookIcon,
    anchors: ['settings-study', 'settings-pomodoro'],
  },
  {
    id: 'course-defaults',
    label: 'Course defaults',
    Icon: CardsIcon,
    anchors: ['settings-course-defaults'],
  },
  {
    id: 'data',
    label: 'Your data',
    Icon: FolderIcon,
    anchors: [
      'settings-backups',
      'settings-data-links',
      'settings-sync',
      'settings-export',
      'settings-usage-analytics',
    ],
  },
  {
    id: 'integrations',
    label: 'Integrations',
    Icon: SettingsIcon,
    anchors: ['settings-install', 'settings-jev', 'settings-mcp'],
  },
  { id: 'feedback', label: 'Feedback', Icon: EditIcon, anchors: [] },
] as const;

function fragment(hash: string) {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return '';
  }
}

export function Settings() {
  const install = useInstallPrompt();
  const [motionSpeed] = useMotionSpeed();
  const [sidebar] = useSidebarSettings();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const frame = useRef<HTMLDivElement>(null);
  const target = fragment(hash);
  const available = groups.filter((group) => group.id !== 'feedback' || feedbackFormId());
  const selected =
    available.find(
      (group) =>
        target === 'settings-group-' + group.id ||
        group.anchors.some((anchor) => anchor === target),
    ) ?? groups[0];

  useEffect(() => {
    const section =
      selected.anchors.some((anchor) => anchor === target) && document.getElementById(target);
    (section || frame.current)?.scrollIntoView({ block: 'start' });
  }, [selected, target]);

  const panels = {
    display: <AppearanceSection />,
    themes: <ThemesSection />,
    appearance: (
      <>
        <SidebarSection />
        <DashboardSection />
        <CourseHeaderSection />
      </>
    ),
    input: (
      <>
        <InputModeSection />
        <ShortcutsSection />
      </>
    ),
    study: (
      <>
        <StudySection />
        <PomodoroSection />
      </>
    ),
    'course-defaults': <CourseDefaultsSection />,
    data: (
      <>
        <BackupsSection />
        <DataLinksSection />
        <SyncSection />
        <DataPortabilitySection motionMultiplier={speedMultiplier(motionSpeed)} />
        <UsageAnalyticsSection />
      </>
    ),
    integrations: (
      <>
        <InstallSection install={install} />
        <JevSection />
        {window.electronAPI?.isElectron && <McpSection />}
      </>
    ),
    feedback: <FeedbackSection />,
  };

  return (
    <div ref={frame} className={`${PAGE_FRAME} pb-12 @container`}>
      <Rise as="header" className={PAGE_HEADER}>
        <h1 className={PAGE_TITLE}>Settings</h1>
        <p className="text-sm tabular text-ink-faint">Version {appVersion()}</p>
      </Rise>
      <Rise
        index={1}
        className="grid items-start gap-6 @min-[740px]:grid-cols-[210px_minmax(0,1fr)] @min-[900px]:gap-10"
      >
        <nav
          aria-label="Settings sections"
          className={cn(
            'sticky top-6 hidden max-h-[calc(100dvh-3rem)] flex-col overflow-y-auto p-1 @min-[740px]:flex',
            !sidebar.compactMode && 'gap-0.5',
          )}
        >
          {available.map(({ id, Icon, label }) => (
            <NavItem
              key={id}
              label={label}
              to={'#settings-group-' + id}
              icon={<Icon />}
              collapsed={false}
              compact={sidebar.compactMode}
              active={selected.id === id}
              highlightGroup="settings"
            />
          ))}
        </nav>
        <Select
          aria-label="Settings section"
          value={selected.id}
          onChange={(event) => void navigate('#settings-group-' + event.target.value)}
          className="w-full font-semibold @min-[740px]:hidden"
        >
          {available.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Select>
        <div className="min-w-0 [&_section[id]]:scroll-mt-20">
          {available.map((group) => (
            <SettingsPanel key={group.id} active={group === selected} group={group}>
              {panels[group.id]}
            </SettingsPanel>
          ))}
        </div>
      </Rise>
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
  group: (typeof groups)[number];
  children: ReactNode;
}) {
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);

  return (
    <motion.div
      id={'settings-group-' + group.id}
      hidden={!active}
      initial={false}
      animate={{ opacity: active ? 1 : 0 }}
      transition={active ? motionTransition('feedback', multiplier) : { duration: 0 }}
    >
      {visited &&
        (group.id === 'display' || group.id === 'themes' ? (
          children
        ) : (
          <>
            <h2 className="sr-only">{group.label}</h2>
            <SettingsHeadingLevelProvider level={3}>{children}</SettingsHeadingLevelProvider>
          </>
        ))}
    </motion.div>
  );
}
