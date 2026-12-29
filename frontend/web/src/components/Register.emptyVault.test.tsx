/**
 * vault-core R41: a new vault starts empty. It used to hold a favourited
 * "Welcome to Cloistr Vault" demo login pointing at https://cloistr.com,
 * which is not Cloistr's domain, and it hid the empty state from new users.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Register from './Register';
import * as vaultCrypto from '../crypto/vault';

const registerUser = vi.fn(async (..._args: unknown[]) => {});
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ register: registerUser, loading: false }),
}));
vi.mock('@cloistr/ui', () => ({ Header: () => null }));
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

const PASSWORD = 'Correct-horse-battery-9';

it('seals an empty vault at sign-up, with no demo item', async () => {
  const { container } = render(<MemoryRouter><Register /></MemoryRouter>);
  fireEvent.input(container.querySelector('input[name="email"]')!, { target: { value: 'new@example.com' } });
  fireEvent.input(container.querySelector('input[name="password"]')!, { target: { value: PASSWORD } });
  fireEvent.input(container.querySelector('input[name="confirmPassword"]')!, { target: { value: PASSWORD } });
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));

  await waitFor(() => expect(registerUser).toHaveBeenCalled(), { timeout: 20000 });
  const envelope = registerUser.mock.calls[0][2] as string;
  const vault = await vaultCrypto.unlockWithPassword<any>(envelope, PASSWORD, null);
  expect(vault.data).toEqual({ entries: [], folders: [] });
}, 60000);
