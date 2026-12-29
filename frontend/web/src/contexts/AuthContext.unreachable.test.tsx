/**
 * vault-core R5: when the server cannot be reached, signing in or signing up
 * says so, instead of a bare "Login failed" that reads like a refusal.
 */
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { AuthProvider, useAuth } from './AuthContext';

vi.mock('react-hot-toast', () => {
  const t: any = vi.fn();
  t.success = vi.fn();
  t.error = vi.fn();
  return { __esModule: true, default: t };
});

const UNREACHABLE = 'Could not reach Vault. Check your connection and try again.';

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <MemoryRouter>
      <AuthProvider>{children}</AuthProvider>
    </MemoryRouter>
  );
}

// What axios rejects with when the request never got an answer.
function networkError() {
  return Promise.reject(Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK', request: {} }));
}

async function renderAuth() {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response('{}', { status: 401, headers: { 'Content-Type': 'application/json' } })
  );
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
}

describe('the server cannot be reached', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.mocked(toast.error).mockClear();
  });

  it('sign-in says the server could not be reached', async () => {
    const result = await renderAuth();
    vi.spyOn(axios, 'post').mockImplementation(networkError);

    await act(() => result.current.login('alice@example.com', 'pw-123-abc').catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith(UNREACHABLE);
  }, 30_000);

  it('sign-up says the server could not be reached', async () => {
    const result = await renderAuth();
    vi.spyOn(axios, 'post').mockImplementation(networkError);

    await act(() => result.current.register('alice@example.com', 'pw-123-abc', 'envelope').catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith(UNREACHABLE);
  }, 30_000);

  it('a refusal from the server still shows the server message', async () => {
    const result = await renderAuth();
    vi.spyOn(axios, 'post').mockImplementation(() =>
      Promise.reject(Object.assign(new Error('HTTP 401'), { response: { status: 401, data: { message: 'Invalid email or password' } } }))
    );

    await act(() => result.current.login('alice@example.com', 'pw-123-abc').catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith('Invalid email or password');
    expect(toast.error).not.toHaveBeenCalledWith(UNREACHABLE);
  }, 30_000);
});
