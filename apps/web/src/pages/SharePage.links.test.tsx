import './SharePage.testSupport';
import {
  chooseCourse,
  expectLink,
  expectNoLink,
  given,
  linkAddress,
  linked,
  mockCourse,
  mockNotify,
  mockPublishShareLink,
  mockReadShareCredentials,
  mockUnpublishShareLink,
  otherWay,
  render,
  sharePageState,
} from './SharePage.testSupport';
import { describe, expect, it } from 'vitest';
import { StrictMode } from 'react';
import { act, screen, fireEvent, waitFor } from '@testing-library/react';
import { SharePage } from './SharePage';
import { ShareLinkNeedsReplacementError } from '../shareLinks/publish';
import type { Course } from '@lacuna/core/db/types';

describe('SharePage links', () => {
  it('creates links after StrictMode replays the mount effect', async () => {
    given(mockCourse);
    mockPublishShareLink.mockResolvedValue({ shareId: 'a'.repeat(32), revision: 1 });
    render(
      <StrictMode>
        <SharePage />
      </StrictMode>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));
    await expectLink('a'.repeat(32));
  });

  it('moves keyboard focus to copying after creating it', async () => {
    given(mockCourse);
    mockPublishShareLink.mockResolvedValue({ shareId: 'a'.repeat(32), revision: 1 });
    render(<SharePage />);
    const create = screen.getByRole('button', { name: 'Create link' });
    create.focus();
    fireEvent.click(create);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy link' })).toHaveFocus());
  });

  it('opens Gaps for the selected shared course without requiring local credentials', async () => {
    const shareId = 'a'.repeat(32);
    const other = { ...mockCourse, id: 'other', name: 'Other course' };
    given(other, linked(shareId, 1));
    mockReadShareCredentials.mockResolvedValue(null);
    render(<SharePage />);
    await screen.findByText(/Manage this on the device you shared it from/);
    otherWay('Gaps');
    const link = screen.getByRole('link', { name: 'Class insights' });
    expect(link).toHaveAttribute('data-href', `https://gaps.getlacuna.app/#course=${shareId}`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    chooseCourse('Other course');
    otherWay('Gaps');
    expect(screen.getByRole('link', { name: 'Class insights' })).toHaveAttribute(
      'data-href',
      'https://gaps.getlacuna.app',
    );
  });

  it.each([undefined, 'c'.repeat(32)])(
    'prefills Class insights with the linked source (%s)',
    (linkedId) => {
      const rememberedId = 'd'.repeat(32);
      const shareId = linkedId ?? rememberedId;
      localStorage.setItem(
        'lacuna.shareImports',
        JSON.stringify({ [rememberedId]: mockCourse.id }),
      );
      try {
        given({
          ...mockCourse,
          distributedCopy: { lineageId: 'publisher', revision: 7, shareId: linkedId },
        } as Course);
        render(<SharePage />);
        otherWay('Gaps');
        expect(screen.getByRole('link', { name: 'Class insights' })).toHaveAttribute(
          'data-href',
          `https://gaps.getlacuna.app/#course=${shareId}`,
        );
        // Someone else's course can be passed on, not updated or stopped.
        expect(screen.getByRole('heading', { name: linkAddress(shareId) })).toBeVisible();
        expect(screen.getByText('Updates come from the publisher.')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
        for (const name of ['Create link', 'Update link', 'Stop sharing', 'Replace link'])
          expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
        expect(mockPublishShareLink).not.toHaveBeenCalled();
      } finally {
        localStorage.removeItem('lacuna.shareImports');
      }
    },
  );

  it('links to Gaps for a course that is not shared yet', () => {
    given(mockCourse);
    render(<SharePage />);
    otherWay('Gaps');
    const link = screen.getByRole('link', { name: 'Class insights' });
    expect(link).toHaveAttribute('data-href', 'https://gaps.getlacuna.app');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('clears the previous link and ignores its credentials when switching courses', async () => {
    const shared = linked('c'.repeat(32), 3);
    const other = { ...mockCourse, id: 'course-2', name: 'Other Course' };
    let resolveCredentials!: (value: null) => void;
    mockReadShareCredentials.mockReturnValueOnce(
      new Promise((resolve) => (resolveCredentials = resolve)),
    );
    given(shared, other);
    render(<SharePage />);
    expectNoLink();

    chooseCourse('Other Course');
    expectNoLink();
    expect(screen.getByRole('button', { name: 'Create link' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Course to share' })).toHaveFocus();
    await act(async () => resolveCredentials(null));
    expect(screen.queryByRole('button', { name: 'Replace link' })).not.toBeInTheDocument();
    expect(mockPublishShareLink).not.toHaveBeenCalled();
  });

  it('rings link creation from the announcement without publishing', () => {
    given(mockCourse);
    sharePageState.mockSearchParams = new URLSearchParams('highlight=share-link');
    render(<SharePage />);
    expect(screen.getByRole('button', { name: 'Create link' })).toHaveClass(
      'ring-2',
      'ring-accent',
    );
    expect(mockPublishShareLink).not.toHaveBeenCalled();
  });

  it('does not ring link creation on an ordinary visit', () => {
    given(mockCourse);
    render(<SharePage />);
    expect(screen.getByRole('button', { name: 'Create link' })).not.toHaveClass('ring-accent');
  });

  it.each([false, true])('creates a share link for the course (desktop: %s)', async (desktop) => {
    Object.defineProperty(window, 'electronAPI', {
      configurable: true,
      value: { isElectron: desktop },
    });
    const shareId = 'a'.repeat(32);
    given(mockCourse);
    mockPublishShareLink.mockResolvedValue({ shareId, revision: 1, byteSize: 128 });
    render(<SharePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));
    await expectLink(shareId, desktop ? 'https://getlacuna.app' : undefined);
    expect(mockPublishShareLink).toHaveBeenCalledWith(mockCourse.id);
    expect(screen.getByTestId('qr-code')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  });

  it('shows a live link for a course that already has one, without publishing', async () => {
    const shareId = 'c'.repeat(32);
    given(linked(shareId, 3));
    render(<SharePage />);
    await expectLink(shareId);
    expect(screen.getByRole('button', { name: 'Update link' })).toBeInTheDocument();
    expect(mockPublishShareLink).not.toHaveBeenCalled();
    await waitFor(() => expect(mockReadShareCredentials).toHaveBeenCalledWith(shareId));
  });

  it('updates a live link in place', async () => {
    const shareId = 'c'.repeat(32);
    given(linked(shareId, 1));
    mockPublishShareLink.mockResolvedValue({ shareId, revision: 2, byteSize: 128 });
    render(<SharePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Update link' }));
    expect(await screen.findByRole('button', { name: 'Sent' })).toBeVisible();
    await expectLink(shareId);
    expect(mockPublishShareLink).toHaveBeenCalledWith(mockCourse.id);
  });

  it('stops sharing after inline confirmation', async () => {
    given(linked('d'.repeat(32), 2));
    mockUnpublishShareLink.mockResolvedValue(undefined);
    render(<SharePage />);
    await expectLink('d'.repeat(32));
    fireEvent.click(screen.getByRole('button', { name: 'Stop sharing' }));
    expect(screen.getByRole('heading', { name: 'Stop sharing Test Course?' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Keep link' }));
    await expectLink('d'.repeat(32));
    expect(mockUnpublishShareLink).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Stop sharing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop sharing' }));
    await waitFor(() => expect(mockUnpublishShareLink).toHaveBeenCalledWith(mockCourse.id));
    expect(await screen.findByRole('button', { name: 'Create link' })).toBeInTheDocument();
    expectNoLink();
  });

  it('notifies when share link creation fails', async () => {
    given(mockCourse);
    mockPublishShareLink.mockRejectedValue(new Error('Too large.'));
    render(<SharePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('Too large.', 'negative'));
    expectNoLink();
  });

  it('allows forwarding an other-device link and keeps replacement under management', async () => {
    given(linked('e'.repeat(32), 2));
    mockReadShareCredentials.mockResolvedValue(null);
    const replacementId = 'f'.repeat(32);
    mockPublishShareLink.mockResolvedValue({ shareId: replacementId, revision: 2, byteSize: 128 });
    render(<SharePage />);
    await screen.findByText(/Manage this on the device you shared it from/);
    await expectLink('e'.repeat(32));
    expect(mockPublishShareLink).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Replace link' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Replace link' }));
    await waitFor(() =>
      expect(mockPublishShareLink).toHaveBeenCalledWith(mockCourse.id, { replaceLink: true }),
    );
    await expectLink(replacementId);
  });

  it('keeps the link available for forwarding when ownership verification fails', async () => {
    given(linked('b'.repeat(32), 2));
    mockPublishShareLink.mockRejectedValue(
      new ShareLinkNeedsReplacementError('This link was created on another device.'),
    );
    render(<SharePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Update link' }));
    await screen.findByText(/Manage this on the device you shared it from/);
    await expectLink('b'.repeat(32));
    expect(screen.queryByRole('button', { name: 'Update link' })).not.toBeInTheDocument();
    expect(mockNotify).toHaveBeenCalledWith('This link was created on another device.', 'negative');
  });

  it('ignores a link that finishes after switching course', async () => {
    const courseA = { ...mockCourse, id: 'course-a', name: 'Course A' };
    const courseB = { ...mockCourse, id: 'course-b', name: 'Course B' };
    given(courseA, courseB);
    let resolvePublish!: (value: { shareId: string; revision: number; byteSize: number }) => void;
    mockPublishShareLink.mockReturnValueOnce(new Promise((resolve) => (resolvePublish = resolve)));
    render(<SharePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));
    chooseCourse('Course B');
    await act(async () => resolvePublish({ shareId: 'a'.repeat(32), revision: 1, byteSize: 128 }));
    expect(mockPublishShareLink).toHaveBeenCalledWith(courseA.id);
    expectNoLink();
  });

  it('makes sending a newer revision the primary action when the link is behind', async () => {
    given(linked('c'.repeat(32), 5, { shareRevision: 3 }));
    render(<SharePage />);
    expect(await screen.findByRole('button', { name: 'Send changes' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  });
  it('waits for credentials before saying who manages the link', async () => {
    let finish!: (value: null) => void;
    mockReadShareCredentials.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    given(linked('b'.repeat(32), 1));
    render(<SharePage />);
    expect(screen.getByRole('region', { name: 'Share link' })).toHaveAttribute('aria-busy', 'true');
    expectNoLink();
    expect(screen.queryByRole('button', { name: 'Update link' })).not.toBeInTheDocument();
    await act(async () => finish(null));
    await expectLink('b'.repeat(32));
    expect(screen.getByRole('button', { name: 'Replace link' })).toBeEnabled();
    expect(mockPublishShareLink).not.toHaveBeenCalled();
  });

  it('offers the Gaps connection only while this device manages a live link', async () => {
    given(linked('b'.repeat(32), 1), { ...mockCourse, id: 'other', name: 'Other course' });
    render(<SharePage />);
    await expectLink('b'.repeat(32));
    otherWay('Gaps');
    expect(await screen.findByRole('button', { name: 'Connect to Gaps' })).toBeEnabled();
    chooseCourse('Other course');
    expect(screen.queryByRole('button', { name: 'Connect to Gaps' })).not.toBeInTheDocument();
  });
});
