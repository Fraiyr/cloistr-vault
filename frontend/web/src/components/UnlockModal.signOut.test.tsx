/**
 * vault-core R10 from the lock screen: "Sign out and use a different account"
 * must also end the Cloistr signer session. It only cleared Vault's own
 * session, so the signer signed the person straight back in on the next load
 * and a different account (or the Nostr sign-in) could never be reached.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import UnlockModal from './UnlockModal';

const logout = vi.fn();
const endSignerSession = vi.fn(async (_url: string) => {});
vi.mock('../services/signerSession', () => ({ endSignerSession: (url: string) => endSignerSession(url) }));
vi.mock('@cloistr/collab-common/config', () => ({ getServiceConfig: () => ({ signerUrl: 'https://signer.example' }) }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ logout, user: { display_name: 'npub1abc' } }) }));
vi.mock('../contexts/VaultContext', () => ({
  useVault: () => ({ isLocked: true, unlock: vi.fn(), unlockWithPasskey: vi.fn(), passkeyUnlockAvailable: false, loading: false }),
}));

it('signs out of Vault and of the Cloistr signer', async () => {
  render(<UnlockModal />);
  fireEvent.click(screen.getByRole('button', { name: /sign out and use a different account/i }));
  expect(logout).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(endSignerSession).toHaveBeenCalledWith('https://signer.example'));
});
