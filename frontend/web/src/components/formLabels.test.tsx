/**
 * vault-core R19: every form field has a label that assistive technology reads
 * as its name. The labels were on screen but not tied to their inputs, so a
 * screen reader announced "edit text" with no name.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Register from './Register';
import Login from './Login';
import VaultEntryModal from './VaultEntryModal';
import PasswordGenerator from './PasswordGenerator';
import { CryptoProvider } from '../contexts/CryptoContext';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ register: vi.fn(), login: vi.fn(), loading: false, loginWithPasskey: vi.fn(), loginWithNostr: vi.fn(), isWebAuthnAvailable: false }),
}));
vi.mock('../contexts/VaultContext', () => ({
  useVault: () => ({ vaultData: { entries: [], folders: [{ id: 'f', name: 'Work', created_at: '' }] }, saving: false, registerDraft: () => () => {} }),
}));
vi.mock('@cloistr/ui', () => ({ Header: () => null, LoginModal: () => null }));
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

it('sign-up fields are named by their labels', () => {
  render(<MemoryRouter><Register /></MemoryRouter>);
  for (const name of [/^email/i, /^master password/i, /^confirm/i]) {
    expect(screen.getByLabelText(name, { selector: 'input' })).toBeTruthy();
  }
});

it('sign-in fields are named by their labels', () => {
  render(<MemoryRouter><Login /></MemoryRouter>);
  expect(screen.getByLabelText(/email/i, { selector: 'input' })).toBeTruthy();
  expect(screen.getByLabelText(/master password/i, { selector: 'input' })).toBeTruthy();
});

it('item editor fields are named by their labels', () => {
  render(<CryptoProvider><VaultEntryModal isOpen mode="add" onClose={() => {}} onSave={async () => true} /></CryptoProvider>);
  for (const name of [/^name/i, /^folder/i, /^website url/i, /^username/i, /^password/i, /^notes/i]) {
    expect(screen.getByLabelText(name)).toBeTruthy();
  }
});

it('generator length is named by its label', () => {
  render(<CryptoProvider><PasswordGenerator isOpen onClose={() => {}} onUse={() => {}} /></CryptoProvider>);
  fireEvent.click(document.body);
  expect(screen.getByLabelText(/^length/i)).toBeTruthy();
});
