import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useNavigation } from 'react-router-dom';
import { leadRow } from '../components/dashboard/queueState';
import { useToday } from '../components/dashboard/useTodayRows';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { finishOnboarding, onboardingPending } from '../onboarding/onboardingState';
import { loadAddCourse } from '../routes/loaders';
import { lazyRouteModule } from '../routes/routeModule';
import { useSidebarData } from '../state/ShellCourseData';

// Its codes, catalogue and sharing would otherwise load with every launch.
const AddCourse = lazyRouteModule(loadAddCourse);
// Not in loaders, which the import steps themselves use.
const ImportPage = lazyRouteModule(() =>
  import('./ImportPage').then((module) => ({ default: module.ImportPage })),
);

/** Home opens the most urgent course. With none, or when asked, it adds one. */
export function Dashboard() {
  const today = useToday();
  const courses = useSidebarData()?.courses;
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  // The router moves on while this page is still leaving, and it leaves as it was.
  const shown = useRef(location);
  if (pathname === '/') shown.current = location;
  const { search, state } = shown.current;
  const navigation = useNavigation();
  const destination = navigation.location?.pathname ?? pathname;
  const params = new URLSearchParams(search);
  const [file, setFile] = useState<File>();

  // A retained source or exiting page is not an arrival: first-run navigation may
  // still be opening the introduction.
  useEffect(() => {
    if (pathname === '/' && destination === '/' && onboardingPending()) finishOnboarding();
  }, [pathname, destination]);

  const importing = params.has('import') || params.has('join');
  if (importing) {
    const close = () => {
      setFile(undefined);
      void navigate('/?add=1', { replace: true });
    };
    return <ImportPage startWithClass={params.has('join')} file={file} onClose={close} />;
  }
  if (!today || !courses) return <PageLoading />;

  const lead = leadRow(today.rows);
  if (
    pathname === '/' &&
    lead &&
    !params.has('add') &&
    !(state as { createCourse?: boolean } | null)?.createCourse
  )
    // Another page may already be on its way, and it was asked for later than this one.
    return destination === '/' ? (
      <Navigate to={`/course/${lead.id}/study`} replace />
    ) : (
      <PageLoading />
    );
  return (
    <AddCourse
      courses={courses}
      onImport={(next) => {
        setFile(next);
        void navigate('/?import=1');
      }}
      onClose={lead ? () => void navigate(`/course/${lead.id}/study`) : undefined}
    />
  );
}
