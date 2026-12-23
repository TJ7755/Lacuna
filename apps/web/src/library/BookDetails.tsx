import { resolveCourseShareUrl, type LibraryCourse } from './catalogue';
import { reportUrl } from './reportUrl';

const count = new Intl.NumberFormat('en-GB');
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** What is inside an open book, beside its cover. */
export function BookDetails({ course }: { course: LibraryCourse }) {
  const { stats, author, publisher, revisionDate } = course;
  const href = resolveCourseShareUrl(course.shareUrl);
  const makers = [...new Set([author, publisher])].filter((name) => name && name !== 'Lacuna');
  const edition = [
    makers.length && `By ${makers.join(', ')}`,
    revisionDate && dateFormat.format(new Date(`${revisionDate}T00:00:00Z`)),
  ].filter(Boolean);
  return (
    <>
      {stats && (
        <p className="library-sums">
          <span>
            <b>{count.format(stats.cards)}</b> cards
          </span>
          <span>
            <b>{count.format(stats.notes)}</b> notes
          </span>
          <span>
            <b>{count.format(stats.practiceMarks)}</b> marks of practice
          </span>
        </p>
      )}
      <p className="library-summary">{course.summary}</p>
      <h3>Topics include</h3>
      <ol>
        {course.topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ol>
      <div className="library-take">
        {href ? (
          <a className="public-start" href={href}>
            Open in Lacuna
          </a>
        ) : (
          <p>Available soon</p>
        )}
        <a className="library-aside" href={reportUrl(course)} target="_blank" rel="noreferrer">
          Report a mistake
        </a>
        {edition.length > 0 && <span className="library-aside">{edition.join(', ')}</span>}
      </div>
    </>
  );
}
