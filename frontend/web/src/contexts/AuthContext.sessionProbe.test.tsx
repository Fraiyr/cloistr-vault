/**
 * VAULT-03: the signed-out page asked the signer /api/v1/users/me and got a
 * 401, which the audit counts as a broken page. The signer's
 * /api/v1/session answers 200 either way, so Vault asks it first and calls
 * users/me only when there is a session. A signer 5xx is a hiccup, not a
 * sign-out: it retries and ends on "Try again", keeping the signer mode.
 */
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';

vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

const PUBKEY = 'ab'.repeat(32);
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function signer(answers: Record<string, () => Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
    const url = String(input);
    for (const [path, answer] of Object.entries(answers)) if (url.endsWith(path)) return answer();
    return json(404, {});
  });
}

async function settle() {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter><AuthProvider>{children}</AuthProvider></MemoryRouter>
  );
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 20_000 });
  return result;
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

it('signed out: asks /api/v1/session only, and never calls users/me', async () => {
  const fetchSpy = signer({ '/api/v1/session': () => json(200, { authenticated: false }) });
  const result = await settle();
  const urls = fetchSpy.mock.calls.map((c) => String(c[0]));
  expect(urls.some((u) => u.endsWith('/api/v1/session'))).toBe(true);
  expect(urls.some((u) => u.endsWith('/api/v1/users/me'))).toBe(false);
  expect(result.current.user).toBeNull();
  expect(result.current.signerProbeError).toBeNull();
});

it('a password session at the signer signs in to Vault', async () => {
  signer({
    '/api/v1/session': () => json(200, { authenticated: true, pubkey: PUBKEY }),
    '/api/v1/users/me': () => json(200, { pubkey: PUBKEY, display_name: 'Pat' }),
  });
  const result = await settle();
  expect(result.current.user?.pubkey).toBe(PUBKEY);
  expect(result.current.sessionMode).toBe('signer');
});

it('a session that users/me then refuses with 401 is no session', async () => {
  signer({
    '/api/v1/session': () => json(200, { authenticated: true, pubkey: PUBKEY }),
    '/api/v1/users/me': () => json(401, {}),
  });
  const result = await settle();
  expect(result.current.user).toBeNull();
  expect(result.current.signerProbeError).toBeNull();
});

it.each([
  ['the session check', { '/api/v1/session': () => json(500, {}) }],
  ['users/me', { '/api/v1/session': () => json(200, { authenticated: true, pubkey: PUBKEY }), '/api/v1/users/me': () => json(503, {}) }],
])('a 5xx from %s retries, ends on Try again, and keeps the signer mode', async (_name, answers) => {
  localStorage.setItem('vault_session_mode', 'signer');
  const fetchSpy = signer(answers);
  const result = await settle();
  expect(result.current.signerProbeError).not.toBeNull();
  expect(localStorage.getItem('vault_session_mode')).toBe('signer');
  expect(fetchSpy.mock.calls.length).toBeGreaterThan(1); // retried
}, 30_000);
