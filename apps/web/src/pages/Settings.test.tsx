import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { domAnimation, LazyMotion } from 'motion/react';
import { Settings } from './Settings';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { backupFolderName } from '../db/backupFolder';

const setStartInFocusMode = vi.fn();
const setCourseCardMetric = vi.fn();
const setMotionSpeed = vi.fn();
const scrollIntoView = vi.fn();

vi.mock('../state/focusModePreference', () => ({
  useStartInFocusMode: () => [false, setStartInFocusMode],
}));

vi.mock('../state/motionSpeed', () => ({
  useMotionSpeed: () => ['fast', setMotionSpeed],
  speedMultiplier: () => 0,
}));

vi.mock('../state/ThemeContext', () => ({
  useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: vi.fn() }),
}));

vi.mock('../state/AccentContext', () => ({
  ACCENTS: [],
  useAccent: () => ({ accent: 'amber', setAccent: vi.fn() }),
}));

vi.mock('../state/FontScaleContext', () => ({
  FONT_SCALE_STEPS: [],
  useFontScale: () => ({ scale: 1, setScale: vi.fn() }),
}));

vi.mock('../state/useData', () => ({ useBackups: () => [] }));
vi.mock('../db/mutationStamp', () => ({ readSyncState: () => new Promise(() => {}) }));
vi.mock('../components/ui/Toast', () => ({ useToast: () => ({ notify: vi.fn() }) }));
vi.mock('../components/import/UnifiedExportPanel', () => ({ UnifiedExportPanel: () => null }));
vi.mock('../state/gradingMode', () => ({ useGradingMode: () => ['silent', vi.fn()] }));
vi.mock('../state/optimiseSetting', () => ({ useAutoOptimiseDefault: () => [true, vi.fn()] }));
vi.mock('../state/practiceDefaults', () => ({
  usePracticeDefaults: () => [
    {
      autoPractice: true,
      practiceThresholdMinutesFar: 30,
      practiceThresholdMinutesNear: 15,
      practiceUrgentWindowDays: 7,
      practiceMaxGap: 5,
    },
    vi.fn(),
  ],
}));
vi.mock('../state/dashboardSort', () => ({ useDashboardSort: () => ['recent', vi.fn()] }));
vi.mock('../state/courseCardDetail', () => ({
  useCourseCardDetail: () => [{ nextDue: true, breakdown: true, activity: true }, vi.fn()],
}));
vi.mock('../state/courseCardMetric', () => ({
  useCourseCardMetric: () => ['curriculum', setCourseCardMetric],
}));
vi.mock('../state/inputMode', () => ({
  useInputMode: () => ['auto', vi.fn()],
  useIsTouchMode: () => false,
}));
vi.mock('../state/sidebarSettings', () => ({
  FOOTER_NAV: new Set(['share', 'settings', 'help', 'music']),
  DEFAULT_NAV_ITEMS: [],
  useSidebarSettings: () => [
    {
      showDueCounts: true,
      compactMode: false,
      navItems: [
        { id: 'dashboard', label: 'Dashboard', visible: true },
        { id: 'search', label: 'Search', visible: true },
      ],
    },
    vi.fn(),
  ],
}));
vi.mock('../state/finalExamLifecycle', () => ({
  useAfterFinalExamPolicy: () => ['ask', vi.fn()],
}));
vi.mock('../state/shortcutBindings', () => ({
  ACTION_LABELS: {},
  formatBinding: vi.fn(),
  useShortcutBindings: () => ({ bindings: {}, setBinding: vi.fn(), reset: vi.fn() }),
}));
vi.mock('../db/backups', () => ({
  deleteBackup: vi.fn(),
  restoreBackup: vi.fn(),
  takeAutoBackup: vi.fn(),
}));
vi.mock('../db/backupFolder', () => ({
  backupFolderName: vi.fn(() => new Promise(() => {})),
  chooseBackupFolder: vi.fn(),
  clearBackupFolder: vi.fn(),
  folderMirrorSupported: () => false,
}));
vi.mock('../db/persistence', () => ({
  checkPersistentStorage: () => new Promise(() => {}),
  requestPersistentStorage: vi.fn(),
}));

