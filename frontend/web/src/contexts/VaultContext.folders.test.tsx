/** vault-core R29/R30 in the vault itself. */
import React, { ReactNode } from 'react';
import { renderHook, act } from '@testing-library/react';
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
vi.mock('./AuthContext', () => ({ useAuth: () => ({ token: 'test-token', sessionMode: null }) }));

const mockedAxios = axios as Mocked<typeof axios>;
const wrapper = ({ children }: { children: ReactNode }) => <VaultProvider>{children}</VaultProvider>;
const T = '2026-01-01T00:00:00.000Z';
const entry = (id: string, folder_id?: string) => ({
  id, type: 'login' as const, name: id, fields: {}, notes: '', favorite: false, created_at: T, updated_at: T, folder_id,
});

async function openWith(vault: unknown) {
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: await vaultCrypto.createInitialEnvelope(vault, 'pw'), version: 1 } });
  mockedAxios.put.mockResolvedValue({ data: { version: 2 } });
  const hook = renderHook(() => useVault(), { wrapper });
  await act(async () => { await hook.result.current.unlock('pw'); });
  return hook;
}

it('R29: renaming keeps the folder id, so its items stay in it', async () => {
  const { result } = await openWith({ folders: [{ id: 'f1', name: 'Work', created_at: T }], entries: [entry('a', 'f1')] });
  await act(async () => { await result.current.renameFolder('f1', '  Office  '); });
  expect(result.current.vaultData?.folders).toEqual([{ id: 'f1', name: 'Office', created_at: T }]);
  expect(result.current.vaultData?.entries[0].folder_id).toBe('f1');
  expect(mockedAxios.put).toHaveBeenCalledTimes(1);
});

it('R30: deleting keeps the items, with no folder', async () => {
  const { result } = await openWith({ folders: [{ id: 'f1', name: 'Work', created_at: T }], entries: [entry('a', 'f1'), entry('b')] });
  await act(async () => { await result.current.deleteFolder('f1'); });
  expect(result.current.vaultData?.folders).toEqual([]);
  expect(result.current.vaultData?.entries.map((e) => [e.id, e.folder_id ?? null])).toEqual([['a', null], ['b', null]]);
});
