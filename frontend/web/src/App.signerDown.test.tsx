/**
 * The signer does not answer, and somebody signs in with email and password,
 * which does not need it. They get their vault, not the signer's error screen.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import axios from 'axios';
import { BrowserRouter } from 'react-router-dom';
import App from './App';

vi.mock('@cloistr/collab-common/config', async (original) => ({
  ...(await original<any>()),
  getServiceConfig: () => ({ signerUrl: 'https://signer.test', relayUrl: 'wss://relay.test' }),
}));

const originalAdapter = axios.defaults.adapter;
const sessionQuestions = () =>
  vi.mocked(fetch).mock.calls.filter(([u]) => String(u).startsWith('https://signer.test/api/v1/session')).length;

beforeEach(() => {
  (window as any).__CLOISTR_CONFIG__ = { signerUrl: 'https://signer.test', baseDomain: 'cloistr.invalid', environment: 'production' };
  localStorage.clear();
  axios.defaults.adapter = async (c) => ({
    data: c.url === '/auth/login' ? { token: 'token-1', user: { id: 'a', email: 'a@example.invalid' } } : {},
    status: 200, statusText: '', headers: {}, config: c,
  });
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
  window.history.replaceState(null, '', '/login');
});
afterEach(() => {
  cleanup();
  axios.defaults.adapter = originalAdapter;
  delete axios.defaults.headers.common['Authorization'];
  vi.unstubAllGlobals();
});

it('opens the vault after a password sign-in, and does not ask the signer again', async () => {
  const { container } = render(<BrowserRouter><App /></BrowserRouter>);
  await waitFor(() => expect(container.querySelector('input[name=email]')).toBeTruthy(), { timeout: 15000 });
  fireEvent.change(container.querySelector('input[name=email]')!, { target: { value: 'a@example.invalid' } });
  fireEvent.change(container.querySelector('input[name=password]')!, { target: { value: 'Some-password-1' } });
  fireEvent.click(container.querySelector('form button[type=submit]')!);

  await waitFor(() => expect(localStorage.getItem('vault_token')).toBe('token-1'), { timeout: 20000 });
  expect(await screen.findByLabelText('Master Password')).toBeTruthy();

  // Coming back to the tab asks again only while the error stands; an answer
  // now could put the signer's person in place of this one.
  const asked = sessionQuestions();
  expect(asked).toBeGreaterThan(0);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
  expect(sessionQuestions()).toBe(asked);
}, 60000);
