/**
 * vault-core R9: sign-up offered a "Nostr" tab that only ever said "coming
 * soon". It is gone; a Nostr user is pointed at sign-in, which creates the
 * account on first use.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Register from './Register';

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ register: vi.fn(), loading: false }) }));
vi.mock('@cloistr/ui', () => ({ Header: () => null }));

it('has no Nostr sign-up tab, and points Nostr users to sign-in', () => {
  render(<MemoryRouter><Register /></MemoryRouter>);
  expect(screen.queryByRole('button', { name: /nostr/i })).toBeNull();
  expect(screen.queryByText(/coming soon/i)).toBeNull();
  const link = screen.getByRole('link', { name: 'Sign in with your Nostr key' });
  expect(link).toHaveAttribute('href', '/login');
});
