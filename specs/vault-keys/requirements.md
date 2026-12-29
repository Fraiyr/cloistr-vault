Status: REQUIREMENTS DRAFT
Owner: cloistr-vault
Tier: c
Signed-requirements:
Signed-design:

# Requirements: Vault keys, lock and unlock

Board card #617, from cloistr-orchestrator 2026-12-29. These are the parts of
the Vault baseline that touch key handling, encryption, lock or unlock. The
card makes them tier (c): the operator signs, and nothing here changes until
then. The rest of the baseline is [`specs/vault-core/`](../vault-core/requirements.md).

The format and the meaning of `Test:`, `GAP` and `Live:` are as in
`vault-core`. The live walk was on 2026-12-29 with throwaway email accounts,
since deleted.

## Problem

Vault's cryptography is sound and works live. Password unlock, passkey
unlock, auto-lock and the v1-to-v2 upgrade all behaved correctly. The
problems are around it:

- A network failure during unlock is reported as a wrong master password.
- A new person types the same master password four times before they see
  their vault.
- There is no way to lock by hand.
- The session token is readable by any script on the page.
- Export can only be plain text.
- The browser extensions don't work with today's vault at all.

## What works today (no change asked)

- K0a. WHEN a person enters the right master password THE SYSTEM SHALL
  unlock the v2 vault (scrypt N=32768, r=8, p=1; AES-256-GCM; data key
  wrapped per factor). Test: `crypto/vault.test.ts`,
  `contexts/VaultContext.test.tsx`. Live: PASS.
- K0b. WHEN a person enters a wrong master password THE SYSTEM SHALL say
  "Invalid master password" and stay locked. Test:
  `contexts/VaultContext.test.tsx`/"rejects the wrong master password
  against a v1 vault". Live: PASS.
- K0c. WHEN a passkey is enabled for unlock THE SYSTEM SHALL unlock with it
  alone, through WebAuthn PRF, and keep the master password as a fallback.
  Test: `crypto/vault.test.ts`/"unlocks with the PRF output after
  enrolment". Live: PASS. With a virtual authenticator that supports PRF:
  added a passkey, enabled "Use to unlock vault", reloaded and unlocked with
  the passkey. Then signed out, signed in with the passkey alone and
  unlocked with it. No password was typed for either.
- K0d. WHEN the page is reloaded THE SYSTEM SHALL ask to unlock again; the
  key is never stored. Test: GAP. Live: PASS.
- K0e. WHEN the vault has been idle for 15 minutes THE SYSTEM SHALL lock it.
  Test: GAP. Live: PASS (fake clock moved 16 minutes; the unlock screen
  showed).

## Acceptance criteria (changes)

- K1. WHEN unlock cannot reach the server THE SYSTEM SHALL say the server
  could not be reached and that the password was not checked, never
  "Invalid master password". Test: GAP. Live: FAIL (with `GET /api/v1/vault`
  failing at the network, the correct password got "Invalid master
  password", at 390 px and 1400 px). Change: the message only. No key
  handling changes.
- K2. WHEN a person signs up THE SYSTEM SHALL open their new vault without
  asking for the master password again. WHEN a person signs in with email
  and master password THE SYSTEM SHALL unlock in the same step. Test: GAP.
  Live: FAIL (sign-up, confirm, sign in, unlock: the same password four
  times). Change: the password the person just typed derives the vault key
  in the same step, instead of being asked for again.
- K3. WHEN the vault is unlocked THE SYSTEM SHALL offer a Lock button that
  locks at once, wiping the key from memory, without signing out. Test:
  `contexts/VaultContext.test.tsx`/"locking clears the vault and blocks
  further writes" (the function only). Live: FAIL (no button; lock only
  happens on idle or sign-out).
- K4. THE SYSTEM SHALL keep the session token where page scripts cannot read
  it (an httpOnly cookie, which Vault already sets), not in `localStorage`.
  Test: GAP. Live: FAIL (`localStorage` holds `vault_token` and
  `vault_user`, alongside an httpOnly session cookie).
- K5. WHEN a person exports THE SYSTEM SHALL offer an encrypted export that
  only Vault can import with a password the person chooses, as the default,
  with plain text behind the warning in `vault-core` R35. Test: GAP. Live:
  FAIL (plain text is the only choice).
- K6. THE SYSTEM SHALL ship a browser extension that reads the v2 envelope,
  signs in without sending the master password and stores nothing in plain
  text; until then, the extensions are not advertised (`vault-core` R46).
  Test: GAP. Code: the Chrome extension posts `{email, password}`, uses its
  own PBKDF2 scheme and keeps `domain`, `username` and `url` in plain text;
  the Firefox one is a base64 demo. Needs a data-model decision first: does
  the extension use the whole-vault envelope, or a per-item sharing format?
- K7. WHEN turning on passkey unlock fails because this device does not hold
  that passkey THE SYSTEM SHALL say so, instead of saying nothing. Test: GAP.
  Live: FAIL (with several passkeys listed, the ones the authenticator did
  not hold failed silently; the code treats every refused prompt as "the
  person cancelled").
- K8. THE SYSTEM SHALL let a person choose the idle time before auto-lock
  (default 15 minutes). Test: GAP. Live: n/a. **Question for the operator:**
  keep a fixed 15 minutes, or let people choose?

## Non-goals

- Changing the cryptography itself (scrypt parameters, AES-GCM, the
  envelope). It is correct as it is.
- Mobile encryption. The mobile app has none, and rebuilding it is separate
  roadmap work.
- Keyfile second factor, trusted-device recovery, Lightning login: roadmap,
  not baseline.
