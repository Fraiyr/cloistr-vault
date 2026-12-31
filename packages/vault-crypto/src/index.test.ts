import { describe, it, expect, vi } from 'vitest';

import {
  ENVELOPE_VERSION,
  SCRYPT_PARAMS,
  randomBytes,
  generatePassword,
  passwordStrength,
  utf8ToBytes,
  bytesToUtf8,
  bytesToBase64,
  base64ToBytes,
  base32Decode,
  isLegacyVault,
  VaultFormatError,
  createInitialEnvelope,
  unlockWithPassword,
} from './index';

describe('@cloistr/vault-crypto barrel export', () => {
  it('exports envelope constants', () => {
    expect(ENVELOPE_VERSION).toBe(2);
    expect(SCRYPT_PARAMS).toEqual({ N: 32768, r: 8, p: 1 });
  });

  it('exports encoding round-trip', () => {
    const text = 'hello vault';
    const bytes = utf8ToBytes(text);
    expect(bytesToUtf8(bytes)).toBe(text);

    const b64 = bytesToBase64(bytes);
    expect(base64ToBytes(b64)).toEqual(bytes);
  });

  it('exports randomBytes', () => {
    const a = randomBytes(32);
    const b = randomBytes(32);
    expect(a.length).toBe(32);
    expect(b.length).toBe(32);
    expect(a).not.toEqual(b);
  });

  it('exports generatePassword', () => {
    const pw = generatePassword(20, true);
    expect(pw.length).toBe(20);
  });

  it('exports passwordStrength', () => {
    const result = passwordStrength('abc');
    expect(result.score).toBeLessThanOrEqual(1);
    expect(result.label).toBeDefined();
  });

  it('exports base32Decode', () => {
    const decoded = base32Decode('JBSWY3DP');
    expect(bytesToUtf8(decoded)).toBe('Hello');
  });

  it('exports isLegacyVault', () => {
    expect(isLegacyVault('not-a-vault')).toBe(false);
  });

  it('exports VaultFormatError', () => {
    const err = new VaultFormatError('test');
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('test');
  });
});

describe('the vault made at sign-up', () => {
  it('leaves no copy of its key in memory, and opens with the password', async () => {
    const real = crypto.getRandomValues.bind(crypto);
    const made: Uint8Array[] = [];
    const spy = vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint8Array) => {
      made.push(a);
      return real(a as any);
    }) as any);
    const blob = await createInitialEnvelope({ entries: ['x'] }, 'a-password');
    spy.mockRestore();
    // The vault key and the password salt are the two 32-byte values, in that order.
    const [key, salt] = made.filter((a) => a.length === 32);
    expect(key.every((b) => b === 0)).toBe(true);
    expect(salt.some((b) => b !== 0)).toBe(true);
    const opened = await unlockWithPassword<{ entries: string[] }>(blob, 'a-password', { entries: [] });
    expect(opened?.data.entries).toEqual(['x']);
  }, 30_000);
});
