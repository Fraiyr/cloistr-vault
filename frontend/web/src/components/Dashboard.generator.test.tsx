/**
 * vault-core R27: the password generator opens from the dashboard, not only
 * from inside an item. On its own it offers Copy and Close, and no "Use this
 * password", because nothing is waiting for one.
 */
import React, { useEffect } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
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
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ token: 'test-token', sessionMode: null, user: { id: 'u', email: 'a@example.com' } }),
}));
const mockedAxios = axios as Mocked<typeof axios>;
const PASSWORD = 'a-master-password';

function Harness() {
  const { unlock, isLocked } = useVault();
  useEffect(() => { void unlock(PASSWORD); }, []);
  return isLocked ? null : <Dashboard />;
}

it('opens the generator from the dashboard toolbar, with Copy and Close', async () => {
  mockedAxios.get.mockResolvedValue({
    data: { encrypted_data: await vaultCrypto.createInitialEnvelope({ entries: [], folders: [] }, PASSWORD), version: 1 },
  });
  render(<MemoryRouter><CryptoProvider><VaultProvider><Harness /></VaultProvider></CryptoProvider></MemoryRouter>);

  fireEvent.click(await screen.findByRole('button', { name: 'Generate password' }, { timeout: 15000 }));

  expect(screen.getByRole('button', { name: 'Copy password' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Use this password' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('button', { name: 'Copy password' })).toBeNull();
}, 30000);
