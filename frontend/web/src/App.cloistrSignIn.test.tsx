/**
 * "Sign in with Cloistr" with the real @cloistr/ui window. After a passkey or a
 * Lightning wallet that window just closes, as it does on Cancel, so a stand-in
 * for it hid that Vault's page stayed on the sign-in as if nothing had happened.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import axios from 'axios';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { BrowserRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import App from './App';

// The window decides whether to offer a passkey when its module loads.
vi.hoisted(() => { (globalThis as any).PublicKeyCredential = function PublicKeyCredential() {}; });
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

// A real key: the shared package checks the signature an extension gives.
const SECRET = generateSecretKey();
const PUBKEY = getPublicKey(SECRET);
const API = 'https://signer.test/api/v1';
const originalAdapter = axios.defaults.adapter;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The signer's cookie: set by a finished sign-in. */
let session: boolean;
let sessionCheck: () => Promise<Response>;
let logins: any[];

beforeEach(() => {
  (window as any).__CLOISTR_CONFIG__ = { signerUrl: 'https://signer.test', baseDomain: 'cloistr.invalid', environment: 'production' };
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  session = false;
  logins = [];
  sessionCheck = async () => json(session ? { authenticated: true, pubkey: PUBKEY } : { authenticated: false });
  vi.stubGlobal('fetch', vi.fn(async (input: any) => {
    switch (String(input)) {
      case `${API}/session`: return sessionCheck();
      case `${API}/users/me`: return session ? json({ pubkey: PUBKEY, display_name: 'Pat' }) : json({}, 401);
      case `${API}/users/login`:
        session = true;
        return json({ token: 'jwt', user: {} });
      case `${API}/users/passkey/login/begin`:
        return json({ session_id: 's1', publicKey: { challenge: 'AAAA' } });
      case `${API}/users/passkey/login/finish`:
        session = true;
        return json({ token: 'jwt' });
      default: return json({}, 404);
    }
  }));
  axios.defaults.adapter = async (c) => {
    const ok = (data: unknown) => ({ data, status: 200, statusText: '', headers: {}, config: c });
    if (c.url === '/auth/nostr/challenge') return ok({ challenge: 'c1' });
    if (c.url === '/auth/login') {
      logins.push(JSON.parse(c.data));
      return ok({ token: 'token-1', user: { id: 'a', nostr_pubkey: PUBKEY } });
    }
    return ok({ encrypted_data: null, version: 1 });
  };
  Object.defineProperty(navigator, 'credentials', {
    configurable: true,
    value: {
      get: vi.fn(async ({ mediation, signal }: any) => {
        // Vault's own autofill request: waits until it is cancelled.
        if (mediation === 'conditional') {
          return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))));
        }
        const b = new Uint8Array([1]).buffer;
        return { id: 'x', rawId: b, type: 'public-key', response: { authenticatorData: b, clientDataJSON: b, signature: b, userHandle: null } };
      }),
    },
  });
  window.history.replaceState(null, '', '/login');
});

afterEach(() => {
  cleanup();
  axios.defaults.adapter = originalAdapter;
  delete axios.defaults.headers.common['Authorization'];
  delete (window as any).__CLOISTR_CONFIG__;
  delete (window as any).nostr;
  delete (navigator as any).credentials;
  vi.unstubAllGlobals();
});

const modal = () => document.querySelector('.cloistr-modal');
/** A choice in the window, by the words it starts with. */
const choose = async (words: RegExp) => fireEvent.click(await within(modal() as HTMLElement).findByRole('button', { name: words }));
const button = (name: RegExp) => screen.findByRole('button', { name });

async function openWindow() {
  render(<BrowserRouter><App /></BrowserRouter>);
  fireEvent.click(await button(/^sign in with cloistr$/i));
  await waitFor(() => expect(modal()).toBeTruthy());
}
async function vaultIsOpen() {
  await waitFor(() => expect(window.location.pathname).toBe('/'));
  expect(screen.queryByText('Welcome to Cloistr Vault')).toBeNull();
}

it('passkey: the page goes on to the vault by itself', async () => {
  await openWindow();
  await choose(/other|more|advanced/i);
  await choose(/^passkey/i);
  await vaultIsOpen();
  expect(localStorage.getItem('vault_session_mode')).toBe('signer');
}, 30_000);

it('password: the page goes on to the vault by itself', async () => {
  await openWindow();
  await choose(/^sign in/i);
  fireEvent.change(modal()!.querySelector('input:not([type=password])')!, { target: { value: 'pat' } });
  fireEvent.change(modal()!.querySelector('input[type=password]')!, { target: { value: 'secret-pw' } });
  fireEvent.submit(modal()!.querySelector('form')!);
  await vaultIsOpen();
}, 30_000);

it('browser extension: signs in to Vault with it, and leaves no connection behind', async () => {
  const signEvent = vi.fn(async (e: any) => finalizeEvent(e, SECRET));
  (window as any).nostr = { getPublicKey: async () => PUBKEY, signEvent };
  await openWindow();
  await choose(/other|more|advanced/i);
  await choose(/extension/i);
  await vaultIsOpen();
  expect(logins).toHaveLength(1);
  expect(JSON.parse(logins[0].signed_event)).toMatchObject({ kind: 22242, tags: [['challenge', 'c1'], ['cloistr-vault-origin', window.location.origin]] });
  expect(Object.keys(localStorage).filter((k) => k.startsWith('cloistr:auth:'))).toEqual([]);
}, 30_000);

it('closing it without signing in stays on the sign-in page, with what was typed', async () => {
  render(<BrowserRouter><App /></BrowserRouter>);
  fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: 'pat@example.invalid' } });
  fireEvent.click(await button(/^sign in with cloistr$/i));
  await waitFor(() => expect(modal()).toBeTruthy());
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(window.location.pathname).toBe('/login');
  expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe('pat@example.invalid');
  expect(toast.error).not.toHaveBeenCalled();
}, 30_000);

it('Cancel while the signer is asked: a late answer signs nobody in', async () => {
  await openWindow();
  let answer!: (r: Response) => void;
  sessionCheck = () => new Promise((resolve) => { answer = resolve; });
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(await button(/^cancel$/i));
  expect(screen.queryByRole('dialog')).toBeNull();
  session = true;
  answer(json({ authenticated: true, pubkey: PUBKEY }));
  await new Promise((r) => setTimeout(r, 200));
  expect(window.location.pathname).toBe('/login');
  expect(localStorage.getItem('vault_session_mode')).toBeNull();
}, 30_000);

it('a signer that does not answer is said, and the sign-in page stays', async () => {
  await openWindow();
  sessionCheck = async () => { throw new TypeError('Failed to fetch'); };
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not check your Cloistr sign-in. Try again.'), { timeout: 20_000 });
  expect(await button(/^sign in with cloistr$/i)).toBeTruthy();
}, 30_000);
