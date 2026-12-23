import type { flattenQuestionSet } from '../../questions/questionSetAuthoring';
import type { QuestionSetAttemptRecord } from '@lacuna/core/questions/questionSetAttempts';
import { countOf } from '../../utils/plural';

type Part = ReturnType<typeof flattenQuestionSet>[number];

/** One bar is one mark, grouped by part. Choosing a part opens it. */
export function QuestionAttemptStrip({
  nodes,
  labels,
  attempt,
  index,
  banked,
  blocked,
  hue,
  motion,
  onMove,
}: {
  nodes: Part[];
  labels: ReadonlyMap<string, string>;
  attempt: QuestionSetAttemptRecord;
  index: number;
  /** Parts whose marks have reached the strip. */
  banked: ReadonlySet<string>;
  blocked: boolean;
  hue?: string;
  motion: number;
  onMove: (id: string) => void;
}) {
  const won = (node: Part) =>
    node.node.answer!.allocations.reduce((sum, allocation) => {
      const decision = attempt.decisions.find((row) => row.allocationId === allocation.id);
      return sum + (decision?.status === 'awarded' ? decision.marks : 0);
    }, 0);
  const answering = attempt.status === 'answering';
  const finished = nodes.filter((node) =>
    answering
      ? attempt.responses.find((row) => row.nodeId === node.id)?.submitted
      : node.node.answer!.allocations.every((allocation) =>
          attempt.decisions.some((row) => row.allocationId === allocation.id),
        ),
  ).length;
  const total = nodes.reduce((sum, node) => sum + node.node.answer!.maxMarks, 0);
  return (
    <div
      className="card-strip attempt-strip"
      data-live=""
      data-dense={total > 60 || undefined}
      role="group"
      aria-label="Parts"
      style={{ ['--strip-motion' as string]: motion, ['--strip-hue' as string]: hue }}
    >
      <div
        className="sr-only"
        role="progressbar"
        aria-label="Session progress"
        aria-valuemin={0}
        aria-valuemax={nodes.length}
        aria-valuenow={finished}
        aria-valuetext={`${finished} of ${countOf(nodes.length, 'part')} ${answering ? 'submitted' : 'marked'}`}
      />
      {nodes.map((node, at) => {
        const marks = node.node.answer!.maxMarks;
        const done = banked.has(node.id) ? won(node) : 0;
        const current = at === index;
        return (
          <button
            key={node.id}
            type="button"
            data-press="none"
            aria-current={current ? 'step' : undefined}
            aria-label={`${labels.get(node.id)}, ${countOf(marks, 'mark')}`}
            title={labels.get(node.id)}
            disabled={blocked && !current}
            style={{ flexGrow: marks, ['--marks' as string]: marks }}
            onClick={() => {
              if (!current) onMove(node.id);
            }}
          >
            {Array.from({ length: marks }, (_, i) => (
              <i
                key={i}
                data-now={current || undefined}
                data-state={i < done ? 'done' : current ? 'due' : undefined}
              />
            ))}
          </button>
        );
      })}
    </div>
  );
}
