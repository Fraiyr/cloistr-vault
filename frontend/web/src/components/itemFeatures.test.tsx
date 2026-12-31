/**
 * vault-core T7: features that worked with no test holding them. Each test
 * drives the dashboard over the real vault context and encryption; only the
 * network is replaced.
 * R13 item types, R15 delete, R16 favourite, R20 search, R22 type filter,
 * R23 copy, R28 folders, R19 names in the details pane.
 */
import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import Dashboard from './Dashboard';
import { AuthProvider } from '../contexts/AuthContext';
import { CryptoProvider } from '../contexts/CryptoContext';
import { VaultProvider, useVault } from '../contexts/VaultContext';

vi.mock('react-hot-toast', () => {
  const mock: any = vi.fn();
  mock.success = vi.fn();
  mock.error = vi.fn();
  return { __esModule: true, default: mock };
});

let stored = '';
let copied: string[] = [];

function Opened() {
  const { isLocked, unlock, addEntry, addFolder } = useVault();
  const [ready, setReady] = React.useState(false);
  const seed = async () => {
    await unlock('A-master-password-1');
  };
  const fill = async () => {
    const boats = await addFolder('Boats');
    await addEntry({ type: 'login', name: 'Marina', fields: { username: 'skipper', password: 'pw-Marina-1', url: 'harbour.example' }, notes: '', favorite: false, folder_id: boats.id });
    await addEntry({ type: 'note', name: 'Door code', fields: {}, notes: 'Ask Pat', favorite: false });
    await addEntry({ type: 'card', name: 'Bank card', fields: { cardNumber: '4111', cvv: '123' }, notes: '', favorite: false });
    setReady(true);
  };
  if (isLocked) return <button onClick={seed}>unlock</button>;
  if (!ready) return <button onClick={fill}>fill</button>;
  return <Dashboard />;
}

async function open() {
  const user = userEvent.setup();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (t: string) => { copied.push(t); } },
  });
  render(
    <MemoryRouter><AuthProvider><CryptoProvider><VaultProvider><Opened /></VaultProvider></CryptoProvider></AuthProvider></MemoryRouter>
  );
  await user.click(await screen.findByRole('button', { name: 'unlock' }));
  await user.click(await screen.findByRole('button', { name: 'fill' }, { timeout: 30_000 }));
  await screen.findByPlaceholderText('Search vault...', undefined, { timeout: 30_000 });
  return user;
}

const listed = () => Array.from(document.querySelectorAll('.vault-item-title')).map((e) => e.textContent).sort();
const ALL = ['Bank card', 'Door code', 'Marina'];
const row = (name: string) => Array.from(document.querySelectorAll('.vault-item-title')).find((e) => e.textContent === name) as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.mocked(toast.success).mockClear();
  stored = '';
  copied = [];
  localStorage.setItem('vault_token', 't');
  localStorage.setItem('vault_user', JSON.stringify({ id: 'u1', email: 'a@example.com' }));
  vi.spyOn(axios, 'get').mockImplementation(async () => ({ data: { encrypted_data: stored, version: 1 } }) as any);
  vi.spyOn(axios, 'put').mockImplementation(async (_url, body: any) => {
    stored = body.encrypted_data;
    return { data: { version: body.version + 1 } } as any;
  });
});

it('search matches name, username and address, and says when nothing does (R20)', async () => {
  const user = await open();
  expect(listed()).toEqual(ALL);
  const search = screen.getByPlaceholderText('Search vault...');
  for (const words of ['marin', 'SKIPPER', 'harbour.example']) {
    await user.clear(search);
    await user.type(search, words);
    expect(listed()).toEqual(['Marina']);
  }
  await user.clear(search);
  await user.type(search, 'nothing like this');
  expect(listed()).toEqual([]);
  expect(screen.getByText('No results found')).toBeInTheDocument();
}, 60_000);

it('a type filter lists only that type (R22)', async () => {
  const user = await open();
  for (const [filter, names] of [['Logins', ['Marina']], ['Notes', ['Door code']], ['Cards', ['Bank card']], ['TOTP', []], ['All', ALL]] as const) {
    await user.click(screen.getByRole('button', { name: filter }));
    expect(listed()).toEqual([...names]);
  }
}, 60_000);

it('picking a folder lists only its items (R28)', async () => {
  const user = await open();
  await user.click(screen.getByText('Boats'));
  expect(listed()).toEqual(['Marina']);
  await user.click(screen.getByText('All Items'));
  expect(listed()).toEqual(ALL);
}, 60_000);

it('copies exactly the stored value and says so (R23); every detail control has a name (R19)', async () => {
  const user = await open();
  await user.click(row('Marina'));
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { copied.push(t); } } });
  await user.click(screen.getByRole('button', { name: 'Copy url' }));
  await user.click(screen.getAllByTitle('Copy username')[0]);
  await user.click(screen.getAllByTitle('Copy password')[0]);
  await waitFor(() => expect(copied).toEqual(['harbour.example', 'skipper', 'pw-Marina-1']));
  expect(toast.success).toHaveBeenCalledWith('Password copied to clipboard');

  const password = screen.getByLabelText('password');
  expect(password).toHaveAttribute('type', 'password');
  await user.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  for (const b of screen.getAllByRole('button')) {
    expect(b, b.outerHTML.slice(0, 120)).toHaveAccessibleName();
  }
}, 60_000);

it('a favourite is marked, and unmarked again (R16)', async () => {
  const user = await open();
  await user.click(row('Marina'));
  await user.click(screen.getByRole('button', { name: 'Favorite' }));
  await user.click(await screen.findByRole('button', { name: 'Favorites' }));
  await waitFor(() => expect(listed()).toEqual(['Marina']), { timeout: 20_000 });
  await user.click(await screen.findByRole('button', { name: 'Unfavorite' }));
  await waitFor(() => expect(listed()).toEqual([]), { timeout: 20_000 });
}, 60_000);

it('deleting asks once, then removes the item (R15)', async () => {
  const user = await open();
  await user.click(row('Marina'));
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  await user.click(await screen.findByRole('button', { name: 'Delete' }));
  expect(listed()).toEqual(ALL);
  await user.click(await screen.findByRole('button', { name: /confirm delete/i }));
  await waitFor(() => expect(listed()).toEqual(['Bank card', 'Door code']), { timeout: 20_000 });
}, 60_000);

it('offers five item types, each with its own fields (R13)', async () => {
  const user = await open();
  await user.click(screen.getByRole('button', { name: 'Add' }));
  const types = (await screen.findByText('Item Type')).parentElement!;
  for (const [type, fields] of [
    ['login', ['Website URL', 'Username', 'Password']],
    ['note', []],
    ['card', ['Card Number', 'Cardholder Name', 'Expiration (MM/YY)', 'CVV']],
    ['identity', ['First Name', 'Last Name', 'Email', 'Phone', 'Address']],
    ['TOTP', ['Issuer (e.g. GitHub)', 'Secret (base32)']],
  ] as const) {
    await user.click(within(types).getByRole('button', { name: type }));
    const shown = Array.from(document.querySelectorAll('label[for^="entry-field-"]')).map((l) => l.textContent);
    expect(shown).toEqual([...fields]);
  }
}, 60_000);
