import { expectAppDestination } from '../../../../tests/helpers/expectAppDestination';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { NotFound } from './NotFound';

describe('NotFound', () => {
  it('presents the unified 404 page with a recovery link home', () => {
    render(
      <MemoryRouter initialEntries={['/definitely-not-a-route']}>
        <Routes>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: '404 Page not found' })).toBeInTheDocument();
    expectAppDestination(screen.getByRole('link', { name: 'Back to Lacuna' }), '/');
  });
});
