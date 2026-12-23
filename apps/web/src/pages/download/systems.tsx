import type { ReactNode } from 'react';
import { LacunaIcon } from '../../components/ui/icons';

declare const __APP_VERSION__: string;

export type System = 'windows' | 'macos' | 'linux';
export const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.2.5';

const Tile = () => (
  <span className="download-tile">
    <LacunaIcon />
  </span>
);
const Folder = () => (
  <svg className="download-folder" viewBox="0 0 96 80" aria-hidden="true">
    <path d="M8 0h25q5 0 8 4l5 6h42q8 0 8 8v54q0 8-8 8H8q-8 0-8-8V8q0-8 8-8Z" />
  </svg>
);
const Press = ({ children }: { children: ReactNode }) => (
  <span className="download-press">{children}</span>
);
export interface Step {
  title: string;
  picture: ReactNode;
  says: string;
}
/** The words inside the pictures are the systems' own. */
export const SYSTEMS: Record<
  System,
  { name: string; file: string; needs: string; steps: [Step, Step]; also?: [string, string] }
> = {
  windows: {
    name: 'Windows',
    file: `Lacuna-Setup-${VERSION}.exe`,
    needs: '64-bit Windows',
    also: ['Portable version for school computers', `Lacuna-Portable-${VERSION}.exe`],
    steps: [
      {
        title: 'Windows protected your PC',
        picture: (
          <>
            <Tile />
            <Press>More info</Press>
          </>
        ),
        says: 'If Windows blocks it, choose More info',
      },
      {
        title: 'Windows protected your PC',
        picture: (
          <>
            <Tile />
            <Press>Run anyway</Press>
          </>
        ),
        says: 'Then choose Run anyway',
      },
    ],
  },
  macos: {
    name: 'Mac',
    file: `Lacuna-${VERSION}-arm64.dmg`,
    needs: 'Macs with Apple silicon',
    steps: [
      {
        title: 'Lacuna',
        picture: (
          <>
            <Tile />
            <i className="download-way" />
            <span className="download-drop">
              <Folder />
              Applications
            </span>
          </>
        ),
        says: 'Drag Lacuna to Applications',
      },
      {
        title: 'Privacy & Security',
        picture: (
          <>
            <Tile />
            <Press>Open Anyway</Press>
          </>
        ),
        says: 'If your Mac blocks it, choose Open Anyway',
      },
    ],
  },
  linux: {
    name: 'Linux',
    file: `Lacuna-${VERSION}.AppImage`,
    needs: '64-bit Linux',
    also: ['Debian and Ubuntu package', `lacuna_${VERSION}_amd64.deb`],
    steps: [
      {
        title: 'Permissions',
        picture: (
          <>
            <Tile />
            <span className="download-allow">
              Allow running as a program
              <i />
            </span>
          </>
        ),
        says: 'Allow the file to run',
      },
      {
        title: 'Files',
        picture: (
          <>
            <Tile />
            <Press>Open</Press>
          </>
        ),
        says: 'Open Lacuna',
      },
    ],
  },
};
/** The visitor's computer, or undefined on a phone, a tablet or anything else we cannot name. */
export function yourSystem(): System | undefined {
  const agent = navigator.userAgent;
  if (/android|iphone|ipad|ipod|mobile/i.test(agent)) return undefined;
  // iPadOS reports itself as desktop macOS; touch points are the only signal.
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return undefined;
  if (/windows/i.test(agent)) return 'windows';
  if (/macintosh|mac os x/i.test(agent)) return 'macos';
  if (/linux/i.test(agent)) return 'linux';
  return undefined;
}
