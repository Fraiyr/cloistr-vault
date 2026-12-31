import React, { useEffect, useRef, useState } from 'react';
import { AuthProvider as NostrAuthProvider, LoginModal, useNostrAuth } from '@cloistr/ui';
import { getServiceConfig } from '@cloistr/collab-common/config';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';

/**
 * The shared Cloistr sign-in window, and what Vault does when it closes.
 *
 * The window says nothing about how it closed: after a passkey or a Lightning
 * wallet it just closes, as it does on Cancel. So on every close Vault asks the
 * signer whether someone is signed in now. No page reload: that would lose an
 * unsaved item kept in this tab.
 */
export default function CloistrSignIn({ onDone }: { onDone: () => void }) {
  return (
    // Its own provider, with no storage: a connection to an extension or a
    // remote signer is used for one signature and not left in the browser.
    <NostrAuthProvider storage={null} autoRestore={false}>
      <SignIn onDone={onDone} />
    </NostrAuthProvider>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const { loginWithNostr, checkSignerSession } = useAuth();
  const { signer, disconnect } = useNostrAuth();
  const [waitingFor, setWaitingFor] = useState<'signature' | 'session' | null>(null);
  // The window sets the signer before it closes; the handler it calls may be
  // from the render before.
  const signerRef = useRef(signer);
  signerRef.current = signer;
  const abort = useRef<AbortController | null>(null);
  const openedFrom = useRef(document.activeElement);

  useEffect(() => () => abort.current?.abort(), []);

  const finish = () => {
    onDone();
    (openedFrom.current as HTMLElement | null)?.focus?.();
  };

  const closed = async () => {
    if (abort.current) return;
    const { signal } = (abort.current = new AbortController());
    const connected = signerRef.current;
    setWaitingFor(connected ? 'signature' : 'session');
    // Once signed in the app leaves this page by itself: nothing to finish.
    let signedIn = false;
    try {
      if (connected) {
        await loginWithNostr(connected, signal);
        signedIn = true;
      } else {
        const outcome = await checkSignerSession(signal);
        signedIn = outcome === 'signed-in';
        if (outcome === 'unreachable' && !signal.aborted) {
          toast.error('Could not check your Cloistr sign-in. Try again.');
        }
      }
    } catch {
      // AuthContext shows the error
    } finally {
      if (connected) void disconnect();
      if (!signedIn && !signal.aborted) finish();
    }
  };

  if (!waitingFor) {
    return <LoginModal isOpen onClose={closed} signerUrl={getServiceConfig().signerUrl} mode="session" />;
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cloistr-sign-in-wait"
        className="bg-cloistr-bg-elevated text-cloistr-text rounded-lg shadow-xl p-6 space-y-4 text-center"
        // Cancel is the only control: Tab must not reach the page behind.
        onKeyDown={(e) => { if (e.key === 'Tab') e.preventDefault(); }}
      >
        <p id="cloistr-sign-in-wait" role="status">
          {waitingFor === 'signature' ? 'Waiting for your signer…' : 'Checking your Cloistr sign-in…'}
        </p>
        <button
          type="button"
          autoFocus
          className="btn-outline w-full"
          style={{ minHeight: '44px' }}
          onClick={() => { abort.current?.abort(); finish(); }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
