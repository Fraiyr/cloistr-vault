/**
 * Copying a secret, and clearing it again (vault-core R24, design signed
 * 2026-12-29).
 *
 * After 30 s the clipboard is read and cleared only if it still holds the
 * copied value, so whatever the person copied since is left alone. Browsers
 * refuse clipboard access to a page without focus, and after copying the
 * person is usually in another window, so the check waits for focus to come
 * back when it has none. If the clipboard cannot be read, it is left alone and
 * the person is told the secret may still be there. "Clipboard cleared" is said
 * only after the clipboard really was cleared.
 *
 * Only the newest copy is cleared: the same secret copied again gets its full
 * 30 s, rather than being cleared by the first copy's timer.
 */

export const CLEAR_AFTER_MS = 30_000;

/**
 * The only item fields that are not secret. Everything else is cleared, so a
 * field added later is cleared too until someone lists it here. Custom fields
 * are never looked up: people keep PINs and recovery codes in them, whatever
 * they call them.
 */
const NOT_SECRET = new Set(['name', 'username', 'url']);
export const isSecretField = (key: string): boolean => !NOT_SECRET.has(key);

export interface ClipboardNotices {
  /** A plain notice, e.g. a toast. */
  info: (message: string) => void;
}

export interface ClipboardEnv {
  clipboard: Pick<Clipboard, 'writeText' | 'readText'>;
  hasFocus: () => boolean;
  onFocusOnce: (fn: () => void) => void;
  setTimer: (fn: () => void, ms: number) => void;
}

/** Counts copies, so an older one's clear can tell that it was replaced. */
let latestCopy = 0;

const browserEnv = (): ClipboardEnv => ({
  clipboard: navigator.clipboard,
  hasFocus: () => document.hasFocus(),
  onFocusOnce: (fn) => window.addEventListener('focus', fn, { once: true }),
  setTimer: (fn, ms) => { window.setTimeout(fn, ms); },
});

/**
 * Writes `value` to the clipboard and schedules the clear. `what` names the
 * secret in messages ("password", "code"). Resolves once the copy is done;
 * a failed copy rejects, as writeText does.
 */
export async function copySecret(
  value: string,
  what: string,
  notices: ClipboardNotices,
  env: ClipboardEnv = browserEnv(),
): Promise<void> {
  await env.clipboard.writeText(value);
  const thisCopy = ++latestCopy;

  const attempt = async () => {
    if (thisCopy !== latestCopy) return;
    if (!env.hasFocus()) {
      env.onFocusOnce(() => { void attempt(); });
      return;
    }
    let current: string;
    try {
      current = await env.clipboard.readText();
    } catch {
      notices.info(`The ${what} may still be on your clipboard`);
      return;
    }
    if (thisCopy !== latestCopy) return; // Copied again while reading.
    if (current !== value) return; // Something else was copied since: leave it.
    try {
      await env.clipboard.writeText('');
    } catch {
      notices.info(`The ${what} is still on your clipboard`);
      return;
    }
    notices.info('Clipboard cleared');
  };

  env.setTimer(() => { void attempt(); }, CLEAR_AFTER_MS);
}
