import * as ui from '@cloistr/ui';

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
  // The name is an argument from @cloistr/ui 0.59 on; 0.58 ignores it.
  const end = ui.endSignerSession as (url: string, account: string, ownKeys: readonly string[]) => Promise<boolean>;
  await end(signerUrl, account, ownKeys);
}
