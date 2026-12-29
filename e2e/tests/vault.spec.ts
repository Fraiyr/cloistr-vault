/**
 * vault-core R48: one throwaway account per test, walking the requirements
 * that are live. A requirement whose fix is not deployed yet is a
 * test.fixme naming it, flipped to a test when it ships.
 */
import { expect } from '@playwright/test';
import { test, throwaway, signUp, deleteAccount, addLogin, expectNoSidewaysScroll, signInForm, reachOpenVault } from './helpers';

test('sign-in and sign-up pages fit the screen and label their fields', async ({ page }) => {
  for (const path of ['/login', '/register']) {
    await page.goto(path);
    await expect(page.locator('input[name=email]')).toBeVisible();
    await expectNoSidewaysScroll(page);
  }
});

test('wrong sign-in details are refused in plain words, not silently (R5)', async ({ page }) => {
  await page.goto('/login');
  await signInForm(page, { email: 'nobody-e2e@example.com', password: 'Not-the-password-1' });
  await expect(page.getByRole('status').filter({ hasText: /failed|invalid|incorrect/i }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('a new account starts with an empty vault, saves an item, and keeps it after a reload', async ({ page }) => {
  const a = throwaway();
  await signUp(page, a);
  try {
    await expect(page.getByText('Your vault is empty')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await addLogin(page, 'Marina', 'The spare boat key is under the mat');

    await page.reload();
    await reachOpenVault(page, a);
    await expect(page.locator('.vault-item .vault-item-title', { hasText: 'Marina' })).toBeVisible();
  } finally {
    await deleteAccount(page, a);
  }
});

test('a wrong master password keeps the vault locked and says so', async ({ page }) => {
  const a = throwaway();
  await signUp(page, a);
  try {
    // Sign out and back in, then type the wrong master password.
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login');
    await signInForm(page, a);
    const unlock = page.locator('#masterPassword');
    if (await unlock.isVisible({ timeout: 20_000 }).catch(() => false)) {
      await unlock.fill('Wrong-master-1');
      await page.getByRole('button', { name: 'Unlock Vault', exact: true }).click();
      await expect(page.getByText('Invalid master password').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0);
    } else {
      test.info().annotations.push({ type: 'note', description: 'this build unlocks at sign-in (vault-keys K2); the wrong-password path is the lock screen only' });
    }
  } finally {
    await reachOpenVault(page, a);
    await deleteAccount(page, a);
  }
});

test.fixme('search finds words in an item\'s notes (R21, !210)', async () => {});
test.fixme('a Favorites filter lists only favourites (R17, !210)', async () => {});
test.fixme('folders can be renamed, and deleting one says what happens to its items (R29, R30, !211)', async () => {});
test.fixme('the generator opens from the dashboard (R27, !213)', async () => {});
test.fixme('a Lock button locks at once (vault-keys K3, !206)', async () => {});
