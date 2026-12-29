import React, { useState } from 'react';
import { KeyRound, AlertTriangle } from 'lucide-react';
import { useVault } from '../contexts/VaultContext';

/** The same rules email sign-up applies to a master password. */
export function masterPasswordProblem(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
    return 'Password must contain uppercase, lowercase, and number';
  }
  return null;
}

/**
 * vault-keys K9: shown instead of the unlock form when the account has no
 * vault yet. The vault is created only from here, and only when both
 * entries match.
 */
export default function ChooseMasterPassword() {
  const { createVault, loading } = useVault();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = masterPasswordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setError('');
    const created = await createVault(password);
    if (created) {
      setPassword('');
      setConfirm('');
    }
  };

  return (
    <>
      <div className="card-header">
        <div className="flex items-center space-x-2">
          <KeyRound className="h-5 w-5 text-cloistr-primary-text" />
          <h2 className="card-title">Choose a master password</h2>
        </div>
        <p className="card-description">
          This account has no vault yet. Choose the master password that will encrypt it.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card-content space-y-4" noValidate>
        <div
          className="flex gap-2 rounded border border-cloistr-border p-3 text-sm text-cloistr-text"
          role="note"
        >
          <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5 text-cloistr-warning" />
          <p>
            Cloistr cannot recover this password. Without it, your vault cannot be opened, and
            everything in it is lost.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="newMasterPassword" className="text-sm font-medium">
            Master password
          </label>
          <input
            id="newMasterPassword"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input w-full"
            autoFocus
            disabled={loading}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="confirmMasterPassword" className="text-sm font-medium">
            Type it again
          </label>
          <input
            id="confirmMasterPassword"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="input w-full"
            disabled={loading}
          />
          {error && <p className="text-sm text-cloistr-error" role="alert">{error}</p>}
        </div>

        <button
          type="submit"
          className="btn-primary w-full"
          disabled={loading || !password || !confirm}
        >
          {loading ? 'Creating vault...' : 'Create vault'}
        </button>
      </form>
    </>
  );
}
