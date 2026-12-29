/** Deletes one leftover throwaway account named by E2E_CLEANUP (a JSON file). Not part of the suite. */
import { readFileSync } from 'node:fs';
import { test, signInForm, reachOpenVault, deleteAccount, expectGone } from './helpers';

test('delete a leftover throwaway account', async ({ page }) => {
  test.skip(!process.env.E2E_CLEANUP, 'only when E2E_CLEANUP names an account file');
  const a = JSON.parse(readFileSync(process.env.E2E_CLEANUP!, 'utf8'));
  await page.goto('/login', { waitUntil: 'networkidle' });
  const answer = page.waitForResponse((r) => r.url().endsWith('/api/v1/auth/login') && r.request().method() === 'POST');
  await signInForm(page, a);
  if ((await answer).status() === 401) return expectGone(page, a); // already deleted
  await reachOpenVault(page, a);
  await deleteAccount(page, a);
});
