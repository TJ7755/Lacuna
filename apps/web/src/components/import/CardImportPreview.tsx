import { memo } from 'react';
import type { ParsedCard } from '../../db/import';
import { CardContent } from '../cards/CardContent';
import { useImportPreviewMedia } from './useImportPreviewMedia';

const MOST_ROWS = 200;
/** Anything Markdown, maths, a gap or media could be written with. */
const MARKED_UP = /[\\$*_`~[\]!<>{}#|&\n]|^\s*[-+\d]/;

const Side = memo(function Side({
  type,
  front,
  back,
  side,
}: Pick<ParsedCard, 'type' | 'front' | 'back'> & { side: 'front' | 'back' }) {
  const text = side === 'front' ? front : back;
  if (type !== 'cloze' && !MARKED_UP.test(text)) return <span>{text}</span>;
  return (
    <div>
      <CardContent card={{ id: 'import-preview', type, front, back }} side={side} />
    </div>
  );
});

/** Every card as it will read, question beside answer. */
export function CardImportPreview({
  cards,
  media,
}: {
  cards: ParsedCard[];
  media?: Map<string, Uint8Array>;
}) {
  const previewCard = useImportPreviewMedia(media);
  return (
    <>
      <ul className="card-import-rows" aria-label="Cards to import">
        {cards.slice(0, MOST_ROWS).map((parsed, index) => {
          const { type, front, back } = previewCard(parsed);
          return (
            <li key={index}>
              <Side type={type} front={front} back={back} side="front" />
              <Side type={type} front={front} back={back} side="back" />
            </li>
          );
        })}
      </ul>
      {cards.length > MOST_ROWS && (
        <p className="card-import-rest">
          And {(cards.length - MOST_ROWS).toLocaleString('en-GB')} more
        </p>
      )}
    </>
  );
}
