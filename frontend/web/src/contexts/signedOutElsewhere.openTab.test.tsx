/**
 * A vault unlocked in an open tab, and the person signs out in another
 * Cloistr app: the tab signs out too, locks, and wipes the vault key. Before,
 * the open tab kept the vault open until it was reloaded.
 */
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import { setTestRuntimeConfig } from '@cloistr/collab-common/testing';
import { AuthProvider, useAuth } from './AuthContext';
import { VaultProvider, useVault } from './VaultContext';
import * as vaultCrypto from '../crypto/vault';

/** Signs out in another Cloistr app, the way @cloistr/ui stamps it. */
function signedOutElsewhere(at: number) {
  document.cookie = `cloistr_signed_out_at=${at}; path=/`;
}
vi.mock('../crypto/vault', async (original) => {
  const real = await original<typeof import('../crypto/vault')>();
  return { ...real, wipe: vi.fn(real.wipe) };
});
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

const PUBKEY = 'a'.repeat(64);
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function signer(signedIn: boolean) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = new URL(String(input)).pathname;
    if (path === '/api/v1/session') return json(200, signedIn ? { authenticated: true, pubkey: PUBKEY } : { authenticated: false });
    if (path === '/api/v1/users/me') return signedIn ? json(200, { pubkey: PUBKEY }) : json(401, {});
    return json(200, {});
  });
}

let stored = '';
let logout: any;

async function openUnlocked() {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter><AuthProvider><VaultProvider>{children}</VaultProvider></AuthProvider></MemoryRouter>
  );
  const { result } = renderHook(() => ({ auth: useAuth(), vault: useVault() }), { wrapper });
  await waitFor(() => expect(result.current.auth.loading).toBe(false), { timeout: 20_000 });
  expect(result.current.auth.user).not.toBeNull();
  await act(async () => { expect(await result.current.vault.unlock('a-password')).toBe(true); });
  expect(result.current.vault.isLocked).toBe(false);
  vi.mocked(vaultCrypto.wipe).mockClear();
  return result;
}

afterEach(() => { delete (window as any).__CLOISTR_CONFIG__; });
beforeEach(() => {
  // What the container serves at /config.js: it names the shared cookies.
  setTestRuntimeConfig({ signerUrl: 'https://signer.cloistr.xyz', environment: 'production' });
  localStorage.clear();
  vi.restoreAllMocks();
  delete axios.defaults.headers.common['Authorization'];
  document.cookie = 'cloistr_signed_out_at=; path=/; max-age=0';
  stored = '';
  vi.spyOn(axios, 'get').mockImplementation(async () => ({ data: { encrypted_data: stored, version: 1 } }) as any);
  vi.spyOn(axios, 'put').mockImplementation(async (_url, body: any) => {
    stored = body.encrypted_data;
    return { data: { version: body.version + 1 } } as any;
  });
  logout = vi.spyOn(axios, 'post').mockImplementation(async () => ({ data: {} }) as any);
});

function expectSignedOutAndWiped(result: Awaited<ReturnType<typeof openUnlocked>>) {
  expect(result.current.vault.isLocked).toBe(true);
  expect(result.current.vault.vaultData).toBeNull();
  expect(vaultCrypto.wipe).toHaveBeenCalled();
  expect(result.current.auth.user).toBeNull();
}

it('Vault password session: a sign-out in another app locks the open tab and wipes the key', async () => {
  localStorage.setItem('vault_token', 'saved-token');
  localStorage.setItem('vault_user', JSON.stringify({ id: 'u1', email: 'a@example.com' }));
  localStorage.setItem('vault_token_saved_at', String(Date.now() - 60_000));
  signer(false);
  const result = await openUnlocked();

  signedOutElsewhere(Date.now());
  await waitFor(() => expect(result.current.vault.isLocked).toBe(true), { timeout: 10_000 });
  expectSignedOutAndWiped(result);
  expect(localStorage.getItem('vault_token')).toBeNull();
  // The dropped token is ended on the server too.
  expect(logout).toHaveBeenCalledWith('/auth/logout', undefined, { headers: { Authorization: 'Bearer saved-token' } });
}, 60_000);

it('signer session: a sign-out in another app locks the open tab and wipes the key', async () => {
  signer(true);
  const result = await openUnlocked();
  expect(result.current.auth.sessionMode).toBe('signer');

  signedOutElsewhere(Date.now() + 1);
  await waitFor(() => expect(result.current.vault.isLocked).toBe(true), { timeout: 10_000 });
  expectSignedOutAndWiped(result);
  expect(localStorage.getItem('vault_session_mode')).toBeNull();
}, 60_000);

it('coming back to the tab notices the sign-out at once', async () => {
  signer(true);
  const result = await openUnlocked();
  signedOutElsewhere(Date.now() + 1);
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expectSignedOutAndWiped(result);
}, 60_000);

it('a sign-out from before this session began leaves the open tab alone', async () => {
  signedOutElsewhere(Date.now() - 60_000);
  signer(true);
  const result = await openUnlocked();
  await act(async () => { await new Promise((r) => setTimeout(r, 6_000)); });
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(result.current.vault.isLocked).toBe(false);
  expect(result.current.auth.user).not.toBeNull();
  expect(vaultCrypto.wipe).not.toHaveBeenCalled();
}, 60_000);
