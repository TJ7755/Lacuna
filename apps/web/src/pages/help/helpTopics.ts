export const HELP_GROUPS = [
  'Getting started',
  'Studying',
  'Exams and progress',
  'Writing',
  'Other people',
  'Your data',
] as const;

export interface HelpTopic {
  id: string;
  group: (typeof HELP_GROUPS)[number];
  question: string;
  answer: string;
  keywords: string[];
  action?: { label: string; to: string };
}

export const helpTopics: readonly HelpTopic[] = [
  {
    id: 'choose-qualification',
    group: 'Getting started',
    question: 'How do I choose the right board and science qualification?',
    answer:
      'Match the qualification, exam board and code on your exam timetable. Combined Science covers biology, chemistry and physics together; GCSE and IGCSE are different. If you’re unsure, ask your teacher.',
    keywords: [
      'exam board',
      'combined',
      'separate',
      'biology',
      'GCSE',
      'IGCSE',
      'syllabus',
      'school',
      'teacher',
    ],
  },
  {
    id: 'create-course',
    group: 'Getting started',
    question: 'How do I create a course and lessons?',
    answer: 'Choose Add course beside your courses. Then open Lessons and choose Add.',
    keywords: ['new', 'subject', 'add', 'start'],
  },
  {
    id: 'add-content',
    group: 'Getting started',
    question: 'Where do I add notes and cards?',
    answer:
      'Open a lesson to write notes and add cards. The Cards tab holds every card in the course.',
    keywords: ['write', 'markdown', 'bulk', 'content'],
  },
  {
    id: 'course-model',
    group: 'Getting started',
    question: 'What are checkpoints and Card practice?',
    answer:
      'Card practice brings back cards from lessons you’ve studied. A checkpoint marks a test on part of the course. Add either from Lessons.',
    keywords: ['course', 'path', 'lessons', 'exam'],
  },
  {
    id: 'bars',
    group: 'Getting started',
    question: 'What do the bars mean?',
    answer:
      'Each bar is a card, and its height is your chance of remembering it. Coloured bars are due and bright ones are done.',
    keywords: ['chart', 'graph', 'colour', 'height', 'strip'],
    action: { label: 'Try a few cards', to: '/start' },
  },
  {
    id: 'study-modes',
    group: 'Studying',
    question: 'How do I start studying?',
    answer:
      'Choose a course and answer what comes up. Due cards and new lessons arrive in the best order.',
    keywords: ['begin', 'normal', 'session', 'review'],
  },
  {
    id: 'other-ways',
    group: 'Studying',
    question: 'Can I choose what to study?',
    answer:
      'On the Study page, press Study again for exam practice, earlier material or only due cards.',
    keywords: ['other ways', 'catch up', 'due only', 'exam practice', 'assessment'],
  },
  {
    id: 'how-to-study',
    group: 'Studying',
    question: 'How should I grade an answer?',
    answer:
      'Choose Again if you forgot, Hard if you struggled, Good if you remembered or Easy if it took no effort. You can use No and Yes instead.',
    keywords: [
      'correct',
      'incorrect',
      'manual',
      'reveal',
      'again',
      'hard',
      'good',
      'easy',
      'grade',
    ],
    action: { label: 'Study settings', to: '/settings#settings-study' },
  },
  {
    id: 'typed-answers',
    group: 'Studying',
    question: 'How are typed answers marked?',
    answer:
      'Your device checks spelling, numbers and exact matches. With AI marking on, other answers are sent away to be marked. You can change any mark.',
    keywords: ['jev', 'ai', 'typing', 'privacy', 'type'],
    action: { label: 'AI marking', to: '/settings#settings-jev' },
  },
  {
    id: 'simple-learn',
    group: 'Studying',
    question: 'How do I practise until everything is right?',
    answer:
      'On the Study page, press Study again and choose Practise until all correct. Cards you miss come back until you get them.',
    keywords: ['simple', 'learn', 'first', 'new', 'session'],
  },
  {
    id: 'card-actions',
    group: 'Studying',
    question: 'Can I edit, flag, bury, suspend or undo during a session?',
    answer: 'Yes. Open the menu while studying. Undo takes back your last grade.',
    keywords: ['mistake', 'session', 'remove', 'hide', 'wrong grade'],
  },
  {
    id: 'filtered-modes',
    group: 'Studying',
    question: 'How do I find due, new or flagged cards?',
    answer: 'Open Cards in a course and choose a filter. Search covers every course.',
    keywords: ['filters', 'only', 'leech', 'often missed', 'suspended', 'backlog'],
    action: { label: 'Search', to: '/search' },
  },
  {
    id: 'keyboard-shortcuts',
    group: 'Studying',
    question: 'How do I see or customise keyboard shortcuts?',
    answer: 'Press ? while studying to see them, or change them in Settings.',
    keywords: ['keys', 'bindings', 'keyboard', 'controls'],
    action: { label: 'Change shortcuts', to: '/settings#settings-shortcuts' },
  },
  {
    id: 'touch-gestures',
    group: 'Studying',
    question: 'How do I study with touch gestures?',
    answer: 'Tap to show the answer. Then swipe right for Yes or left for No.',
    keywords: ['swipe', 'tap', 'phone', 'touch', 'gestures'],
  },
  {
    id: 'pomodoro',
    group: 'Studying',
    question: 'How do I change the focus timer?',
    answer: 'Start it from the menu while studying. Set how long you work and rest in Settings.',
    keywords: ['pomodoro', 'focus', 'break', 'time', 'timer'],
    action: { label: 'Timer settings', to: '/settings#settings-pomodoro' },
  },
  {
    id: 'exam-date',
    group: 'Exams and progress',
    question: 'How do I set an exam date?',
    answer:
      'Open Settings in the course and choose Exams. Without a date, Lacuna spaces reviews steadily.',
    keywords: ['exam', 'date', 'assessment', 'deadline', 'time'],
  },
  {
    id: 'assessment-revision',
    group: 'Exams and progress',
    question: 'How do I revise before an exam?',
    answer:
      'On the Study page, press Study again and choose the exam. You can stop and carry on later.',
    keywords: ['assessment', 'exam', 'time', 'budget', 'checkpoint'],
  },
  {
    id: 'progress',
    group: 'Exams and progress',
    question: 'What does Progress show?',
    answer:
      'How likely you are to remember each card, on exam day if you’ve set one. Weakest practises the cards you’re most likely to forget.',
    keywords: ['progress', 'readiness', 'secured', 'marks', 'percentage', 'weak'],
    action: { label: 'Progress', to: '/analytics' },
  },
  {
    id: 'scheduling',
    group: 'Exams and progress',
    question: 'When does a card come back?',
    answer: 'Just before you’d forget it. Hard cards return sooner and easy ones later.',
    keywords: [
      'fsrs',
      'algorithm',
      'spaced',
      'repetition',
      'schedule',
      'due',
      'review',
      'interval',
    ],
  },
  {
    id: 'optimisation',
    group: 'Exams and progress',
    question: 'How do I optimise scheduling for me?',
    answer:
      'Turn on Show more details in Settings, then Optimise schedule. It learns from your past reviews.',
    keywords: ['optimise', 'weights', 'personal', 'fsrs', 'automatic'],
    action: { label: 'Course defaults', to: '/settings#settings-course-defaults' },
  },
  {
    id: 'card-types',
    group: 'Writing',
    question: 'Which card type should I use?',
    answer:
      'Front / back suits most facts and Reversed tests both directions. Cloze hides words in a sentence; Picture hides parts of an image.',
    keywords: [
      'basic',
      'reversed',
      'typing',
      'cloze',
      'audio',
      'diagram',
      'flashcards',
      'number',
      'working',
      'gap',
      'blank',
    ],
  },
  {
    id: 'occlusions',
    group: 'Writing',
    question: 'How do I make diagram cards?',
    answer: 'Add a Picture card and choose an image. Draw a box over each label to hide it.',
    keywords: ['image', 'picture', 'occlusion', 'labels', 'boxes'],
  },
  {
    id: 'sequences',
    group: 'Writing',
    question: 'How do I learn a list or the steps of something?',
    answer:
      'Add a Sequence card and write each item in order. Each one becomes the cue for the next.',
    keywords: ['ordered', 'steps', 'sequence', 'chunks', 'facts'],
  },
  {
    id: 'recitation',
    group: 'Writing',
    question: 'How do I learn a poem, speech or script?',
    answer:
      'Add a Sequence card and paste the text. You learn it line by line, then recite it from the top.',
    keywords: ['poem', 'poetry', 'script', 'speech', 'reciting', 'recite', 'by heart'],
  },
  {
    id: 'questions',
    group: 'Writing',
    question: 'Where do I practise exam-style questions?',
    answer: 'Open Questions in a course. Write your own with a mark scheme, or answer a set.',
    keywords: ['questions', 'problems', 'mark', 'practice', 'exam', 'paper'],
  },
  {
    id: 'leeches',
    group: 'Writing',
    question: 'How do I fix a card I keep failing?',
    answer:
      'Reword it, add a memory aid or split it into smaller facts. Each card should test one thing.',
    keywords: ['leech', 'wrong', 'difficult', 'forget', 'failing', 'often missed'],
  },
  {
    id: 'import-cards',
    group: 'Writing',
    question: 'How do I bring in cards from Anki, Quizlet or a spreadsheet?',
    answer: 'Choose Import, then open a file or paste one card per line.',
    keywords: ['import', 'csv', 'apkg', 'anki', 'quizlet', 'paste', 'text'],
    action: { label: 'Import', to: '/import' },
  },
  {
    id: 'share-course',
    group: 'Other people',
    question: 'How do I share a course?',
    answer: 'Share a link. The same link carries your updates, and your progress stays private.',
    keywords: ['send', 'publish', 'friend', 'update'],
    action: { label: 'Share', to: '/share' },
  },
  {
    id: 'share-diagram',
    group: 'Other people',
    question: 'How do I share a diagram with its image?',
    answer: 'Choose Share → Other ways → Course file. Share codes can’t carry images or audio.',
    keywords: ['sharing', 'picture', 'media', 'export', 'audio'],
    action: { label: 'Share', to: '/share' },
  },
  {
    id: 'join-class',
    group: 'Other people',
    question: 'How do I join my teacher’s class?',
    answer:
      'Enter the eight-character class code. You choose whether your teacher sees how you’re doing.',
    keywords: ['pupil', 'student', 'code', 'gaps', 'enrol'],
    action: { label: 'Join a class', to: '/?import=1&join=1' },
  },
  {
    id: 'where-kept',
    group: 'Your data',
    question: 'Where is my work kept?',
    answer:
      'On this device, in this browser. Clearing your browser’s data deletes it, so keep a backup.',
    keywords: ['storage', 'account', 'cloud', 'privacy', 'lost'],
  },
  {
    id: 'backups',
    group: 'Your data',
    question: 'How do I back up or restore my data?',
    answer:
      'Lacuna saves restore points for you. You can also keep copies in a folder or export everything.',
    keywords: ['backup', 'restore', 'recovery', 'export', 'save', 'deleted', 'recover'],
    action: { label: 'Backups', to: '/settings#settings-backups' },
  },
  {
    id: 'sync',
    group: 'Your data',
    question: 'How do I sync between devices?',
    answer: 'Pair them in Settings under Sync devices. Your work is encrypted before it leaves.',
    keywords: ['sync', 'synchronise', 'phone', 'computer', 'pair', 'two'],
    action: { label: 'Sync devices', to: '/settings#settings-sync' },
  },
  {
    id: 'move-data',
    group: 'Your data',
    question: 'How do I move a course to another device?',
    answer: 'Choose Share → Other ways → Course file, then import it on the other device.',
    keywords: ['transfer', 'import', 'export', 'move', 'device'],
    action: { label: 'Import', to: '/import' },
  },
  {
    id: 'offline',
    group: 'Your data',
    question: 'Does Lacuna work offline?',
    answer: 'Yes, once it has opened. Sharing, classes, syncing and AI marking need a connection.',
    keywords: ['internet', 'connection', 'wifi'],
  },
];

export const HELP_ALIASES: Readonly<Record<string, string>> = {
  tips: 'exam-date',
  'help-group-studying': 'study-modes',
  'help-group-shortcuts': 'keyboard-shortcuts',
  'help-group-content': 'card-types',
};
