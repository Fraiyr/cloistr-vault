/**
 * vault-core R35: export warns, before writing anything, that the file holds
 * every password unencrypted. Before, Export downloaded at once.
 */
import React, { useEffect } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { type Mocked } from 'vitest';
import axios from 'axios';
import Dashboard from './Dashboard';
import { VaultProvider, useVault } from '../contexts/VaultContext';
import * as vaultCrypto from '../crypto/vault';
import { CryptoProvider } from '../contexts/CryptoContext';

vi.mock('axios');
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ token: 'test-token', sessionMode: null, user: { id: 'u', email: 'a@example.com' } }),
}));
const mockedAxios = axios as Mocked<typeof axios>;
const PASSWORD = 'a-master-password';
const T = '2026-01-01T00:00:00.000Z';

function Unlocked() {
  const { unlock, isLocked } = useVault();
  useEffect(() => { void unlock(PASSWORD); }, []);
  return isLocked ? null : <Dashboard />;
}

it('asks before writing a plain-text export, and writes it only when confirmed', async () => {
  const vault = {
    entries: [{ id: 'a', type: 'login', name: 'GitHub', fields: { password: 'p1' }, notes: '', favorite: false, created_at: T, updated_at: T }],
    folders: [],
  };
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: await vaultCrypto.createInitialEnvelope(vault, PASSWORD), version: 1 } });
  const createUrl = vi.fn(() => 'blob:x');
  (URL as any).createObjectURL = createUrl;
  (URL as any).revokeObjectURL = vi.fn();

  render(<MemoryRouter><CryptoProvider><VaultProvider><Unlocked /></VaultProvider></CryptoProvider></MemoryRouter>);
  fireEvent.click(await screen.findByTitle('Export vault', {}, { timeout: 15000 }));

  const dialog = await screen.findByRole('dialog', { name: /export/i });
  expect(dialog.textContent).toMatch(/plain text/i);
  expect(createUrl).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: /export/i })).toBeNull());
  expect(createUrl).not.toHaveBeenCalled();

  fireEvent.click(screen.getByTitle('Export vault'));
  fireEvent.click(await screen.findByRole('button', { name: 'Export plain-text file' }));
  expect(createUrl).toHaveBeenCalledTimes(1);
}, 60000);

it('keeps keyboard focus inside the warning, and Escape closes it', async () => {
  const vault = { entries: [{ id: 'a', type: 'login', name: 'GitHub', fields: {}, notes: '', favorite: false, created_at: T, updated_at: T }], folders: [] };
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: await vaultCrypto.createInitialEnvelope(vault, PASSWORD), version: 1 } });
  render(<MemoryRouter><CryptoProvider><VaultProvider><Unlocked /></VaultProvider></CryptoProvider></MemoryRouter>);
  const exportButton = await screen.findByTitle('Export vault', {}, { timeout: 15000 });
  fireEvent.click(exportButton);
  const dialog = await screen.findByRole('dialog', { name: /export/i });
  const cancel = screen.getByRole('button', { name: 'Cancel' });
  const confirm = screen.getByRole('button', { name: 'Export plain-text file' });

  await waitFor(() => expect(document.activeElement).toBe(cancel));
  fireEvent.keyDown(dialog, { key: 'Tab' });
  expect(document.activeElement).toBe(confirm);
  fireEvent.keyDown(dialog, { key: 'Tab' });
  expect(document.activeElement).toBe(cancel);
  fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(confirm);

  fireEvent.keyDown(dialog, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog', { name: /export/i })).toBeNull());
  expect(document.activeElement).toBe(exportButton);
}, 60000);
