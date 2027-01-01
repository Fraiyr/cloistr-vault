import { endSignerSession as shared } from '@cloistr/ui';

/**
 * Ends this person's session at the Cloistr signer; @cloistr/ui tells them if
 * the signer does not confirm. Never throws. Clear the page before calling it.
 *
 * `account` is the public key (hex) this page shows, `ownKeys` the person's
 * other keys. By now somebody else may be signed in to this browser, and the
 * signer must not end their session. An account without a key (email only) has
 * no signer session of its own, so then the signer is not asked at all.
 */
export async function endSignerSession(signerUrl: string, account: string | null | undefined, ownKeys: readonly string[] = []): Promise<void> {
  if (!account) return;
  await shared(signerUrl, account, ownKeys);
}
