/**
 * vault-keys K3: an unlocked vault offers a Lock button that locks at once,
 * clearing the items from the page, without signing out.
 */
import React, { useEffect } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { type Mocked } from 'vitest';
import axios from 'axios';
import Dashboard from './Dashboard';
import { VaultProvider, useVault } from '../contexts/VaultContext';
import { CryptoProvider } from '../contexts/CryptoContext';
import * as vaultCrypto from '../crypto/vault';

vi.mock('axios');
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});
const logout = vi.fn();
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ token: 'test-token', sessionMode: null, user: { id: 'u', email: 'a@example.com' }, logout }),
}));
const mockedAxios = axios as Mocked<typeof axios>;
const PASSWORD = 'a-master-password';
const T = '2026-01-01T00:00:00.000Z';

function Harness() {
  const { unlock, isLocked } = useVault();
  useEffect(() => { void unlock(PASSWORD); }, []);
  return isLocked ? <p>vault is locked</p> : <Dashboard />;
}

async function renderUnlocked(entries: unknown[]) {
  mockedAxios.get.mockResolvedValue({
    data: { encrypted_data: await vaultCrypto.createInitialEnvelope({ entries, folders: [] }, PASSWORD), version: 1 },
  });
  render(<MemoryRouter><CryptoProvider><VaultProvider><Harness /></VaultProvider></CryptoProvider></MemoryRouter>);
}

it('locks the vault at once from the Lock button, without signing out', async () => {
  await renderUnlocked([{ id: 'a', type: 'login', name: 'GitHub', fields: { username: 'me', password: 'hunter2' }, notes: '', favorite: false, created_at: T, updated_at: T }]);
  const lockButton = await screen.findByRole('button', { name: 'Lock vault' }, { timeout: 15000 });
  expect(screen.getAllByText('GitHub').length).toBeGreaterThan(0);

  fireEvent.click(lockButton);

  await waitFor(() => expect(screen.getByText('vault is locked')).toBeInTheDocument());
  expect(screen.queryByText('GitHub')).not.toBeInTheDocument();
  expect(logout).not.toHaveBeenCalled();
}, 30000);

it('offers the Lock button on an empty vault too', async () => {
  await renderUnlocked([]);
  expect(await screen.findByRole('button', { name: 'Lock vault' }, { timeout: 15000 })).toBeInTheDocument();
}, 30000);
