import 'fake-indexeddb/auto';
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { assetUrl, ASSET_GC_GRACE_MS, storeImageBlob } from '../../db/assets';
import { createCard, createCourse } from '../../db/repository';
import { db } from '../../db/schema';
import { ToastProvider } from '../ui/Toast';
import { useDeleteCard } from './useDeleteCard';

it('keeps older media alive while the deleted card can still be restored', async () => {
  const course = await createCourse('Images');
  const image = await storeImageBlob(new Blob(['scan']), 'image/png', 1, 1);
  const card = await createCard(
    course.id,
    'front_back',
    `![scan](${assetUrl(image.hash)})`,
    'Answer',
  );
  const { result } = renderHook(useDeleteCard, { wrapper: ToastProvider });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  try {
    vi.setSystemTime(Date.now() + ASSET_GC_GRACE_MS + 1000);
    await act(async () => {
      await result.current(card.id);
    });
    await vi.advanceTimersByTimeAsync(4000);
    expect(await db.assets.get(image.hash)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  } finally {
    vi.useRealTimers();
  }
  await waitFor(async () => expect(await db.cards.get(card.id)).toBeDefined());
  expect(await db.assets.get(image.hash)).toBeDefined();
});
