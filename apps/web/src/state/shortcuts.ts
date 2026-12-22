// The single source of truth for the keyboard shortcuts shown in the help overlay (?).
// The handlers live in the relevant components (AppShell, LearnMode); this registry only
// describes them so the cheatsheet can never drift out of date.

interface Shortcut {
  keys: string[];
  description: string;
}

export interface ShortcutGroup {
  title: string;
  shortcuts: Shortcut[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Anywhere',
    shortcuts: [
      { keys: ['Ctrl/Cmd', 'K'], description: 'Open quick search, even while typing' },
      { keys: ['/'], description: 'Open quick search' },
      { keys: ['?'], description: 'Show this help' },
      { keys: ['Ctrl/Cmd', ','], description: 'Open Settings (desktop app)' },
    ],
  },
  {
    title: 'Courses',
    shortcuts: [
      { keys: ['J'], description: 'Next course' },
      { keys: ['K'], description: 'Previous course' },
      { keys: ['S'], description: 'Study' },
      { keys: ['L'], description: 'Lessons' },
      { keys: ['Q'], description: 'Questions' },
      { keys: ['C'], description: 'Cards' },
      { keys: ['P'], description: 'Progress' },
      { keys: ['A'], description: 'Progress in every course' },
      { keys: ['+'], description: 'Add course' },
      { keys: [','], description: 'Settings' },
    ],
  },
  {
    title: 'Pages',
    shortcuts: [
      { keys: ['N'], description: 'New card (Cards page, lesson in edit mode)' },
      { keys: ['/'], description: 'Search cards (Cards page)' },
      { keys: ['Shift', 'F10'], description: 'Lesson actions (lesson or path row, edit mode)' },
      { keys: ['Alt', 'Up/Down'], description: 'Move a lesson (path, edit mode)' },
    ],
  },
  {
    title: 'Dialogs and editors',
    shortcuts: [
      { keys: ['Ctrl/Cmd', 'Enter'], description: 'Save or submit' },
      { keys: ['Enter'], description: 'Submit a single-line form' },
      { keys: ['Esc'], description: 'Cancel, close, or dismiss the latest notification' },
    ],
  },
  {
    title: 'Course merge',
    shortcuts: [
      { keys: ['Right / Enter'], description: 'Include the current item and move to the next one' },
      { keys: ['Left / S'], description: 'Skip the current item and move to the next one' },
      { keys: ['Up/Down'], description: 'Move between items in the current queue' },
    ],
  },
  {
    title: 'Studying',
    shortcuts: [
      { keys: ['Space'], description: 'Show the answer' },
      {
        keys: ['Hold Space'],
        description: 'Keep an automatic answer visible; release to continue',
      },
      { keys: ['Down'], description: 'Hide the answer' },
      { keys: ['Y'], description: 'Mark correct (silent mode)' },
      { keys: ['N'], description: 'Mark incorrect (silent mode)' },
      { keys: ['1'], description: 'Again (manual mode)' },
      { keys: ['2'], description: 'Hard (manual mode)' },
      { keys: ['3'], description: 'Good (manual mode)' },
      { keys: ['4'], description: 'Easy (manual mode)' },
      { keys: ['E'], description: 'Edit the current card' },
      { keys: ['F'], description: 'Toggle focus mode' },
      { keys: ['U'], description: 'Undo the last answer' },
    ],
  },
];
