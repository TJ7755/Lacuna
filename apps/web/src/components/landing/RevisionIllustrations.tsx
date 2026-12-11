import './RevisionIllustrations.css';

export function RevisionIllustrations() {
  return (
    <div className="revision-reel" aria-hidden="true">
      {[0, 1, 2].map((bird) => (
        <svg key={bird} className="revision-object" viewBox="0 0 36 14" fill="currentColor">
          <path d="M0 1Q11 1 18 10Q25 1 36 2Q24 5 18 14Q12 5 0 1Z" />
        </svg>
      ))}
    </div>
  );
}
