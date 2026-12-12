import { useCallback } from 'react';
import { pauseAssetGc } from '../../db/assets';
import { deleteCards, restoreCards, snapshotCards } from '../../db/cardRepository';
import { useToast } from '../ui/Toast';

export function useDeleteCard() {
  const { notify } = useToast();
  return useCallback(
    async (id: string) => {
      try {
        const snapshot = await snapshotCards([id]);
        await deleteCards([id]);
        notify('Card deleted.', 'neutral', {
          actionLabel: 'Undo',
          whileVisible: pauseAssetGc,
          onAction: () => {
            // The toast can unmount before the restore transaction finishes.
            const release = pauseAssetGc();
            void restoreCards(snapshot)
              .catch(() => notify('Could not undo that change.', 'negative'))
              .finally(release);
          },
        });
        return true;
      } catch {
        notify('Could not delete the card.', 'negative');
        return false;
      }
    },
    [notify],
  );
}
