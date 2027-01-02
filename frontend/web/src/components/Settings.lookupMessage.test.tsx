/** An address that cannot be checked: Settings shows the server's own words. */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Settings from './Settings';

const words = 'This NIP-05 address could not be checked';
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'a', nostr_pubkey: 'ab'.repeat(32) }, sessionMode: 'vault', isWebAuthnAvailable: false,
    lookupNIP05: vi.fn(async () => { throw { response: { data: { code: 'RESOURCE_NOT_FOUND', message: words } } }; }),
    listWebAuthnCredentials: vi.fn(async () => []), verifyNIP05: vi.fn(), deleteAccount: vi.fn(), accountDeletionImpact: vi.fn(),
  }),
}));
vi.mock('../contexts/VaultContext', () => ({ useVault: () => ({ isLocked: false, vaultData: { entries: [], folders: [] }, enrolledPasskeys: [] }) }));
vi.mock('../contexts/ReauthContext', () => ({ useConfirmIdentity: () => vi.fn() }));

it('shows why the lookup did not work', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  const look = await screen.findByTitle('Look up this NIP-05 address');
  fireEvent.change(look.parentElement!.querySelector('input')!, { target: { value: 'a@b.example' } });
  fireEvent.click(look);
  expect(await screen.findByText(words)).toBeTruthy();
});
