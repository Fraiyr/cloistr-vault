import axios from 'axios';

/**
 * Names the account a request is meant for. The browser sends the Cloistr
 * cookie of whoever is signed in now, which need not be the person this page
 * was opened for, so the server compares the two and answers 409.
 */
export const ACCOUNT_HEADER = 'X-Vault-Account';

let current: string | null = null;

/** The account this page is signed in as; every request names it. */
export function setRequestAccount(account: string | null): void {
  current = account;
}

/** How the server knows an account: its Vault user ID, else its public key. */
export function accountName(
  user: { id?: string; nostr_pubkey?: string; pubkey?: string } | null | undefined
): string | null {
  return user?.id || user?.nostr_pubkey || user?.pubkey || null;
}

axios.interceptors?.request?.use((config) => {
  if (current && !config.headers.has(ACCOUNT_HEADER)) config.headers.set(ACCOUNT_HEADER, current);
  return config;
});

/**
 * True when the server refused a request because someone else is signed in to
 * this browser. A late answer for an account this page has left does not count.
 */
export function isOtherAccount(error: any): boolean {
  return (
    current !== null &&
    error?.response?.status === 409 &&
    error.response.data?.code === 'ACCOUNT_MISMATCH' &&
    error.config?.headers?.[ACCOUNT_HEADER] === current
  );
}
