/**
 * The sign-in page said "Sign in with your Cloistr identity" but offered no way
 * to do it, and the shared header showed no Sign In (it renders none when the
 * page passes signed-out auth without onSignIn). Both now open the shared
 * Cloistr sign-in dialog, the way Space does.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Login from './Login';

const auth: any = { login: vi.fn(), loading: false, loginWithPasskey: vi.fn(), loginWithNostr: vi.fn(), isWebAuthnAvailable: false, checkSignerSession: async () => 'none' };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@cloistr/ui', () => ({
  // Mirrors the shared Header's contract: Sign In exists only when onSignIn is given.
  Header: ({ auth }: any) => (auth?.onSignIn ? <button onClick={auth.onSignIn}>Sign In</button> : null),
  AuthProvider: ({ children }: any) => <>{children}</>,
  useNostrAuth: () => ({ signer: null, disconnect: vi.fn() }),
  LoginModal: ({ isOpen, mode, onClose }: any) => (isOpen
    ? <div role="dialog" aria-label="Cloistr sign-in">mode:{mode}<button onClick={onClose}>Close dialog</button></div>
    : null),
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

describe('passkey autofill and the Cloistr dialog (only one WebAuthn request may be pending)', () => {
  const signals: AbortSignal[] = [];
  beforeEach(() => {
    signals.length = 0;
    auth.isWebAuthnAvailable = true;
    auth.startPasskeyAutofill = vi.fn((signal: AbortSignal) => {
      signals.push(signal);
      return new Promise((resolve) => signal.addEventListener('abort', () => resolve('aborted')));
    });
  });
  afterEach(() => { auth.isWebAuthnAvailable = false; });

  it('pauses autofill when the dialog opens, so the dialog can ask for a passkey', async () => {
    render(<MemoryRouter><Login /></MemoryRouter>);
    await waitFor(() => expect(signals).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: /sign in with cloistr/i }));
    expect(signals[0].aborted).toBe(true);
    expect(signals[0].reason).toBe('paused');
  });

  it('re-arms autofill when the dialog closes without signing in', async () => {
    render(<MemoryRouter><Login /></MemoryRouter>);
    await waitFor(() => expect(signals).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[1].aborted).toBe(false);
  });
});
