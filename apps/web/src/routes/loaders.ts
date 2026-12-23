export const loadAddCourse = () =>
  import('../pages/AddCourse').then((module) => ({ default: module.AddCourse }));

export const loadSettings = () =>
  import('../pages/Settings').then((module) => ({ default: module.Settings }));

export const loadSearchPage = () =>
  import('../pages/SearchPage').then((module) => ({ default: module.SearchPage }));

export const loadSharePage = () =>
  import('../pages/SharePage').then((module) => ({ default: module.SharePage }));

export const loadTeacherHome = () =>
  import('../pages/TeacherHome').then((module) => ({ default: module.TeacherHome }));

export const loadAnalytics = () =>
  import('../pages/Analytics').then((module) => ({ default: module.Analytics }));

export const loadArchivedCourses = () =>
  import('../pages/ArchivedCourses').then((module) => ({ default: module.ArchivedCourses }));

export const loadHelpPage = () =>
  import('../pages/HelpPage').then((module) => ({ default: module.HelpPage }));

export const loadIntroduction = () =>
  import('../pages/introduction/Introduction').then((module) => ({ default: module.Introduction }));

export const loadLessonPractice = () =>
  import('../pages/LessonPractice').then((module) => ({ default: module.LessonPractice }));

export const loadCourseStudyFlow = () =>
  import('../pages/CourseStudyFlow').then((module) => ({ default: module.CourseStudyFlow }));

export const loadCardEditor = () =>
  import('../pages/CardEditor').then((module) => ({ default: module.CardEditor }));

export const loadSequenceEditor = () =>
  import('../pages/SequenceEditor').then((module) => ({ default: module.SequenceEditor }));

export const loadOcclusionEditor = () =>
  import('../pages/OcclusionEditor').then((module) => ({ default: module.OcclusionEditor }));

export const loadCourseSettings = () =>
  import('../pages/CourseSettings').then((module) => ({ default: module.CourseSettings }));

export const loadCourseAnalytics = () =>
  import('../pages/CourseAnalytics').then((module) => ({ default: module.CourseAnalytics }));

export const loadCoursePath = () =>
  import('../pages/CoursePath').then((module) => ({
    default: module.CoursePath,
    preload: module.preloadCoursePath,
  }));

export { loadLessonView } from './lessonRoute';

export const loadLessonCardsPage = () =>
  import('../pages/LessonCardsPage').then((module) => ({ default: module.LessonCardsPage }));

export const loadCardsPage = () =>
  import('../pages/CardsPage').then((module) => ({ default: module.CardsPage }));

export const loadQuestionsPage = () =>
  import('../pages/QuestionsPage').then((module) => ({ default: module.QuestionsPage }));

export const loadQuestionEditor = () =>
  import('../pages/QuestionEditor').then((module) => ({ default: module.QuestionEditor }));

export const loadQuestionLearnMode = () =>
  import('../pages/QuestionLearnMode').then((module) => ({
    default: module.QuestionLearnMode,
  }));

export const loadMergeReviewPanel = () =>
  import('../components/import/MergeReviewPanel').then((module) => ({
    default: module.MergeReviewPanel,
  }));

export const loadCourseMerge = () => import('../pages/courseMerge/CourseMerge');

export const loadDownload = () =>
  import('../pages/publicPages').then((module) => ({ default: module.Download }));

export const loadMcpBridgeController = () =>
  import('../components/mcp/McpBridgeController').then((module) => ({
    default: module.McpBridgeController,
  }));

export const loadLanding = () =>
  import('../pages/Landing').then((module) => ({ default: module.Landing }));

export const loadImportPanel = () =>
  import('../components/import/ImportPanel').then((module) => ({ default: module.ImportPanel }));

export const loadShareLinkPage = () =>
  import('../pages/ShareLinkPage').then((module) => ({ default: module.ShareLinkPage }));

export const loadQuestionSetEditor = () =>
  import('../pages/QuestionSetEditor').then((module) => ({ default: module.QuestionSetEditor }));
export const loadQuestionSetOverview = () =>
  import('../pages/QuestionSetOverview').then((module) => ({
    default: module.QuestionSetOverview,
  }));

export const loadQuestionSetPractice = () =>
  import('../pages/QuestionSetPractice').then((module) => ({
    default: module.QuestionSetPractice,
  }));

export const loadPupilClassPage = () =>
  import('../pages/PupilClassPage').then((module) => ({ default: module.PupilClassPage }));

export const loadNotFound = () =>
  import('../pages/NotFound').then((module) => ({ default: module.NotFound }));

export const loadMusicApp = () =>
  import('../music/MusicApp').then((module) => ({ default: module.MusicApp }));
