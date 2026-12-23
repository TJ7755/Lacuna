import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Download } from './Download';

const { releaseVersion } = vi.hoisted(() => {
  const releaseVersion = '9.8.7';
  vi.stubGlobal('__APP_VERSION__', releaseVersion);
  return { releaseVersion };
});
const releaseBase = `https://github.com/TJ7755/Lacuna/releases/download/v${releaseVersion}`;

vi.mock('../state/motionSpeed', () => ({
  useMotionSpeed: () => ['normal'],
  speedMultiplier: () => 0,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const AGENTS = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  linux: 'Mozilla/5.0 (X11; Linux x86_64)',
};
const visit = (userAgent: string, platform = '', maxTouchPoints = 0) => {
  vi.stubGlobal('navigator', { userAgent, platform, maxTouchPoints });
  // The windows are only drawn once the page knows how wide they can be.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  render(<Download />);
};

describe('the download page', () => {
  it.each([
    [AGENTS.windows, 'Windows', `Lacuna-Setup-${releaseVersion}.exe`, '64-bit Windows'],
    [AGENTS.mac, 'Mac', `Lacuna-${releaseVersion}-arm64.dmg`, 'Macs with Apple silicon'],
    [AGENTS.linux, 'Linux', `Lacuna-${releaseVersion}.AppImage`, '64-bit Linux'],
  ])('offers the right file for %s', (agent, name, file, needs) => {
    visit(agent);
    expect(screen.getByRole('radio', { name })).toBeChecked();
    expect(screen.getByRole('link', { name: `Download for ${name}` })).toHaveAttribute(
      'href',
      `${releaseBase}/${file}`,
    );
    expect(
      screen.getByText(`Works offline. Version ${releaseVersion} for ${needs}`),
    ).toBeInTheDocument();
  });

  it.each([
    ['Mozilla/5.0 (Linux; Android 15)', '', 5],
    ['iPhone; CPU iPhone OS 18_0 like Mac OS X Mobile', '', 5],
    [AGENTS.mac, 'MacIntel', 5],
  ])('sends %s on %s to the browser app', (agent, platform, touch) => {
    visit(agent, platform, touch);
    expect(screen.queryByRole('link', { name: /^Download for/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in browser' })).toHaveAttribute('href', '#/');
  });

  it('changes the file, the other package and the steps with the computer', () => {
    visit(AGENTS.windows);
    expect(
      screen.getByRole('link', { name: 'Portable version for school computers' }),
    ).toHaveAttribute('href', `${releaseBase}/Lacuna-Portable-${releaseVersion}.exe`);
    expect(screen.getByText('Then choose Run anyway')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Linux' }));
    expect(screen.getByRole('link', { name: 'Debian and Ubuntu package' })).toHaveAttribute(
      'href',
      `${releaseBase}/lacuna_${releaseVersion}_amd64.deb`,
    );
    expect(screen.getByText('Allow the file to run')).toBeInTheDocument();
    expect(screen.queryByText('Then choose Run anyway')).not.toBeInTheDocument();
  });

  it('shows how to open it on request, and once a download starts', () => {
    visit(AGENTS.mac);
    const help = screen.getByRole('button', { name: 'How to open it' });
    expect(help).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(help);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'How to open it' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Download for Mac' }));
    expect(screen.getByRole('button', { name: 'Back' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('links to the release files and checksums', () => {
    visit(AGENTS.windows);
    expect(screen.getByRole('link', { name: 'Release files and checksums' })).toHaveAttribute(
      'href',
      `https://github.com/TJ7755/Lacuna/releases/tag/v${releaseVersion}`,
    );
  });
});
