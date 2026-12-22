import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const loading = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../../routes/loaders', () => ({ loadImportPanel: loading.load }));

function Panel({ onClose }: { onClose?: () => void }) {
  return (
    <section aria-label="Import sources">
      <button onClick={onClose}>Cancel import</button>
    </section>
  );
}
async function setup(onClose = vi.fn()) {
  const { ImportSurface } = await import('./ImportSurface');
  return render(<ImportSurface startWithClass={false} onClose={onClose} onBusyChange={vi.fn()} />);
}
beforeEach(() => {
  vi.resetModules();
  loading.load.mockReset();
});

it('shows the import steps once they have loaded', async () => {
  let ready!: (module: { default: typeof Panel }) => void;
  loading.load.mockReturnValue(new Promise((resolve) => (ready = resolve)));
  const onClose = vi.fn();
  await setup(onClose);
  expect(screen.queryByRole('region')).not.toBeInTheDocument();
  await act(async () => ready({ default: Panel }));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel import' }));
  expect(onClose).toHaveBeenCalledOnce();
});

it('offers a failed load again', async () => {
  loading.load.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue({ default: Panel });
  await setup();
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t open the importer');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('region', { name: 'Import sources' })).toBeVisible();
  expect(loading.load).toHaveBeenCalledTimes(2);
});
