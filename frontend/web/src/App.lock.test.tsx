/**
 * vault-keys K0d and K0e: a reload asks to unlock again and the key is never
 * stored; fifteen idle minutes lock the vault, and use puts that off.
 */
import React from 'react';
import { render, screen, act, fireEvent, waitFor, cleanup } from '@testing-library/react';
import axios from 'axios';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import * as vaultCrypto from './crypto/vault';

vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});
vi.mock('@cloistr/collab-common/config', async (original) => ({
  ...(await original<any>()),
  getServiceConfig: () => ({ signerUrl: 'https://signer.test', relayUrl: 'wss://relay.test' }),
}));

const PASSWORD = 'a-master-password';
const SECRET = 'stored-secret';
const MINUTE = 60_000;
const originalAdapter = axios.defaults.adapter;
let opened: any[];

beforeEach(async () => {
  (window as any).__CLOISTR_CONFIG__ = { signerUrl: 'https://signer.test', baseDomain: 'cloistr.invalid', environment: 'production' };
  localStorage.clear();
  sessionStorage.clear();
  const blob = await vaultCrypto.createInitialEnvelope({
    entries: [{
      id: 'e1', type: 'login', name: 'Private item', fields: { password: SECRET }, notes: '', favorite: false,
      created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
    }],
    folders: [],
  }, PASSWORD);
  axios.defaults.adapter = async (c) => (
    { data: { encrypted_data: blob, version: 1 }, status: 200, statusText: '', headers: {}, config: c });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
  localStorage.setItem('vault_token', 'token-1');
  localStorage.setItem('vault_token_saved_at', String(Date.now()));
  localStorage.setItem('vault_user', JSON.stringify({ id: 'a', email: 'a@example.invalid' }));
  window.history.replaceState(null, '', '/');

  opened = [];
  const real = vaultCrypto.unlockWithPassword;
  vi.spyOn(vaultCrypto, 'unlockWithPassword').mockImplementation(async (...args: any[]) => {
    const session = await (real as any)(...args);
    opened.push(session);
    return session;
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  axios.defaults.adapter = originalAdapter;
  delete axios.defaults.headers.common['Authorization'];
  delete (window as any).__CLOISTR_CONFIG__;
  vi.unstubAllGlobals();
});

const openPage = () => render(<BrowserRouter><App /></BrowserRouter>);
const lockScreen = () => screen.queryByText('Unlock Your Vault');

async function unlock() {
  fireEvent.change(await screen.findByLabelText('Master Password'), { target: { value: PASSWORD } });
  fireEvent.click(screen.getByRole('button', { name: 'Unlock Vault' }));
  await screen.findByText('Private item', {}, { timeout: 15_000 });
  expect(lockScreen()).toBeNull();
}

it('a reload asks to unlock again, and nothing stored opens the vault', async () => {
  const page = openPage();
  await unlock();

  const stored = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
  expect(stored).not.toContain(PASSWORD);
  expect(stored).not.toContain(SECRET);
  const { dek } = opened[0];
  expect(dek).toBeInstanceOf(Uint8Array);
  expect(dek.some((b: number) => b !== 0)).toBe(true);
  const bytes = Buffer.from(dek);
  for (const spelled of [bytes.toString('hex'), bytes.toString('base64'), bytes.toString('base64url'), Array.from(dek).join(',')]) {
    expect(stored).not.toContain(spelled);
  }

  // A reload keeps what is stored and nothing else.
  page.unmount();
  openPage();
  expect(await screen.findByText('Unlock Your Vault')).toBeTruthy();
  expect(screen.queryByText('Private item')).toBeNull();
}, 60_000);

/** Moves the clock and every timer on by `ms`. */
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

it('fifteen idle minutes lock the vault and wipe its key; use puts that off', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  openPage();
  await unlock();
  const { dek } = opened[0];

  await pass(14 * MINUTE);
  expect(lockScreen()).toBeNull();
  fireEvent.mouseDown(document.body);
  fireEvent.keyDown(document.body, { key: 'a' });
  fireEvent.click(document.body);
  await pass(14 * MINUTE);
  expect(lockScreen()).toBeNull();

  await pass(2 * MINUTE);
  await waitFor(() => expect(lockScreen()).toBeTruthy());
  expect(screen.queryByText('Private item')).toBeNull();
  expect(Array.from(dek as Uint8Array).every((b) => b === 0)).toBe(true);
}, 60_000);
