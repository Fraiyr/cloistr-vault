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

// A 429 that carries no CORS headers reaches the page as a network error.
it('a network error from users/me retries, ends on Try again, and keeps the signer mode', async () => {
  localStorage.setItem('vault_session_mode', 'signer');
  let asked = 0;
  signer({
    '/api/v1/session': () => json(200, { authenticated: true, pubkey: PUBKEY }),
    '/api/v1/users/me': () => { asked++; throw new TypeError('Failed to fetch'); },
  });
  const result = await settle();
  expect(asked).toBe(3);
  expect(result.current.signerProbeError).not.toBeNull();
  expect(localStorage.getItem('vault_session_mode')).toBe('signer');
}, 30_000);

// A signer that takes the request and never answers kept Vault on a spinner
// for minutes. One limit, no retries after it, and nobody is signed out.
it.each([
  ['the session check', { '/api/v1/session': () => new Promise<Response>(() => {}) }],
  ['the body of users/me', {
    '/api/v1/session': () => json(200, { authenticated: true, pubkey: PUBKEY }),
    '/api/v1/users/me': () => ({ ok: true, status: 200, headers: new Headers(), json: () => new Promise(() => {}) }) as unknown as Response,
  }],
])('a signer that never finishes %s ends on Try again after 10 s', async (_name, answers) => {
  localStorage.setItem('vault_session_mode', 'signer');
  const fetchSpy = signer(answers as Record<string, () => Response>);
  const started = Date.now();
  const result = await settle();
  expect(Date.now() - started).toBeGreaterThan(9_000);
  expect(Date.now() - started).toBeLessThan(15_000);
  expect(fetchSpy.mock.calls.length).toBe(Object.keys(answers).length); // not asked again
  expect(result.current.signerProbeError).not.toBeNull();
  expect(result.current.user).toBeNull();
  expect(localStorage.getItem('vault_session_mode')).toBe('signer');
}, 30_000);

// The signer's edge answers 429 when it is busy. That says nothing about the
// session, so it must never sign the person out.
describe('a 429 from the signer is "busy", not "signed out"', () => {
  const busy = (retryAfter?: string) =>
    new Response('{}', { status: 429, headers: retryAfter === undefined ? {} : { 'Retry-After': retryAfter } });

  it.each([
    ['the session check', { '/api/v1/session': () => busy() }],
    ['users/me', { '/api/v1/session': () => json(200, { authenticated: true, pubkey: PUBKEY }), '/api/v1/users/me': () => busy() }],
  ])('from %s: retries, ends on Try again, and keeps the signer mode', async (_name, answers) => {
    localStorage.setItem('vault_session_mode', 'signer');
    const fetchSpy = signer(answers);
    const result = await settle();
    expect(result.current.signerProbeError).not.toBeNull();
    expect(localStorage.getItem('vault_session_mode')).toBe('signer');
    expect(fetchSpy.mock.calls.length).toBeGreaterThan(2); // retried
  }, 30_000);

  it.each([
    ['seconds', () => '2'],
    ['a date', () => new Date(Date.now() + 3_000).toUTCString()],
  ])('waits as long as Retry-After asks (%s), then signs in', async (_name, retryAfter) => {
    const asked: number[] = [];
    signer({
      '/api/v1/session': () => {
        asked.push(Date.now());
        return asked.length === 1 ? busy(retryAfter()) : json(200, { authenticated: true, pubkey: PUBKEY });
      },
      '/api/v1/users/me': () => json(200, { pubkey: PUBKEY }),
    });
    const result = await settle();
    expect(result.current.user?.pubkey).toBe(PUBKEY);
    expect(asked[1] - asked[0]).toBeGreaterThanOrEqual(1_900);
  }, 30_000);

  it('offers Try again at once when asked to wait longer than a person would', async () => {
    localStorage.setItem('vault_session_mode', 'signer');
    const fetchSpy = signer({ '/api/v1/session': () => busy('120') });
    const started = Date.now();
    const result = await settle();
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(fetchSpy).toHaveBeenCalledTimes(1); // no early retry against its wish
    expect(result.current.signerProbeError).not.toBeNull();
    expect(localStorage.getItem('vault_session_mode')).toBe('signer');
  }, 30_000);
});
