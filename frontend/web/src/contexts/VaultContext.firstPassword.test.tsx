/**
 * vault-keys K9: an account with no vault is asked to choose a master
 * password; unlock never creates a vault.
 */
import React, { ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { type Mocked } from 'vitest';
import axios from 'axios';
import { VaultProvider, useVault } from './VaultContext';
import * as vaultCrypto from '../crypto/vault';

vi.mock('axios');
vi.mock('../crypto/vault', async (original) => {
  const real = await original<any>();
  return { ...real, wipe: vi.fn(real.wipe) };
});
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});
vi.mock('./AuthContext', () => ({
  useAuth: () => ({ token: null, sessionMode: 'signer' }),
}));

const mockedAxios = axios as Mocked<typeof axios>;
const wrapper = ({ children }: { children: ReactNode }) => <VaultProvider>{children}</VaultProvider>;
// What the server sends for a signer-provisioned account: an empty row.
const NO_VAULT = { data: { encrypted_data: '', version: 1 } };

beforeEach(() => {
  vi.clearAllMocks();
});

it('K9.4: unlock with no vault creates nothing and asks for a new password', async () => {
  mockedAxios.get.mockResolvedValue(NO_VAULT);
  const { result } = renderHook(() => useVault(), { wrapper });

  let opened: boolean | undefined;
  await act(async () => { opened = await result.current.unlock('whatever-was-typed'); });

  expect(opened).toBe(false);
  expect(result.current.isLocked).toBe(true);
  expect(result.current.needsFirstPassword).toBe(true);
  expect(mockedAxios.put).not.toHaveBeenCalled();
});

it('K9.4: a 404 from the server is treated the same way', async () => {
  mockedAxios.get.mockRejectedValue({ response: { status: 404 } });
  const { result } = renderHook(() => useVault(), { wrapper });

  await act(async () => { expect(await result.current.unlock('x')).toBe(false); });
  expect(result.current.needsFirstPassword).toBe(true);
  expect(mockedAxios.put).not.toHaveBeenCalled();
});

it('K9.1: the lock screen learns there is no vault before anything is typed', async () => {
  mockedAxios.get.mockResolvedValue(NO_VAULT);
  const { result } = renderHook(() => useVault(), { wrapper });
  await waitFor(() => expect(result.current.needsFirstPassword).toBe(true));
});

it('K9.5: an account with a vault keeps the unlock screen', async () => {
  const blob = await vaultCrypto.createInitialEnvelope({ entries: [], folders: [] }, 'pw');
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: blob, version: 3 } });
  const { result } = renderHook(() => useVault(), { wrapper });
  await waitFor(() => expect(mockedAxios.get).toHaveBeenCalled());
  await act(async () => { await Promise.resolve(); });
  expect(result.current.needsFirstPassword).toBe(false);
});

it('creates the vault under the chosen password, saves it at once, and opens it', async () => {
  mockedAxios.get.mockResolvedValue(NO_VAULT);
  mockedAxios.put.mockResolvedValue({ data: { version: 2 } });
  const { result } = renderHook(() => useVault(), { wrapper });

  await act(async () => { expect(await result.current.createVault('Chosen-pass1')).toBe(true); });

  expect(result.current.isLocked).toBe(false);
  expect(result.current.needsFirstPassword).toBe(false);
  expect(mockedAxios.put).toHaveBeenCalledTimes(1);
  const body = mockedAxios.put.mock.calls[0][1] as any;
  expect(body.version).toBe(1);
  const reopened = await vaultCrypto.unlockWithPassword(body.encrypted_data, 'Chosen-pass1', null);
  expect(reopened.data).toEqual({ entries: [], folders: [] });
});

it('never replaces a vault that appeared before the new one was written', async () => {
  const blob = await vaultCrypto.createInitialEnvelope({ entries: [], folders: [] }, 'pw');
  mockedAxios.get
    .mockResolvedValueOnce(NO_VAULT) // the lock-screen look
    .mockResolvedValue({ data: { encrypted_data: blob, version: 2 } });
  const { result } = renderHook(() => useVault(), { wrapper });
  await waitFor(() => expect(result.current.needsFirstPassword).toBe(true));

  await act(async () => { expect(await result.current.createVault('Chosen-pass1')).toBe(false); });

  expect(mockedAxios.put).not.toHaveBeenCalled();
  expect(result.current.isLocked).toBe(true);
  expect(result.current.needsFirstPassword).toBe(false);
});

it('wipes the new key and stays locked when saving the new vault fails', async () => {
  mockedAxios.get.mockResolvedValue(NO_VAULT);
  mockedAxios.put.mockRejectedValue({ response: { status: 409 } });
  const wipe = vi.mocked(vaultCrypto.wipe);
  const { result } = renderHook(() => useVault(), { wrapper });

  await act(async () => { expect(await result.current.createVault('Chosen-pass1')).toBe(false); });

  expect(wipe).toHaveBeenCalledTimes(1);
  expect(result.current.isLocked).toBe(true);
  expect(result.current.needsFirstPassword).toBe(true);
});
