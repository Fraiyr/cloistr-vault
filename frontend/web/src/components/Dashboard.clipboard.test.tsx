/**
 * vault-core R24: whatever can be secret is cleared from the clipboard 30 s
 * after it was copied. Walks every field the item form really has, so a field
 * added there is covered from the start.
 */
import React, { useEffect } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { type Mocked } from 'vitest';
import axios from 'axios';
import Dashboard from './Dashboard';
import { typeConfig } from './VaultEntryModal';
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

let clip: string;
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

/** Opens the dashboard on these items, with a clipboard the test can read. */
async function open(entries: any[]) {
  clip = '';
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (t: string) => { clip = t; }, readText: async () => clip },
  });
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  mockedAxios.get.mockResolvedValue({ data: { encrypted_data: await vaultCrypto.createInitialEnvelope({ entries, folders: [] }, PASSWORD), version: 1 } });
  render(<MemoryRouter><CryptoProvider><VaultProvider><Unlocked /></VaultProvider></CryptoProvider></MemoryRouter>);
  await screen.findByRole('button', { name: 'Generate password' }, { timeout: 15000 });
}
const item = (type: string, fields: Record<string, string>, custom_fields: any[] = []) =>
  ({ id: 'a', type, name: 'The item', fields, custom_fields, notes: '', favorite: false, created_at: T, updated_at: T });

/** Copies with `button` and says whether the value is still there 30 s later. */
async function staysAfterCopy(button: HTMLElement, value?: string): Promise<boolean> {
  fireEvent.click(button);
  await tick(0);
  if (value !== undefined) expect(clip).toBe(value);
  const copied = clip;
  expect(copied).not.toBe('');
  await tick(29_000);
  expect(clip).toBe(copied);
  await tick(1_000);
  return clip === copied;
}
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

// The only fields that may stay on the clipboard.
const STAYS = ['url', 'username'];
const cases = Object.entries(typeConfig).flatMap(([type, { fields }]) => fields.map((key) => [type, key] as const));

it('the form has the fields this test is about', () => {
  expect(cases).toContainEqual(['card', 'cardNumber']);
  expect(cases).toContainEqual(['login', 'password']);
});

it.each(cases)('%s: a copied %s', async (type, key) => {
  await open([item(type, { [key]: 'JBSWY3DPEHPK3PXP' })]);
  fireEvent.click(screen.getByText('The item'));
  // The key of a one-time code is not on the page; the code made from it is.
  const copy = key === 'secret'
    ? await screen.findByTitle('Copy code')
    : await waitFor(() => {
      const button = document.getElementById(`detail-${key}`)?.parentElement?.querySelector<HTMLElement>('button[aria-label^="Copy "]');
      if (!button) throw new Error(`no copy button for ${key}`);
      return button;
    });
  if (key === 'secret') await screen.findByText(/^\d{3} ?\d{3}$/);
  vi.useFakeTimers();
  expect(await staysAfterCopy(copy, key === 'secret' ? undefined : 'JBSWY3DPEHPK3PXP')).toBe(STAYS.includes(key));
}, 60000);

it('custom fields are cleared whatever they are called', async () => {
  const custom = [{ label: 'Door PIN', value: '4711' }, { label: 'username', value: 'not-really' }];
  await open([item('note', {}, custom)]);
  fireEvent.click(screen.getByText('The item'));
  const buttons = await Promise.all(custom.map((c) => screen.findByRole('button', { name: `Copy ${c.label}` })));
  vi.useFakeTimers();
  for (const [i, c] of custom.entries()) expect(await staysAfterCopy(buttons[i], c.value)).toBe(false);
}, 60000);

it('the copy buttons in the list: password cleared, username left', async () => {
  await open([item('login', { username: 'me', password: 'hunter2' })]);
  vi.useFakeTimers();
  expect(await staysAfterCopy(screen.getAllByTitle('Copy password')[0], 'hunter2')).toBe(false);
  expect(await staysAfterCopy(screen.getAllByTitle('Copy username')[0], 'me')).toBe(true);
}, 60000);

it('a generated password is cleared, also after the generator is closed', async () => {
  await open([]);
  fireEvent.click(screen.getByRole('button', { name: 'Generate password' }));
  const copy = screen.getByRole('button', { name: 'Copy password' });
  vi.useFakeTimers();
  fireEvent.click(copy);
  await tick(0);
  expect(clip.length).toBeGreaterThan(7);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await tick(30_000);
  expect(clip).toBe('');
}, 60000);
