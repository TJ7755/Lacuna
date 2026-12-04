import type { ItemPayload } from '@lacuna/core/db/types';
import { renderLineAsEnglish } from '../../items/markSchemeCompiler';

export function StructuredCardAnswer({ payload }: { payload?: ItemPayload }) {
  if (payload?.kind === 'working') {
    return (
      <ol className="list-decimal space-y-3 pl-5">
        {payload.scheme.map((line, index) => (
          <li key={index}>{renderLineAsEnglish(line)}</li>
        ))}
      </ol>
    );
  }
  if (payload?.kind !== 'numeric') return null;
  const answer = payload.answer;
  return (
    <p>
      {answer.kind === 'matches-one-of'
        ? `One of: ${answer.values.join('; ')}`
        : answer.kind === 'within'
          ? `${answer.value} (tolerance: ${answer.tolerance})`
          : answer.value}
    </p>
  );
}
