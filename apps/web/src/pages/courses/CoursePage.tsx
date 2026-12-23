import type { CSSProperties } from 'react';
import { PublicFrame } from '../../components/public/PublicFrame';
import { OTHER_SUBJECT_HUE, SUBJECT_HUES } from '../../components/public/subjects';
import { LIBRARY_ORIGIN } from '../../config/origins';
import { courseCodes, libraryCourses, type LibraryCourse } from '../../library/catalogue';
import { reportUrl } from '../../library/reportUrl';
import { courseBoardPath, courseSubjectPath } from './topic-paths';
import './CoursePage.css';

const hueOf = (course: LibraryCourse) => SUBJECT_HUES[course.subject] ?? OTHER_SUBJECT_HUE;
const MOST_CARDS = Math.max(...libraryCourses.map((course) => course.stats?.cards ?? 0));
const libraryLink = (
  <a className="course-link" href={LIBRARY_ORIGIN} target="_blank" rel="noopener noreferrer">
    Open the Library
  </a>
);

/** The course's cards as bars. Opening a course from the list grows its bars into the full floor. */
function CardFloor({ course, each }: { course: LibraryCourse; each: number }) {
  const many = Math.round((course.stats?.cards ?? 0) / each);
  return (
    <div
      className="course-floor"
      aria-hidden="true"
      style={{ viewTransitionName: `floor-${course.id}` }}
    >
      {Array.from({ length: many }, (_, i) => (
        <i
          key={i}
          style={
            {
              height: `${(8 + 76 * (i / many) ** 1.6 + 16 * Math.abs(Math.sin(i * 2.4))).toFixed(1)}%`,
              '--at': (i / many).toFixed(3),
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function Course({ course }: { course: LibraryCourse }) {
  const { stats, shareUrl } = course;
  return (
    <>
      <section className="course-hero">
        <div className="public-hold">
          <p className="course-kind">{course.qualification}</p>
          <h1>
            {course.subject} {courseCodes(course)}
          </h1>
          <p className="public-lead">{course.summary}</p>
          {shareUrl ? (
            <a className="public-start" href={shareUrl}>
              Start revising
            </a>
          ) : (
            <p>Coming soon</p>
          )}
        </div>
        {stats && (
          <>
            <CardFloor course={course} each={10} />
            <ul className="public-hold course-stats">
              {(
                [
                  ['cards', 'flashcards'],
                  ['notes', 'notes'],
                  ['practiceSets', 'practice sets'],
                  ['practiceMarks', 'marks of practice'],
                ] as const
              ).map(([key, label]) => (
                <li key={key}>
                  <b>{stats[key].toLocaleString('en-GB')}</b> {label}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section className="public-hold course-part">
        <h2>Topics include</h2>
        <ol>
          {course.topics.map((topic) => (
            <li key={topic}>{topic}</li>
          ))}
        </ol>
        {shareUrl && (
          <a className="course-link" href={courseSubjectPath(course)}>
            See every topic
          </a>
        )}
      </section>
      <section className="public-hold course-part">
        <h2>Free, no account needed</h2>
        <p>Set your exam date for a daily revision plan. Your progress stays on your device.</p>
        <div className="course-links">
          <a className="course-link" href="/courses/">
            All courses
          </a>
          {libraryLink}
        </div>
      </section>
      <section className="public-hold course-made" aria-label="Course provenance">
        <dl>
          {(
            [
              ['Author', course.author],
              ['Publisher', course.publisher === course.author ? undefined : course.publisher],
              ['Revision', course.revision],
              ['Updated', course.revisionDate],
            ] as const
          ).map(
            ([name, value]) =>
              value !== undefined && (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ),
          )}
        </dl>
        <a href={reportUrl(course)} target="_blank" rel="noreferrer">
          Report a mistake
        </a>
      </section>
    </>
  );
}

function CourseIndex() {
  const boards = [...new Map(libraryCourses.map((entry) => [entry.board, entry])).values()];
  const shelves = Map.groupBy(
    [...libraryCourses].sort((a, b) => a.subject.localeCompare(b.subject)),
    (entry) => entry.qualification,
  );
  return (
    <section className="public-hold public-section">
      <h1>Revision courses</h1>
      <p className="public-lead">Free cards, notes and exam questions for your specification.</p>
      {[...shelves].map(([qualification, courses]) => (
        <section key={qualification} className="course-shelf">
          <h2>{qualification}</h2>
          <ul>
            {courses.map((entry) => (
              <li key={entry.id} style={{ '--hue': hueOf(entry) } as CSSProperties}>
                <div
                  className="course-stack"
                  style={{ width: `${(100 * (entry.stats?.cards ?? 0)) / MOST_CARDS}%` }}
                >
                  <CardFloor course={entry} each={50} />
                </div>
                <a href={`/courses/${entry.id}/`}>
                  <b>{entry.subject}</b> {courseCodes(entry)}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <nav className="course-boards" aria-label="Browse specification topics by exam board">
        <h2>Topics by exam board</h2>
        <div className="course-links">
          {boards.map((entry) => (
            <a key={entry.board} className="course-link" href={courseBoardPath(entry)}>
              {entry.board}
            </a>
          ))}
        </div>
      </nav>
      <div className="course-links">{libraryLink}</div>
    </section>
  );
}

export function CoursePage({ course }: { course?: LibraryCourse }) {
  return (
    <PublicFrame
      className="course-page"
      home="/"
      style={course && ({ '--hue': hueOf(course) } as CSSProperties)}
    >
      {course ? <Course course={course} /> : <CourseIndex />}
    </PublicFrame>
  );
}
