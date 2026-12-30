/**
 * vault-core R21: search finds words in an item's notes.
 * vault-core R17: a Favorites filter lists only favourites.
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
const T = '2026-01-01T00:00:00.000Z';
const item = (id: string, name: string, extra: object = {}) => ({
  id, type: 'login', name, fields: {}, notes: '', favorite: false, created_at: T, updated_at: T, ...extra,
});

function Harness() {
  const { unlock, isLocked } = useVault();
  useEffect(() => { void unlock(PASSWORD); }, []);
  return isLocked ? null : <Dashboard />;
}

async function renderVault() {
  const vault = {
    entries: [
      item('a', 'Marina', { notes: 'The spare boat key is under the mat' }),
      item('b', 'Bank', { favorite: true }),
      item('c', 'Email'),
    ],
    folders: [],
  };
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: await vaultCrypto.createInitialEnvelope(vault, PASSWORD), version: 1 } });
  render(<MemoryRouter><CryptoProvider><VaultProvider><Harness /></VaultProvider></CryptoProvider></MemoryRouter>);
  return screen.findByPlaceholderText('Search vault...', {}, { timeout: 15000 });
}

/** Names in the item list, not the details panel. */
function listed(): string[] {
  return Array.from(document.querySelectorAll('.vault-item .vault-item-title')).map((el) => el.textContent ?? '');
}

it('R21: finds an item by words in its notes', async () => {
  const search = await renderVault();
  fireEvent.change(search, { target: { value: 'boat key' } });
  expect(listed()).toEqual(['Marina']);
}, 30000);

it('R17: the Favorites filter lists only favourites, and turns off again', async () => {
  await renderVault();
  const favorites = screen.getByRole('button', { name: 'Favorites' });
  fireEvent.click(favorites);
  expect(favorites).toHaveAttribute('aria-pressed', 'true');
  expect(listed()).toEqual(['Bank']);
  fireEvent.click(favorites);
  expect(listed().sort()).toEqual(['Bank', 'Email', 'Marina']);
}, 30000);
