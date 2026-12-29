/** vault-keys K9.1–K9.3 and K9.5 on the lock screen. */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import UnlockModal from './UnlockModal';

const createVault = vi.fn(async () => true);
let needsFirstPassword = true;
vi.mock('../contexts/VaultContext', () => ({
  useVault: () => ({
    isLocked: true,
    unlock: vi.fn(),
    unlockWithPasskey: vi.fn(),
    passkeyUnlockAvailable: false,
    loading: false,
    needsFirstPassword,
    createVault,
  }),
}));
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ logout: vi.fn(), user: { display_name: 'npub1abc' } }),
}));

beforeEach(() => {
  createVault.mockClear();
  needsFirstPassword = true;
});

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

it('K9.1/K9.3: shows the choose screen with the cannot-recover warning, not the unlock form', () => {
  render(<UnlockModal />);
  expect(screen.getByRole('heading', { name: 'Choose a master password' })).toBeInTheDocument();
  expect(screen.getByText(/Cloistr cannot recover this password/)).toBeInTheDocument();
  expect(screen.queryByText('Unlock Your Vault')).not.toBeInTheDocument();
});

it('K9.2: does not create the vault when the two entries differ', () => {
  render(<UnlockModal />);
  type('Master password', 'Chosen-pass1');
  type('Type it again', 'Chosen-pass2');
  fireEvent.click(screen.getByRole('button', { name: 'Create vault' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match');
  expect(createVault).not.toHaveBeenCalled();
});

it('K9.2: refuses a weak password with the sign-up rules', () => {
  render(<UnlockModal />);
  type('Master password', 'short');
  type('Type it again', 'short');
  fireEvent.click(screen.getByRole('button', { name: 'Create vault' }));
  expect(screen.getByRole('alert')).toHaveTextContent('at least 8 characters');
  expect(createVault).not.toHaveBeenCalled();
});

it('K9.2: creates the vault when both entries match', () => {
  render(<UnlockModal />);
  type('Master password', 'Chosen-pass1');
  type('Type it again', 'Chosen-pass1');
  fireEvent.click(screen.getByRole('button', { name: 'Create vault' }));
  expect(createVault).toHaveBeenCalledWith('Chosen-pass1');
});

it('K9.5: an account with a vault sees the unlock form as before', () => {
  needsFirstPassword = false;
  render(<UnlockModal />);
  expect(screen.getByText('Unlock Your Vault')).toBeInTheDocument();
  expect(screen.queryByText('Choose a master password')).not.toBeInTheDocument();
});
