/**
 * vault-core R34: an export brought back into Vault gives the same vault,
 * folders included. Before, the export had no folders and import could not
 * read Vault's own file at all.
 */
import React, { useEffect } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { type Mocked } from 'vitest';
import axios from 'axios';
import ImportModal from './ImportModal';
import { VaultProvider, useVault } from '../contexts/VaultContext';
import * as vaultCrypto from '../crypto/vault';
import { buildExport } from '../vaultExport';

vi.mock('axios');
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ token: 'test-token', sessionMode: null }),
}));
const mockedAxios = axios as Mocked<typeof axios>;
const PASSWORD = 'a-master-password';
const T = '2026-01-01T00:00:00.000Z';

const source = {
  folders: [
    { id: 'f-work', name: 'Work', created_at: T },
    { id: 'f-home', name: 'Home', created_at: T },
  ],
  entries: [
    { id: 'a', type: 'login', name: 'GitHub', fields: { username: 'me', password: 'p1', url: 'https://github.com' }, notes: 'n', favorite: true, folder_id: 'f-work', created_at: T, updated_at: T },
    { id: 'b', type: 'card', name: 'Visa', fields: { number: '4111', cvv: '123' }, notes: '', favorite: false, folder_id: 'f-home', created_at: T, updated_at: T,
      custom_fields: [{ label: 'PIN', value: '0000' }] },
    { id: 'c', type: 'note', name: 'Loose note', fields: {}, notes: 'secret', favorite: false, created_at: T, updated_at: T },
  ],
} as any;

function Unlocked() {
  const { unlock, isLocked } = useVault();
  useEffect(() => { void unlock(PASSWORD); }, []);
  return isLocked ? null : <ImportModal isOpen onClose={() => {}} />;
}

it('the export names every folder and files each item in one', () => {
  const out = buildExport(source);
  expect(out.folders.map((f) => f.name)).toEqual(['Work', 'Home']);
  expect(out.entries.map((e) => e.folder_id)).toEqual(['f-work', 'f-home', undefined]);
});

it('importing an export into an empty vault gives back the same items and folders', async () => {
  // The receiving vault already has a "Work" folder: it is reused, not doubled.
  const target = { entries: [], folders: [{ id: 'existing-work', name: 'Work', created_at: T }] };
  const blob = await vaultCrypto.createInitialEnvelope(target, PASSWORD);
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: blob, version: 1 } });
  mockedAxios.put.mockImplementation(async (_url, body: any) => ({ data: { version: body.version + 1 } }));

  const { container } = render(<VaultProvider><Unlocked /></VaultProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Cloistr Vault export' }, { timeout: 15000 }));
  const file = JSON.stringify(buildExport(source));
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [new File([file], 'cloistr-vault-export.json', { type: 'application/json' })] },
  });
  fireEvent.click(await screen.findByRole('button', { name: /^Import 3 items$/ }, { timeout: 15000 }));
  await waitFor(() => expect(screen.getByText('Import complete')).toBeTruthy(), { timeout: 15000 });

  const saved = mockedAxios.put.mock.calls.at(-1)![1] as { encrypted_data: string };
  const vault = (await vaultCrypto.unlockWithPassword<any>(saved.encrypted_data, PASSWORD, null)).data;
  const folderName = (id?: string) => vault.folders.find((f: any) => f.id === id)?.name;
  expect(vault.folders.map((f: any) => f.name).sort()).toEqual(['Home', 'Work']);
  expect(vault.entries.map((e: any) => [e.name, e.type, folderName(e.folder_id) ?? null])).toEqual([
    ['GitHub', 'login', 'Work'],
    ['Visa', 'card', 'Home'],
    ['Loose note', 'note', null],
  ]);
  const visa = vault.entries.find((e: any) => e.name === 'Visa');
  expect(visa.fields).toEqual({ number: '4111', cvv: '123' });
  expect(visa.custom_fields).toEqual([{ label: 'PIN', value: '0000' }]);
  expect(vault.entries.find((e: any) => e.name === 'GitHub').favorite).toBe(true);
}, 60000);

it('refuses a file over 50 MB before reading it, and says so', async () => {
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: await vaultCrypto.createInitialEnvelope({ entries: [], folders: [] }, PASSWORD), version: 1 } });
  const read = vi.spyOn(FileReader.prototype, 'readAsText');
  const { container } = render(<VaultProvider><Unlocked /></VaultProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Cloistr Vault export' }, { timeout: 15000 }));
  const big = new File(['{}'], 'huge.json', { type: 'application/json' });
  Object.defineProperty(big, 'size', { value: 60 * 1024 * 1024 });
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [big] } });
  expect(await screen.findByText(/up to 50 MB/)).toBeTruthy();
  expect(read).not.toHaveBeenCalled();
}, 60000);
