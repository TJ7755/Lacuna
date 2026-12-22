import '../course/CardStrip.css';

const SMALLEST = 0.06;

/** A set drawn as its questions: height is the marks won last time, and lime is all of them. */
export function QuestionSetStrip({ shares }: { shares: (number | undefined)[] }) {
  return (
    <span className="card-strip" aria-hidden="true">
      {shares.map((share, index) => (
        <i
          key={index}
          data-state={share === 1 ? 'done' : 'rest'}
          style={{ transform: `scaleY(${Math.max(SMALLEST, share ?? 0).toFixed(3)})` }}
        />
      ))}
    </span>
  );
}
