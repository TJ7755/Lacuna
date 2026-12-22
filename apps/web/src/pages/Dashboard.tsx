import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useNavigation } from 'react-router-dom';
import { leadRow } from '../components/dashboard/queueState';
import { useToday } from '../components/dashboard/useTodayRows';
import { ImportSurface } from '../components/import/ImportSurface';
import { Button } from '../components/ui/Button';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { finishOnboarding, onboardingPending } from '../onboarding/onboardingState';
import { useSidebarData } from '../state/ShellCourseData';
import { AddCourse } from './AddCourse';
import './AddCourse.css';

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
  const [busy, setBusy] = useState(false);

  // A retained source or exiting page is not an arrival: first-run navigation may
  // still be opening onboarding, whose chosen target must survive that hand-off.
  useEffect(() => {
    if (pathname === '/' && destination === '/' && onboardingPending()) finishOnboarding();
  }, [pathname, destination]);

  const importing = params.has('import') || params.has('join');
  if (importing) {
    const close = () => {
      setFile(undefined);
      void navigate('/?add=1', { replace: true });
    };
    return (
      <div className="add-course" data-import="">
        <header>
          <h1>Import</h1>
          <Button variant="ghost" onClick={close} disabled={busy}>
            Back
          </Button>
        </header>
        <ImportSurface
          startWithClass={params.has('join')}
          file={file}
          onClose={close}
          onBusyChange={setBusy}
        />
      </div>
    );
  }
  if (!today || !courses) return <PageLoading />;

  const lead = leadRow(today.rows);
  if (
    pathname === '/' &&
    lead &&
    !params.has('add') &&
    !(state as { createCourse?: boolean } | null)?.createCourse
  )
    return <Navigate to={`/course/${lead.id}/study`} replace />;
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
