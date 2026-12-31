/**
 * vault-keys K1: when unlock cannot reach the server, the unlock screen says
 * so and that the password was not checked. It used to say "Invalid master
 * password" for the correct password. A wrong password still says so.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { type Mocked } from 'vitest';
import axios from 'axios';
import UnlockModal from './UnlockModal';
import { VaultProvider } from '../contexts/VaultContext';
import * as vaultCrypto from '../crypto/vault';

vi.mock('axios');
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ token: 'test-token', sessionMode: null, user: { id: 'u', email: 'a@example.com' }, logout: vi.fn() }),
}));
const mockedAxios = axios as Mocked<typeof axios>;
const PASSWORD = 'a-master-password';

async function submit(password: string) {
  render(<VaultProvider><UnlockModal /></VaultProvider>);
  fireEvent.change(await screen.findByPlaceholderText('Enter your master password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: /^unlock vault$/i }));
}

beforeEach(() => { vi.resetAllMocks(); });

it('says the server could not be reached, not that the password is wrong', async () => {
  mockedAxios.get.mockRejectedValue(Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK', request: {} }));
  await submit(PASSWORD);
  expect(await screen.findByText(/could not reach vault/i, {}, { timeout: 15000 })).toBeTruthy();
  expect(screen.queryByText('Invalid master password')).toBeNull();
}, 30000);

it.each([503, 500, 429])('a server that answers %i has not checked the password either', async (status) => {
  mockedAxios.get.mockRejectedValue(Object.assign(new Error('failed'), { isAxiosError: true, code: 'ERR_BAD_RESPONSE', response: { status, data: {} } }));
  await submit(PASSWORD);
  expect(await screen.findByText(/could not reach vault/i, {}, { timeout: 15000 })).toBeTruthy();
  expect(screen.queryByText('Invalid master password')).toBeNull();
  expect(screen.getByPlaceholderText('Enter your master password')).toHaveValue(PASSWORD); // still typed
}, 30000);

it('still says a wrong password is wrong', async () => {
  const blob = await vaultCrypto.createInitialEnvelope({ entries: [], folders: [] }, PASSWORD);
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: blob, version: 1 } });
  await submit('not-the-password');
  expect(await screen.findByText('Invalid master password', {}, { timeout: 15000 })).toBeTruthy();
}, 30000);
