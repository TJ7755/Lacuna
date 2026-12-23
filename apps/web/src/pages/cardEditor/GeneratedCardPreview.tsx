import { useNavigate } from 'react-router-dom';
import { EditorHead } from '../../components/editor/EditorHead';
import { Button } from '../../components/ui/Button';
import { CardContent } from '../../components/cards/CardContent';
import { sequenceForItemId } from '../../db/sequenceGeneration';
import { occlusionForRegionId } from '../../db/occlusionGeneration';
import type { Card, Sequence, Occlusion } from '@lacuna/core/db/types';
import type { ReturnTarget } from '../../utils/editorOrigin';

export function GeneratedCardPreview({
  card,
  sequences,
  occlusions,
  courseId,
  returnTo,
}: {
  card: Card;
  sequences: Sequence[] | undefined;
  occlusions: Occlusion[] | undefined;
  courseId: string | undefined;
  returnTo: ReturnTarget;
}) {
  const navigate = useNavigate();
  const isSequenceGenerated = card.sequenceItemId !== null && card.sequenceItemId !== undefined;
  const isOcclusionGenerated =
    card.occlusionRegionId !== null && card.occlusionRegionId !== undefined;
  const owningSequence =
    isSequenceGenerated && sequences
      ? sequenceForItemId(sequences, card!.sequenceItemId!)
      : undefined;
  const owningOcclusion =
    isOcclusionGenerated && occlusions
      ? occlusionForRegionId(occlusions, card!.occlusionRegionId!)
      : undefined;
  const editHref = owningSequence
    ? `/course/${courseId}/sequence/${owningSequence.id}/edit`
    : owningOcclusion
      ? `/course/${courseId}/occlusion/${owningOcclusion.id}/edit`
      : undefined;
  return (
    <div className="course-column course-body">
      <EditorHead title="Card" backLabel={returnTo.label ?? 'Back'} link={returnTo.linkProps} />
      <div className="editor-body">
        <div className="editor-note">
          <span>
            Made from{' '}
            {owningSequence
              ? `the sequence “${owningSequence.name}”`
              : owningOcclusion
                ? `the occlusion “${owningOcclusion.name}”`
                : isSequenceGenerated
                  ? 'a sequence'
                  : 'an occlusion'}
          </span>
          {editHref && (
            <Button variant="secondary" size="sm" onClick={() => navigate(editHref)}>
              {isSequenceGenerated ? 'Edit sequence' : 'Edit occlusion'}
            </Button>
          )}
        </div>
        <div className="sheet">
          <section>
            <div className="sheet-line">
              <h2>Front</h2>
            </div>
            <div className="sheet-see">
              <CardContent card={card} side="front" />
            </div>
          </section>
          <section>
            <div className="sheet-line">
              <h2>Back</h2>
            </div>
            <div className="sheet-see">
              <CardContent card={card} side="back" />
            </div>
          </section>
          {(card.tags ?? []).length > 0 && (
            <p className="sheet-pad text-ink-soft">{(card.tags ?? []).join(', ')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
