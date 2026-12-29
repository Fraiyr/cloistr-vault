/**
 * vault-keys K2: the password typed to sign in or sign up also opens the
 * vault, so it is not asked for again.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Login from './Login';
import Register from './Register';

const login = vi.fn(async (..._args: unknown[]) => {});
const registerUser = vi.fn(async (..._args: unknown[]) => true);
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    login,
    register: registerUser,
    loginWithNostr: vi.fn(),
    getLightningChallenge: vi.fn(),
    loginWithLightning: vi.fn(),
    loginWithWebAuthn: vi.fn(),
    loginWithWebAuthnDiscoverable: vi.fn(),
    startPasskeyAutofill: vi.fn(() => new Promise(() => {})),
    isWebAuthnAvailable: false,
    loading: false,
  }),
}));
vi.mock('@cloistr/ui', () => ({ Header: () => null, LoginModal: () => null }));
vi.mock('@cloistr/collab-common/config', () => ({
  getServiceConfig: () => ({ signerUrl: 'https://signer.example' }),
}));
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

const PASSWORD = 'Correct-horse-battery-9';
const open = vi.fn(async (_password: string) => true);

beforeEach(() => {
  vi.clearAllMocks();
});

it('email sign-in opens the vault with the same password', async () => {
  const { container } = render(<MemoryRouter><Login onPasswordSignIn={open} /></MemoryRouter>);
  fireEvent.input(container.querySelector('input[name="email"]')!, { target: { value: 'a@example.com' } });
  fireEvent.input(container.querySelector('input[name="password"]')!, { target: { value: PASSWORD } });
  fireEvent.submit(container.querySelector('input[name="password"]')!.closest('form')!);

  await waitFor(() => expect(open).toHaveBeenCalledWith(PASSWORD));
  expect(login).toHaveBeenCalledWith('a@example.com', PASSWORD);
});

it('a failed sign-in does not try to open the vault', async () => {
  login.mockRejectedValueOnce(new Error('Invalid credentials'));
  const { container } = render(<MemoryRouter><Login onPasswordSignIn={open} /></MemoryRouter>);
  fireEvent.input(container.querySelector('input[name="email"]')!, { target: { value: 'a@example.com' } });
  fireEvent.input(container.querySelector('input[name="password"]')!, { target: { value: 'Wrong-password-1' } });
  fireEvent.submit(container.querySelector('input[name="password"]')!.closest('form')!);

  await waitFor(() => expect(login).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 50));
  expect(open).not.toHaveBeenCalled();
});

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<Register onPasswordSignIn={open} />} />
        <Route path="/login" element={<p>sign-in page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

function signUp(container: HTMLElement) {
  fireEvent.input(container.querySelector('input[name="email"]')!, { target: { value: 'new@example.com' } });
  fireEvent.input(container.querySelector('input[name="password"]')!, { target: { value: PASSWORD } });
  fireEvent.input(container.querySelector('input[name="confirmPassword"]')!, { target: { value: PASSWORD } });
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));
}

it('sign-up opens the new vault instead of sending the person to sign in', async () => {
  const { container } = renderRegister();
  signUp(container);

  await waitFor(() => expect(open).toHaveBeenCalledWith(PASSWORD), { timeout: 20000 });
  expect(screen.queryByText('sign-in page')).not.toBeInTheDocument();
}, 60000);

it('sign-up still goes to sign-in when the server did not sign the account in', async () => {
  registerUser.mockResolvedValueOnce(false);
  const { container } = renderRegister();
  signUp(container);

  expect(await screen.findByText('sign-in page', {}, { timeout: 20000 })).toBeInTheDocument();
  expect(open).not.toHaveBeenCalled();
}, 60000);
