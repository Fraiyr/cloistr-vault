/**
 * A sign-out the signer never confirmed (it did not answer) leaves the shared
 * "signed out" marker. Opening Vault later, when the signer answers again,
 * used to sign the person straight back in from the signer session. Vault now
 * asks the signer again first and restores nothing, also when
 * the signer fails again.
 */
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';

let marked = false;
const retrySignOut = vi.fn(async (_url: string) => true);
const endSignerSession = vi.fn(async (_url: string) => true);
vi.mock('@cloistr/ui', async (original) => ({ ...(await original<any>()), isSignedOut: () => marked, retrySignOut: (url: string) => retrySignOut(url) }));
vi.mock('../services/signerSession', () => ({ endSignerSession: (url: string) => endSignerSession(url) }));
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

const PUBKEY = 'ab'.repeat(32);
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

async function open() {
  // The signer answers again, and its session is still alive.
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) =>
    String(input).endsWith('/api/v1/session') ? json({ authenticated: true, pubkey: PUBKEY }) : json({ pubkey: PUBKEY }));
  const wrapper = ({ children }: { children: React.ReactNode }) => <MemoryRouter><AuthProvider>{children}</AuthProvider></MemoryRouter>;
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 20_000 });
  return { result, fetchSpy };
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  retrySignOut.mockClear();
  endSignerSession.mockClear();
  marked = false;
});

it.each([
  ['the signer now confirms', true],
  ['the signer fails again', false],
])('after an unconfirmed sign-out, opening Vault finishes it and signs nobody in (%s)', async (_name, confirms) => {
  marked = true;
  retrySignOut.mockResolvedValue(confirms);
  const { result, fetchSpy } = await open();
  expect(retrySignOut).toHaveBeenCalledTimes(1);
  // A full sign-out would also end a newer sign-in made in another app.
  expect(endSignerSession).not.toHaveBeenCalled();
  expect(result.current.user).toBeNull();
  expect(result.current.sessionMode).toBeNull();
  const asked = fetchSpy.mock.calls.map((c) => String(c[0]));
  expect(asked.some((u) => u.endsWith('/api/v1/users/me'))).toBe(false);
});

it('with no unconfirmed sign-out, the signer session signs in as before', async () => {
  const { result } = await open();
  expect(retrySignOut).not.toHaveBeenCalled();
  expect(result.current.user?.pubkey).toBe(PUBKEY);
  expect(result.current.sessionMode).toBe('signer');
});
