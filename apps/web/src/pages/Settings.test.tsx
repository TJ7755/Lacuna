import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { domAnimation, LazyMotion } from 'motion/react';
import { Settings } from './Settings';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { backupFolderName } from '../db/backupFolder';

const setStartInFocusMode = vi.fn();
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
  useTheme: () => ({
    theme: 'dark',
    resolvedTheme: 'dark',
    setTheme: vi.fn(),
    palette: 'lacuna',
    setPalette: vi.fn(),
  }),
}));

vi.mock('../state/AccentContext', () => ({
  ACCENTS: [],
  useAccent: () => ({ accent: 'amber', accentOverride: null, setAccent: vi.fn() }),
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
vi.mock('../state/inputMode', () => ({
  useInputMode: () => ['auto', vi.fn()],
  useIsTouchMode: () => false,
}));
vi.mock('../state/finalExamLifecycle', () => ({
  useAfterFinalExamPolicy: () => ['ask', vi.fn()],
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
    setMotionSpeed.mockClear();
    scrollIntoView.mockClear();
    vi.mocked(backupFolderName).mockClear();
    window.location.hash = '';
    localStorage.clear();
  });

  it('updates the default Focus Mode preference', async () => {
    renderSettings();
    await openSection('Studying');

    fireEvent.click(screen.getByRole('switch', { name: 'Hide course list' }));

    expect(setStartInFocusMode).toHaveBeenCalledWith(true);
  });

  it('persists the global answer input preference', async () => {
    const view = renderSettings();
    await openSection('Studying');
    expect(screen.getByRole('radio', { name: 'Card’s setting' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Typing' }));
    expect(localStorage.getItem('lacuna.answerInput')).toBe('type');
    view.unmount();
    renderSettings();
    await openSection('Studying');
    expect(screen.getByRole('radio', { name: 'Typing' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Revealing' }));
    expect(localStorage.getItem('lacuna.answerInput')).toBe('reveal');
    fireEvent.click(screen.getByRole('radio', { name: 'Card’s setting' }));
    expect(localStorage.getItem('lacuna.answerInput')).toBe('course');
  });

  it('presents animation speed as three explicit choices', () => {
    renderSettings();

    const group = screen.getByRole('radiogroup', { name: 'Motion' });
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

  it('keeps each tab to its own settings and follows browser history', async () => {
    const { router } = renderSettings();
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeVisible();
    await openSection('Studying');
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Grade with' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Focus' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Ask me' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Practice between lessons' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { current: 'page' })).toEqual([
      screen.getByRole('link', { name: 'Studying' }),
    ]);
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeVisible());
    expect(screen.queryByRole('radiogroup', { name: 'Grade with' })).not.toBeInTheDocument();
  });

  it.each([
    ['settings-group-themes', 'Look'],
    ['settings-group-course-defaults', 'Studying'],
    ['settings-group-integrations', 'Connections'],
    ['settings-jev', 'Connections'],
    ['settings-pomodoro', 'Studying'],
  ])('still opens an older link to %s', (hash, tab) => {
    renderSettings('#' + hash);
    expect(screen.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
  });

  it('defers backup reads until Data is opened and retains them on closing', async () => {
    renderSettings();
    expect(backupFolderName).not.toHaveBeenCalled();

    await openSection('Data');
    expect(backupFolderName).toHaveBeenCalledTimes(1);
    await openSection('Look');
    await openSection('Data');
    expect(backupFolderName).toHaveBeenCalledTimes(1);
  });

  it('captures an install prompt before Connections is first opened', async () => {
    renderSettings();
    const prompt = vi.fn().mockResolvedValue(undefined);
    fireEvent(
      window,
      Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt,
        userChoice: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
      }),
    );
    await openSection('Connections');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Installed and available offline')).toBeInTheDocument();
  });

  it('retains unfinished input while hiding inactive sections', async () => {
    renderSettings('#settings-course-defaults');
    fireEvent.click(screen.getByRole('button', { name: 'Scheduling' }));
    const draft = screen.getByRole('spinbutton', { name: 'Longest gap' });
    fireEvent.change(draft, { target: { value: '37' } });
    await openSection('Look');
    expect(screen.queryByRole('spinbutton')).toBeNull();
    await openSection('Studying');
    expect(screen.getByRole('spinbutton', { name: 'Longest gap' })).toBe(draft);
    expect(draft).toHaveValue(37);
  });

  it('reveals routed child sections on initial load and subsequent navigation', async () => {
    const { router } = renderSettings('#settings-export');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(scrollIntoView.mock.instances[0]).toBe(document.getElementById('settings-export'));
    expect(screen.getByRole('link', { name: 'Data' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 3, name: 'Export and recovery' })).toBeVisible();
    await act(async () => {
      await router.navigate('/settings#settings-shortcuts');
    });
    expect(screen.getByRole('link', { name: 'Keys' })).toHaveAttribute('aria-current', 'page');
    expect(scrollIntoView.mock.instances.at(-1)).toBe(
      document.getElementById('settings-shortcuts'),
    );
  });

  it('keeps scheduler internals closed until asked for', () => {
    renderSettings('#settings-course-defaults');
    const scheduling = screen.getByRole('button', { name: 'Scheduling' });
    expect(scheduling).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('switch', { name: 'Optimise schedule' })).not.toBeInTheDocument();
    fireEvent.click(scheduling);
    expect(screen.getByRole('switch', { name: 'Optimise schedule' })).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Backlog before revision' })).toBeInTheDocument();
  });

  it('walks the rows with the up and down keys', () => {
    renderSettings('#settings-study');
    const first = screen.getByRole('radio', { name: 'Card’s setting' });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    const second = screen.getByRole('radiogroup', { name: 'Typed answers' });
    expect(second).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(first).toHaveFocus();
  });
});
