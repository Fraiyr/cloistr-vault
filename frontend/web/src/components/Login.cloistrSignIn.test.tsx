/**
 * The sign-in page said "Sign in with your Cloistr identity" but offered no way
 * to do it, and the shared header showed no Sign In (it renders none when the
 * page passes signed-out auth without onSignIn). Both now open the shared
 * Cloistr sign-in dialog, the way Space does.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Login from './Login';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ login: vi.fn(), loading: false, loginWithPasskey: vi.fn(), loginWithNostr: vi.fn(), isWebAuthnAvailable: false }),
}));
vi.mock('@cloistr/ui', () => ({
  // Mirrors the shared Header's contract: Sign In exists only when onSignIn is given.
  Header: ({ auth }: any) => (auth?.onSignIn ? <button onClick={auth.onSignIn}>Sign In</button> : null),
  LoginModal: ({ isOpen, mode }: any) => (isOpen ? <div role="dialog" aria-label="Cloistr sign-in">mode:{mode}</div> : null),
}));
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

it('the page offers Sign in with Cloistr, which opens the shared sign-in', () => {
  render(<MemoryRouter><Login /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /sign in with cloistr/i }));
  expect(screen.getByRole('dialog', { name: 'Cloistr sign-in' }).textContent).toContain('mode:session');
});

it('the signed-out header has a Sign In that opens the same sign-in', () => {
  render(<MemoryRouter><Login /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
  expect(screen.getByRole('dialog', { name: 'Cloistr sign-in' })).toBeTruthy();
});
