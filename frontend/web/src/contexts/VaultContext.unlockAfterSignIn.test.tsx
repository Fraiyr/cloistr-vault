/**
 * vault-keys K2: unlockAfterSignIn is called straight after the sign-in call
 * returns, before the new session has reached this provider. It waits for
 * the sign-in to arrive, then opens the vault with that password, once.
 */
import React, { ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { type Mocked } from 'vitest';
import axios from 'axios';
import { VaultProvider, useVault } from './VaultContext';
import * as vaultCrypto from '../crypto/vault';

vi.mock('axios');
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});
let auth: { token: string | null; sessionMode: null; user: { id: string } | null };
vi.mock('./AuthContext', () => ({ useAuth: () => auth }));

const mockedAxios = axios as Mocked<typeof axios>;
const wrapper = ({ children }: { children: ReactNode }) => <VaultProvider>{children}</VaultProvider>;
const VAULT = { entries: [], folders: [] };

beforeEach(async () => {
  vi.clearAllMocks();
  auth = { token: null, sessionMode: null, user: null };
  const blob = await vaultCrypto.createInitialEnvelope(VAULT, 'Pass-word-1');
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: blob, version: 1 } });
});

async function signInWith(password: string) {
  const hook = renderHook(() => useVault(), { wrapper });
  let result: Promise<boolean>;
  act(() => { result = hook.result.current.unlockAfterSignIn(password); });
  // Nothing happens while the provider still sees no sign-in.
  expect(mockedAxios.get).not.toHaveBeenCalled();
  auth = { token: 'new-token', sessionMode: null, user: { id: 'u1' } };
  hook.rerender();
  let opened: boolean | undefined;
  await act(async () => { opened = await result!; });
  return { hook, opened };
}

it('opens the vault once the sign-in arrives', async () => {
  const { hook, opened } = await signInWith('Pass-word-1');
  expect(opened).toBe(true);
  await waitFor(() => expect(hook.result.current.isLocked).toBe(false));
  expect(hook.result.current.vaultData).toEqual(VAULT);
});

it('leaves the vault locked, without a wrong-password message, when the password does not open it', async () => {
  const toast = (await import('react-hot-toast')).default as any;
  const { hook, opened } = await signInWith('other');
  expect(opened).toBe(false);
  expect(hook.result.current.isLocked).toBe(true);
  expect(toast.error).not.toHaveBeenCalledWith('Invalid master password');
});

it('the ordinary unlock still refuses without a session', async () => {
  const { result } = renderHook(() => useVault(), { wrapper });
  await act(async () => { expect(await result.current.unlock('Pass-word-1')).toBe(false); });
  expect(mockedAxios.get).not.toHaveBeenCalled();
});
