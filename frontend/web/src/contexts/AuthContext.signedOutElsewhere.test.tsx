/**
 * A sign-out in another Cloistr app, while Vault was closed, also signs Vault
 * out: on opening, Vault drops its saved session if @cloistr/ui's
 * signedOutAt() is later than when Vault saved it. Before, opening Vault
 * brought the person back in from its own saved token.
 */
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import { AuthProvider, useAuth } from './AuthContext';

/** Signs out in another Cloistr app, the way @cloistr/ui stamps it. */
function signedOutElsewhere(at: number) {
  document.cookie = `cloistr_signed_out_at=${at}; path=/`;
}
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

const USER = { id: 'u1', email: 'a@example.com' };

function saved(at: number | null) {
  localStorage.setItem('vault_token', 'saved-token');
  localStorage.setItem('vault_user', JSON.stringify(USER));
  if (at !== null) localStorage.setItem('vault_token_saved_at', String(at));
}

async function open() {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    new Response(JSON.stringify({ authenticated: false }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const wrapper = ({ children }: { children: React.ReactNode }) => <MemoryRouter><AuthProvider>{children}</AuthProvider></MemoryRouter>;
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 20_000 });
  return result;
}

afterEach(() => { delete (window as any).__CLOISTR_CONFIG__; });
beforeEach(() => {
  // What the container serves at /config.js: it names the shared cookies.
  (window as any).__CLOISTR_CONFIG__ = { signerUrl: 'https://signer.cloistr.xyz', environment: 'production' };
  localStorage.clear();
  vi.restoreAllMocks();
  delete axios.defaults.headers.common['Authorization'];
  document.cookie = 'cloistr_signed_out_at=; path=/; max-age=0';
});

it('signed out elsewhere after Vault saved its session: opening Vault is signed out, nothing kept', async () => {
  saved(1_000);
  signedOutElsewhere(2_000);
  const result = await open();
  expect(result.current.user).toBeNull();
  expect(result.current.token).toBeNull();
  expect(localStorage.getItem('vault_token')).toBeNull();
  expect(localStorage.getItem('vault_user')).toBeNull();
  expect(axios.defaults.headers.common['Authorization']).toBeUndefined();
});

it('a sign-out from before Vault saved its session does not touch it', async () => {
  saved(3_000);
  signedOutElsewhere(2_000);
  const result = await open();
  expect(result.current.user?.id).toBe('u1');
  expect(result.current.token).toBe('saved-token');
});

it('a session saved before Vault recorded when (older build) counts as saved now, once', async () => {
  saved(null);
  signedOutElsewhere(2_000);
  const result = await open();
  expect(result.current.user?.id).toBe('u1');
  expect(Number(localStorage.getItem('vault_token_saved_at'))).toBeGreaterThan(2_000);
});

it('signing in records when the session was saved', async () => {
  const result = await open();
  vi.spyOn(axios, 'post').mockResolvedValue({ data: { token: 't2', user: USER }, status: 200 });
  const before = Date.now();
  await act(async () => { await result.current.login('a@example.com', 'Pass-word-1'); });
  expect(Number(localStorage.getItem('vault_token_saved_at'))).toBeGreaterThanOrEqual(before);
}, 30_000);
