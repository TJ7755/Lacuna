import { useEffect, useState } from 'react';

const MUSIC_MODULE_LABELS: Record<string, string> = {
  'note-reading': 'Note Reading',
  'key-signatures': 'Key Signatures',
  intervals: 'Intervals',
  chords: 'Chords',
  transposition: 'Transposition',
  cadences: 'Cadences',
  dictation: 'Dictation',
  terms: 'Music terminology',
  orchestral: 'Orchestral Instruments',
  world: 'World Music Instruments',
};

function routeLabel(pathname: string): string {
  const pages: Record<string, string> = {
    '/': 'Today',
    '/settings': 'Settings',
    '/search': 'Search',
    '/share': 'Share',
    '/teach': 'Gaps',
    '/import': 'Import',
    '/analytics': 'Progress',
    '/archived': 'Archived courses',
    '/help': 'Help',
    '/welcome': 'Welcome',
    '/start': 'Get started',
    '/landing': 'Welcome',
    '/download': 'Download',
    '/privacy': 'Privacy',
    '/terms': 'Terms',
  };
  if (pages[pathname]) return pages[pathname];

  const segments = pathname.split('/').filter(Boolean);
  if (segments[0] === 'lesson' && segments[2] === 'learn') return 'Learn lesson';
  if (segments[0] === 's') return 'Shared course';
  if (segments[0] === 'gaps' && segments.length === 2) return 'Gaps';
  if (segments[0] === 'music' && segments.length <= 2) {
    return (segments[1] && MUSIC_MODULE_LABELS[segments[1]]) || 'Music';
  }
  if (segments[0] !== 'course') return 'Page not found';

  const section = segments[2];
  if (!section) return 'Course path';
  if (section === 'study') return 'Study course';
  if (section === 'learn') return 'Practise course';
  if (section === 'lesson') {
    if (segments.at(-1) === 'cards') return 'Lesson cards';
    return segments.includes('cards') ? 'Edit card' : 'Lesson';
  }
  if (section === 'cards') return segments.length > 3 ? 'Edit card' : 'Cards';
  if (section === 'question-sets')
    return segments[4] === 'edit'
      ? 'Edit question set'
      : segments[4] === 'attempts'
        ? 'Question set practice'
        : 'Question set';
  if (section === 'questions') {
    if (segments[3] === 'learn') return 'Practise questions';
    return segments.length > 3 ? 'Edit question' : 'Questions';
  }
  const coursePages: Record<string, string> = {
    settings: 'Course settings',
    analytics: 'Course analytics',
    updates: 'Course updates',
    merge: 'Merge courses',
    sequence: 'Edit sequence',
    occlusion: 'Edit occlusion',
  };
  return coursePages[section] ?? 'Page not found';
}

export default function RouteAnnouncement({ pathname }: { pathname: string }) {
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    const label = routeLabel(pathname);
    document.title = `${label} – Lacuna`;
    setAnnouncement('');
    const timeout = window.setTimeout(() => setAnnouncement(label), 0);
    return () => window.clearTimeout(timeout);
  }, [pathname]);

  return (
    <div className="sr-only" role="status" aria-atomic="true">
      {announcement}
    </div>
  );
}
