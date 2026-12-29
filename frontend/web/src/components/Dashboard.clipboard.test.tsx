/**
 * vault-core R24 on the dashboard: a copied password is cleared 30 s later;
 * a copied username is not.
 */
import React, { useEffect } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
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
const T = '2026-01-01T00:00:00.000Z';

function Unlocked() {
  const { unlock, isLocked } = useVault();
  useEffect(() => { void unlock(PASSWORD); }, []);
  return isLocked ? null : <Dashboard />;
}

it('clears a copied password after 30 s, and leaves a copied username', async () => {
  let clip = '';
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (t: string) => { clip = t; }, readText: async () => clip },
  });
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  const vault = { entries: [{ id: 'a', type: 'login', name: 'GitHub', fields: { username: 'me', password: 'hunter2' }, notes: '', favorite: false, created_at: T, updated_at: T }], folders: [] };
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: await vaultCrypto.createInitialEnvelope(vault, PASSWORD), version: 1 } });

  render(<MemoryRouter><CryptoProvider><VaultProvider><Unlocked /></VaultProvider></CryptoProvider></MemoryRouter>);
  const copyPassword = await screen.findAllByTitle('Copy password', {}, { timeout: 15000 });

  vi.useFakeTimers();
  try {
    fireEvent.click(copyPassword[0]);
    await act(async () => { await Promise.resolve(); });
    expect(clip).toBe('hunter2');
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(clip).toBe('');

    fireEvent.click(screen.getAllByTitle('Copy username')[0]);
    await act(async () => { await Promise.resolve(); });
    expect(clip).toBe('me');
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(clip).toBe('me');
  } finally {
    vi.useRealTimers();
  }
}, 60000);
