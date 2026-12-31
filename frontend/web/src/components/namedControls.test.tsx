/**
 * vault-core R19, the screens the first pass missed: every field and icon
 * button in Settings, and the dashboard search box, has a name a screen reader
 * can say. A placeholder is not a label: it goes once something is typed.
 */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Settings from './Settings';
import Dashboard from './Dashboard';
import { CryptoProvider } from '../contexts/CryptoContext';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { pubkey: 'ab'.repeat(32), nostr_pubkey: 'ab'.repeat(32), auth_method: 'nostr' },
    sessionMode: 'vault',
    accountDeletionImpact: vi.fn().mockResolvedValue({ teams: [], shared_folders: [] }),
    listWebAuthnCredentials: vi.fn().mockResolvedValue([
      { credential_id: 'AQID', name: 'Laptop', created_at: '2026-12-01T00:00:00Z', last_used_at: null },
    ]),
    isWebAuthnAvailable: true,
    loading: false,
  }),
}));
vi.mock('../contexts/ReauthContext', () => ({ useConfirmIdentity: () => vi.fn() }));
vi.mock('../contexts/VaultContext', () => ({
  useVault: () => ({
    isLocked: false,
    saving: false,
    enrolledPasskeys: [],
    vaultData: { entries: [], folders: [] },
    registerDraft: () => () => {},
    drafts: [],
  }),
}));

/** Fields without a label, and buttons or links a screen reader cannot name. */
function unnamed(root: HTMLElement): string[] {
  const fields = Array.from(root.querySelectorAll<HTMLInputElement>('input, select, textarea'))
    .filter((e) => e.type !== 'hidden' && !e.labels?.length && !e.getAttribute('aria-label'))
    .map((e) => `field "${e.placeholder}"`);
  const controls = [...within(root).queryAllByRole('button'), ...within(root).queryAllByRole('link')]
    .filter((e) => !e.textContent?.trim() && !e.getAttribute('aria-label') && !e.getAttribute('title'))
    .map((e) => `${e.tagName.toLowerCase()} ${e.className}`);
  return [...fields, ...controls];
}

it('Settings: every field and button is named, also while adding and renaming a passkey', async () => {
  const { container } = render(<MemoryRouter><Settings /></MemoryRouter>);
  await screen.findByText('Laptop');
  fireEvent.click(screen.getByRole('button', { name: 'Add Passkey' }));
  fireEvent.click(screen.getByTitle('Rename'));
  expect(unnamed(container)).toEqual([]);
  expect(screen.getByLabelText('Passkey Name')).toHaveAttribute('placeholder', expect.stringContaining('YubiKey'));
  expect(screen.getByLabelText('NIP-05 Address')).toHaveAttribute('placeholder', 'alice@domain.com');
});

it('Dashboard: the search box is named', () => {
  render(<MemoryRouter><CryptoProvider><Dashboard /></CryptoProvider></MemoryRouter>);
  expect(screen.getByLabelText('Search vault')).toHaveAttribute('placeholder', 'Search vault...');
});
