/**
 * Signing out: the person's keys are known beforehand, and another Vault tab
 * follows, also for an email account, which has no Cloistr session to end.
 */
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import { AuthProvider, useAuth } from './AuthContext';

vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});
const A = 'ab'.repeat(32);
const B = 'cd'.repeat(32);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const open = async () => {
  const { result } = renderHook(() => useAuth(), {
    wrapper: ({ children }: any) => <MemoryRouter><AuthProvider>{children}</AuthProvider></MemoryRouter>,
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
};
beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.spyOn(axios, 'post').mockResolvedValue({ data: {} });
});

it.each([['a list', [{ pubkey: A }, { pubkey: B }]], ['an object', { keys: [{ pubkey: A }, { pubkey: B }] }]])(
  'a signer session knows all keys of the person (%s)', async (_what, keys) => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.endsWith('/session')) return json({ authenticated: true, pubkey: A });
      if (url.endsWith('/users/me')) return json({ pubkey: A });
      return url.endsWith('/keys') ? json(keys) : json({}, 404);
    });
    const result = await open();
    await waitFor(() => expect(result.current.signerKeys).toEqual([A, B]));
  });

it('a tab of an email account signs out when another tab did', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({}, 401));
  localStorage.setItem('vault_token', 't');
  localStorage.setItem('vault_token_saved_at', String(Date.now()));
  localStorage.setItem('vault_user', JSON.stringify({ id: 'u', email: 'a@example.invalid' }));
  const result = await open();
  expect(result.current.user).not.toBeNull();
  // A session that merely ended in the other tab is not a sign-out here.
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'vault_token', newValue: null })); });
  expect(result.current.user).not.toBeNull();
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'vault_signed_out_at', newValue: '1' })); });
  expect(result.current.user).toBeNull();
  expect(localStorage.getItem('vault_token')).toBeNull();
});

it('signing out leaves the mark the other tabs follow', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({}, 401));
  const result = await open();
  await act(async () => { await result.current.logout(); });
  expect(Number(localStorage.getItem('vault_signed_out_at'))).toBeGreaterThan(0);
});

it('extension sign-in: an account switched while it asks is refused, and nothing is sent', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({}, 401));
  (window as any).nostr = { getPublicKey: async () => A, signEvent: async (e: any) => ({ ...e, pubkey: B, sig: 's' }) };
  const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { challenge: 'c' } });
  const result = await open();
  await act(async () => { await expect(result.current.loginWithNostr()).rejects.toThrow(/another account/); });
  expect(post.mock.calls.map(([u]) => u)).toEqual(['/auth/nostr/challenge']);
  delete (window as any).nostr;
});
