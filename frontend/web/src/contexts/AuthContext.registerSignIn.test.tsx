/** vault-keys K2: sign-up keeps the session the server returns. */
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import { AuthProvider, useAuth } from './AuthContext';

vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <MemoryRouter>
      <AuthProvider>{children}</AuthProvider>
    </MemoryRouter>
  );
}

async function renderAuth() {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response('{}', { status: 401, headers: { 'Content-Type': 'application/json' } })
  );
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  delete axios.defaults.headers.common['Authorization'];
});

it('signs the new account in with the token sign-up returns', async () => {
  const result = await renderAuth();
  vi.spyOn(axios, 'post').mockResolvedValue({
    data: { token: 'new-token', user: { id: 'u1', email: 'new@example.com' }, recovery_codes: ['x'] },
    status: 201,
  });

  let signedIn: boolean | undefined;
  await act(async () => { signedIn = await result.current.register('new@example.com', 'Pass-word-1', 'blob'); });

  expect(signedIn).toBe(true);
  expect(result.current.user?.id).toBe('u1');
  expect(localStorage.getItem('vault_token')).toBe('new-token');
  expect(axios.defaults.headers.common['Authorization']).toBe('Bearer new-token');
}, 30000);

it('says to sign in when sign-up returns no session', async () => {
  const result = await renderAuth();
  vi.spyOn(axios, 'post').mockResolvedValue({ data: {}, status: 201 });

  let signedIn: boolean | undefined;
  await act(async () => { signedIn = await result.current.register('new@example.com', 'Pass-word-1', 'blob'); });

  expect(signedIn).toBe(false);
  expect(result.current.user).toBeNull();
  expect(localStorage.getItem('vault_token')).toBeNull();
}, 30000);
