import { useCallback } from 'react';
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
          onAction: () => {
            void restoreCards(snapshot).catch(() =>
              notify('Could not undo that change.', 'negative'),
            );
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
