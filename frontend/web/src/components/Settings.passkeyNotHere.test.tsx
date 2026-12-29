/**
 * vault-keys K7: turning on passkey unlock for a passkey this device does not
 * hold used to fail with no message, because every refused prompt was read
 * as "the person cancelled". An instant refusal now says what happened; a
 * refusal after the prompt was up a while is still a quiet cancel.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import Settings from './Settings';
import { PrfCancelledError } from '../crypto/prf';

vi.mock('react-hot-toast', () => {
  const t: any = vi.fn();
  t.success = vi.fn();
  t.error = vi.fn();
  return { __esModule: true, default: t };
});
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u', email: 'a@example.com', auth_method: 'email' },
    verifyNIP05: vi.fn(),
    lookupNIP05: vi.fn(),
    registerWebAuthnCredential: vi.fn(),
    listWebAuthnCredentials: vi.fn().mockResolvedValue([
      { id: '1', credential_id: 'cred-elsewhere', name: 'Phone', created_at: '2026-01-01T00:00:00Z', backup_eligible: false, backup_state: false },
    ]),
    deleteWebAuthnCredential: vi.fn(),
    updateWebAuthnCredential: vi.fn(),
    isWebAuthnAvailable: true,
    loading: false,
  }),
}));
vi.mock('../contexts/ReauthContext', () => ({ useConfirmIdentity: () => vi.fn() }));
const enrollPasskeyUnlock = vi.fn();
vi.mock('../contexts/VaultContext', () => ({
  useVault: () => ({ isLocked: false, enrolledPasskeys: [], enrollPasskeyUnlock, revokePasskeyUnlock: vi.fn() }),
}));

const NOT_HERE = "This device doesn't have that passkey. Use the device or security key it was made on, or add a passkey on this device.";

beforeEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

async function tryEnable() {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Use to unlock vault' }));
  await waitFor(() => expect(enrollPasskeyUnlock).toHaveBeenCalledWith('cred-elsewhere', 'Phone'));
}

it('says the device lacks the passkey when the prompt is refused at once', async () => {
  enrollPasskeyUnlock.mockRejectedValue(new PrfCancelledError('Passkey prompt was dismissed'));
  await tryEnable();
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(NOT_HERE));
});

it('stays quiet when the person dismissed a prompt that was up for a while', async () => {
  let now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  enrollPasskeyUnlock.mockImplementation(async () => {
    now += 4000; // the prompt was open four seconds
    throw new PrfCancelledError('Passkey prompt was dismissed');
  });
  await tryEnable();
  await new Promise((r) => setTimeout(r, 20));
  expect(toast.error).not.toHaveBeenCalled();
});
