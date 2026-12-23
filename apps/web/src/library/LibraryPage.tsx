import { useEffect, useState } from 'react';
import { LazyMotion } from 'motion/react';
import { PublicFrame } from '../components/public/PublicFrame';
import { MoonIcon, SunIcon } from '../components/ui/icons';
import { useTheme } from '../state/ThemeContext';
import { Bookshelves } from './Bookshelves';
import { libraryCourses, type LibraryCourse } from './catalogue';

const loadMotion = () => import('../motionFeatures').then((module) => module.default);
const hashId = () => window.location.hash.slice(1);

/** The open course lives in the address, so it can be shared and Back closes it. */
export function LibraryPage({ courses = libraryCourses }: { courses?: readonly LibraryCourse[] }) {
  const [openId, setOpenId] = useState(hashId);
  const open = courses.find((course) => course.id === openId);

  useEffect(() => {
    const read = () => setOpenId(hashId());
    window.addEventListener('popstate', read);
    window.addEventListener('hashchange', read);
    return () => {
      window.removeEventListener('popstate', read);
      window.removeEventListener('hashchange', read);
    };
  }, []);
  useEffect(() => {
    document.title = open ? `${open.subject} ${open.code} | Lacuna Library` : 'Library | Lacuna';
  }, [open]);

  const openCourse = (id = '') => {
    if (id === openId) return;
    const { pathname, search } = window.location;
    window.history.pushState(null, '', `${pathname}${search}${id && `#${id}`}`);
    setOpenId(id);
  };

  return (
    <LazyMotion features={loadMotion}>
      <PublicFrame page="library" standalone tools={<ThemeButton />}>
        <Bookshelves courses={courses} openId={open?.id} onOpen={openCourse} />
      </PublicFrame>
    </LazyMotion>
  );
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Use light theme' : 'Use dark theme'}
      className="library-theme"
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
