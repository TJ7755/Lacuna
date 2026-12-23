export const sources = {
  folders: {
    label: 'Folders',
    url: 'https://help.quizlet.com/hc/en-ca/articles/360030986151-Organizing-study-content-with-folders',
  },
  repetition: {
    label: 'Spaced repetition',
    url: 'https://help.quizlet.com/hc/en-au/articles/48324742264077-Studying-with-Spaced-Repetition',
  },
  learn: {
    label: 'Learn',
    url: 'https://help.quizlet.com/hc/en-au/articles/360030986971-Studying-with-Learn',
  },
  modes: {
    label: 'Study modes',
    url: 'https://help.quizlet.com/hc/en-au/articles/360030841732-Studying-on-Quizlet',
  },
  offline: {
    label: 'Offline study',
    url: 'https://help.quizlet.com/hc/en-us/articles/360030565412-Studying-offline-with-Quizlet-mobile-apps',
  },
  plans: {
    label: 'Subscriptions',
    url: 'https://help.quizlet.com/hc/en-au/articles/360041181691-Subscribing-to-Quizlet',
  },
  export: {
    label: 'Exporting sets',
    url: 'https://help.quizlet.com/hc/en-us/articles/360034345672-Exporting-your-sets',
  },
} as const;
type SourceKey = keyof typeof sources;
export type Category = 'Everything' | 'Learning' | 'Access' | 'Moving over';
export const comparisonRows: {
  feature: string;
  category: Category;
  lacuna: string;
  quizlet: string;
  note: string;
  source: SourceKey;
}[] = [
  {
    feature: 'Spaced repetition',
    category: 'Learning',
    lacuna: 'FSRS-7 scheduled reviews',
    quizlet: 'Recall-based scheduling on the web',
    note: 'Both schedule reviews. Lacuna can also plan around your exam.',
    source: 'repetition',
  },
  {
    feature: 'Study direction',
    category: 'Learning',
    lacuna: 'Exam dates or steady retention',
    quizlet: 'Personalised paths in Learn',
    note: 'Lacuna lets you revise with or without an exam date.',
    source: 'learn',
  },
  {
    feature: 'Organising material',
    category: 'Learning',
    lacuna: 'Courses, lessons, notes and cards',
    quizlet: 'Sets and Study Guides in folders',
    note: 'Lacuna keeps notes and cards in the same course.',
    source: 'folders',
  },
  {
    feature: 'Recall formats',
    category: 'Learning',
    lacuna: 'Basic, reversed, cloze, sequences, occlusion',
    quizlet: 'Term/definition and diagram sets',
    note: 'Both let you type answers. Quizlet includes this in Learn.',
    source: 'modes',
  },
  {
    feature: 'Application practice',
    category: 'Learning',
    lacuna: 'Questions with separate progress',
    quizlet: 'Test and AI Practice Tests',
    note: 'Lacuna has fixed questions and generated variations with worked explanations. Quizlet creates Practice Tests from uploads or sets.',
    source: 'modes',
  },
  {
    feature: 'Classroom activities',
    category: 'Learning',
    lacuna: 'Share a course for individual study',
    quizlet: 'Live, Match and other games',
    note: 'Quizlet offers live classroom games. Lacuna focuses on individual practice.',
    source: 'modes',
  },
  {
    feature: 'Getting started',
    category: 'Access',
    lacuna: 'No account needed',
    quizlet: 'Account for Learn',
    note: 'Lacuna stores your work on your device. Back it up before clearing browser data.',
    source: 'learn',
  },
  {
    feature: 'Core study access',
    category: 'Access',
    lacuna: 'Free, no subscription',
    quizlet: 'Free tier and paid subscriptions',
    note: 'Jev is optional. Check Quizlet’s plans for features and limits.',
    source: 'plans',
  },
  {
    feature: 'Offline study',
    category: 'Access',
    lacuna: 'Browser and desktop',
    quizlet: 'iOS and Android apps',
    note: 'Download the app and study material first. Online videos, AI marking, sharing and sync need internet access.',
    source: 'offline',
  },
  {
    feature: 'Ready-made material',
    category: 'Access',
    lacuna: 'Free GCSE and IGCSE courses',
    quizlet: 'Searchable public sets and solutions',
    note: 'Lacuna’s Library has free GCSE and IGCSE courses. It has no public user-made sets or textbook solutions.',
    source: 'modes',
  },
  {
    feature: 'Bringing your sets',
    category: 'Moving over',
    lacuna: 'Paste or upload text and spreadsheets',
    quizlet: 'Export your own terms and definitions',
    note: 'Export your own sets from Quizlet’s website. Only text transfers. Copied sets are excluded and accounts don’t sync.',
    source: 'export',
  },
  {
    feature: 'Review history',
    category: 'Moving over',
    lacuna: 'New schedule for imported text cards',
    quizlet: 'Text export does not carry review history',
    note: 'Quizlet review progress doesn’t transfer. Keep the originals until you’ve checked your cards.',
    source: 'export',
  },
];
export const faqs = [
  [
    'Is Lacuna free?',
    'Core revision is free and open source. You can create, import and study without a subscription or Jev.',
  ],
  [
    'Does Quizlet have spaced repetition?',
    'Yes. Quizlet schedules reviews based on recall. Lacuna uses FSRS-7 to plan reviews with or without an exam date.',
  ],
  [
    'Can I move my Quizlet sets?',
    'Export terms and definitions from your own sets on Quizlet’s website. Paste them into Lacuna. Images, copied sets and review history don’t transfer.',
  ],
  [
    'Will it work without Wi-Fi?',
    'You can revise offline once the app and study material load. Online content, AI marking, sharing and sync need internet access.',
  ],
  ['Do I have to set an exam date?', 'No. Choose steady retention or set an exam date.'],
  [
    'Where is my work saved?',
    'On your device, in your browser or the desktop app. Optional sync encrypts data before sending it through a relay. Export a full backup before clearing browser data or changing devices.',
  ],
  [
    'Is Lacuna finished?',
    'Lacuna is in beta and still changing. Back up important work. It lacks Quizlet’s public sets, classroom games and expert textbook solutions.',
  ],
] as const;