class MockIntersectionObserver {
  observe() {}
  disconnect() {}
}

Object.defineProperty(globalThis, 'IntersectionObserver', {
  configurable: true,
  value: MockIntersectionObserver,
});

Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
  configurable: true,
  value: scrollIntoView,
});

function renderSettings(hash = '') {
  const router = createMemoryRouter([{ path: '/settings', element: <Settings /> }], {
    initialEntries: ['/settings' + hash],
  });
  return {
    ...render(
      <LazyMotion features={domAnimation}>
        <RouterProvider router={router} />
      </LazyMotion>,
    ),
    router,
  };
}

async function openSection(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('link', { name }));
  });
}

describe('Settings', () => {
  beforeEach(() => {
    vi.stubGlobal('__APP_VERSION__', '0.2.8');
    setStartInFocusMode.mockClear();
    setCourseCardMetric.mockClear();
    setMotionSpeed.mockClear();
    scrollIntoView.mockClear();
    vi.mocked(backupFolderName).mockClear();
    window.location.hash = '';
    localStorage.clear();
  });

  it('updates the default Focus Mode preference', async () => {
    renderSettings();
    await openSection('Study behaviour');

    fireEvent.click(screen.getByRole('switch', { name: 'Start Learn sessions in focus mode' }));

    expect(setStartInFocusMode).toHaveBeenCalledWith(true);
  });

  it('persists the global answer input preference', async () => {
    const view = renderSettings();
    await openSection('Study behaviour');
    expect(screen.getByRole('radio', { name: 'As the course suggests' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Typing where possible' }));
    expect(localStorage.getItem('lacuna.answerInput')).toBe('type');
    view.unmount();
    renderSettings();
    await openSection('Study behaviour');
    expect(screen.getByRole('radio', { name: 'Typing where possible' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Revealing' }));
    expect(localStorage.getItem('lacuna.answerInput')).toBe('reveal');
    fireEvent.click(screen.getByRole('radio', { name: 'As the course suggests' }));
    expect(localStorage.getItem('lacuna.answerInput')).toBe('course');
  });

  it('selects the course card progress metric', async () => {
    renderSettings();
    await openSection('Layout');

    expect(screen.getByRole('button', { name: 'Course progress' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: "Today's workload" }));

    expect(setCourseCardMetric).toHaveBeenCalledWith('today');
  });

  it('presents animation speed as three explicit choices', () => {
    renderSettings();

    const group = screen.getByRole('radiogroup', { name: 'Animation speed' });
    const choices = Array.from(group.querySelectorAll('[role="radio"]'));
    expect(choices).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Fast' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('radio', { name: 'Slow' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Normal' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fast' }));

    expect(setMotionSpeed.mock.calls).toEqual([['slow'], ['normal'], ['fast']]);
  });

  it('supports standard keyboard navigation for animation speed', () => {
    renderSettings();

    const fast = screen.getByRole('radio', { name: 'Fast' });
    fireEvent.keyDown(fast, { key: 'ArrowLeft' });
    expect(setMotionSpeed).toHaveBeenLastCalledWith('normal');
    expect(screen.getByRole('radio', { name: 'Normal' })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole('radio', { name: 'Normal' }), { key: 'Home' });
    expect(setMotionSpeed).toHaveBeenLastCalledWith('slow');
    expect(screen.getByRole('radio', { name: 'Slow' })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole('radio', { name: 'Slow' }), { key: 'End' });
    expect(setMotionSpeed).toHaveBeenLastCalledWith('fast');
    expect(fast).toHaveFocus();
  });

  it('keeps the controls accessible under their respective sections', async () => {
    renderSettings();
    await openSection('Layout');
    for (const name of [
      'Show course hover details',
      'Compact mode',
      'Show Dashboard',
      'Show Search entry',
    ]) {
      expect(screen.getByRole('switch', { name })).toBeInTheDocument();
    }
    expect(
      screen.getByRole('heading', { level: 4, name: 'Course progress metric' }),
    ).toBeInTheDocument();
    await openSection('Study behaviour');
    expect(screen.queryByRole('switch', { name: 'Compact mode' })).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Manual four-point grading' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Auto-start breaks' })).toBeInTheDocument();
    expect(
      screen.getByRole('spinbutton', { name: 'Focus duration, in minutes' }),
    ).toBeInTheDocument();
    await openSection('Course defaults');
    expect(screen.getByRole('radiogroup', { name: 'After the final exam' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Ask me/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Auto-insert practice nodes' })).toBeInTheDocument();
  });

  it('separates the theme gallery from appearance and follows browser history', async () => {
    const { router } = renderSettings();
    expect(screen.getByRole('heading', { level: 2, name: 'Appearance' })).toBeVisible();
    expect(screen.queryByRole('radiogroup', { name: 'Themes' })).toBeNull();
    await openSection('Themes');
    await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Themes' })).toBeVisible());
    expect(screen.getAllByRole('link', { current: 'page' })).toEqual([
      screen.getByRole('link', { name: 'Themes' }),
    ]);
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() =>
      expect(screen.getByRole('radiogroup', { name: 'Animation speed' })).toBeVisible(),
    );
    expect(screen.queryByRole('radiogroup', { name: 'Themes' })).toBeNull();
  });

  it('defers backup reads until Your data is opened and retains them on closing', async () => {
    renderSettings();
    expect(backupFolderName).not.toHaveBeenCalled();

    await openSection('Your data');
    expect(backupFolderName).toHaveBeenCalledTimes(1);
    await openSection('Appearance');
    await openSection('Your data');
    expect(backupFolderName).toHaveBeenCalledTimes(1);
  });

  it('captures an install prompt before Integrations is first opened', async () => {
    renderSettings();
    const prompt = vi.fn().mockResolvedValue(undefined);
    fireEvent(
      window,
      Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt,
        userChoice: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
      }),
    );
    await openSection('Integrations');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText('Lacuna is installed on this device and can be used offline.'),
    ).toBeInTheDocument();
  });

  it('retains unfinished input while hiding inactive sections', async () => {
    renderSettings('#settings-pomodoro');
    const draft = screen.getByRole('spinbutton', { name: 'Focus duration, in minutes' });
    fireEvent.change(draft, { target: { value: '37' } });
    await openSection('Appearance');
    expect(screen.queryByRole('spinbutton')).toBeNull();
    await openSection('Study behaviour');
    expect(screen.getByRole('spinbutton', { name: 'Focus duration, in minutes' })).toBe(draft);
    expect(draft).toHaveValue(37);
  });

  it('reveals routed child sections on initial load and subsequent navigation', async () => {
    const { router } = renderSettings('#settings-export');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(scrollIntoView.mock.instances[0]).toBe(document.getElementById('settings-export'));
    expect(screen.getByRole('link', { name: 'Your data' })).toHaveAttribute('aria-current', 'page');
    expect(
      screen.getByRole('heading', { level: 3, name: 'Full backup and recovery' }),
    ).toBeVisible();
    await act(async () => {
      await router.navigate('/settings#settings-shortcuts');
    });
    expect(screen.getByRole('link', { name: 'Input & shortcuts' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(scrollIntoView.mock.instances.at(-1)).toBe(
      document.getElementById('settings-shortcuts'),
    );
  });

  it('keeps global scheduler internals closed behind deliberate disclosures', async () => {
    renderSettings();
    await openSection('Course defaults');

    const scheduling = screen.getByText('Advanced scheduling').closest('button');
    const practiceTiming = screen.getByText('Advanced practice timing').closest('button');

    expect(scheduling).toHaveAttribute('aria-expanded', 'false');
    expect(practiceTiming).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.getByRole('switch', { name: 'Optimise scheduling', hidden: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('spinbutton', { name: 'Backlog before revision period', hidden: true }),
    ).toBeInTheDocument();
  });
});
