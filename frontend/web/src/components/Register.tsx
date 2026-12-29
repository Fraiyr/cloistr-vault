import React, { useState } from 'react';
import { getServiceConfig } from '@cloistr/collab-common/config';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Header } from '@cloistr/ui';
import { useAuth } from '../contexts/AuthContext';
import { createInitialEnvelope } from '../crypto/vault';
import { Eye, EyeOff } from 'lucide-react';

interface RegisterForm {
  email: string;
  password: string;
  confirmPassword: string;
}

export default function Register() {
  const { register: registerUser, loading } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const { register, handleSubmit, watch, formState: { errors } } = useForm<RegisterForm>();
  const watchPassword = watch('password');

  const createInitialVault = () => {
    return {
      entries: [
        {
          id: '1',
          type: 'login' as const,
          name: 'Welcome to Cloistr Vault',
          fields: {
            username: 'demo@example.com',
            password: 'This is encrypted locally!',
            url: 'https://cloistr.com'
          },
          notes: 'This is your first vault entry. All data is encrypted on your device before being sent to our servers.',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          favorite: true
        }
      ],
      folders: []
    };
  };

  const onEmailSubmit = async (data: RegisterForm) => {
    try {
      // Seal the starter vault into a v2 envelope. Runs scrypt, so it takes
      // about a second — the submit button is already disabled by `loading`.
      const encryptedVaultData = await createInitialEnvelope(createInitialVault(), data.password);

      await registerUser(data.email, data.password, encryptedVaultData);
      navigate('/login');
    } catch (error) {
      // Error handling is done in AuthContext
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-cloistr-bg">
      <Header
        activeServiceId="vault"
        auth={{ authenticated: false }}
        signerUrl={getServiceConfig().signerUrl}
      />
      <div className="flex-1 flex items-center justify-center">
      <div className="max-w-md w-full space-y-8 p-8">
        <div className="card">
          <div className="card-header text-center">
            <div className="mx-auto h-12 w-12 mb-4">
              <img src="/cloistr-icon.svg" alt="Cloistr" className="h-12 w-12" />
            </div>
            <h2 className="card-title">Create Your Vault</h2>
            <p className="card-description">
              Start securing your passwords with zero-knowledge encryption
            </p>
          </div>

          <div className="card-content space-y-6">
              <form onSubmit={handleSubmit(onEmailSubmit)} className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-cloistr-text mb-2">
                    Email address
                  </label>
                  <input
                    {...register('email', {
                      required: 'Email is required',
                      pattern: {
                        value: /\S+@\S+\.\S+/,
                        message: 'Please enter a valid email',
                      },
                    })}
                    type="email"
                    className="input w-full"
                    placeholder="Enter your email"
                  />
                  {errors.email && (
                    <p className="mt-1 text-sm text-cloistr-error">{errors.email.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-cloistr-text mb-2">
                    Master Password
                  </label>
                  <div className="relative">
                    <input
                      {...register('password', {
                        required: 'Password is required',
                        minLength: {
                          value: 8,
                          message: 'Password must be at least 8 characters',
                        },
                        pattern: {
                          value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
                          message: 'Password must contain uppercase, lowercase, and number',
                        },
                      })}
                      type={showPassword ? 'text' : 'password'}
                      className="input w-full pr-10"
                      placeholder="Create a strong master password"
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 pr-3 flex items-center"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4 text-cloistr-text-muted" />
                      ) : (
                        <Eye className="h-4 w-4 text-cloistr-text-muted" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1 text-sm text-cloistr-error">{errors.password.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-cloistr-text mb-2">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      {...register('confirmPassword', {
                        required: 'Please confirm your password',
                        validate: (value) => value === watchPassword || 'Passwords do not match',
                      })}
                      type={showConfirmPassword ? 'text' : 'password'}
                      className="input w-full pr-10"
                      placeholder="Confirm your master password"
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 pr-3 flex items-center"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4 text-cloistr-text-muted" />
                      ) : (
                        <Eye className="h-4 w-4 text-cloistr-text-muted" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="mt-1 text-sm text-cloistr-error">{errors.confirmPassword.message}</p>
                  )}
                </div>

                <div className="bg-cloistr-bg-hover/50 p-3 rounded-lg">
                  <h4 className="text-sm font-medium text-cloistr-text mb-2">🔒 Zero-Knowledge Security</h4>
                  <ul className="text-xs text-cloistr-text-muted space-y-1">
                    <li>• Your master password encrypts all vault data locally</li>
                    <li>• It never leaves this device: you sign in with a key derived from it</li>
                    <li>• We never store or have access to your unencrypted data</li>
                    <li>• If you lose your password, your data cannot be recovered</li>
                  </ul>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full"
                >
                  {loading ? 'Creating account...' : 'Create Account'}
                </button>
              </form>

            <div className="text-center space-y-2">
              <p className="text-sm text-cloistr-text-muted">
                Have a Nostr key?{' '}
                <Link to="/login" className="text-cloistr-primary-text hover:underline">
                  Sign in with your Nostr key
                </Link>
                . Your vault account is created the first time.
              </p>
              <p className="text-sm text-cloistr-text-muted">
                Already have an account?{' '}
                <Link to="/login" className="text-cloistr-primary-text hover:underline">
                  Sign in here
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}