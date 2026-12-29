Status: REQUIREMENTS DRAFT
Owner: cloistr-vault
Tier: c
Signed-requirements:
Signed-design:

# Requirements: choosing a master password for a Cloistr account (vault-keys K9)

An addendum to [`specs/vault-keys/`](../vault-keys/requirements.md), kept
separate so the operator's open signature request for that text is not
changed. Board card #617. Found by cloistr-tooling's walk and confirmed in
code, 2026-12-29. cloistr-orchestrator sent it to the operator the same day.
Tier (c): choosing the master password is key handling.

## Problem

A person who signs in to Vault with their Cloistr account has no master
password yet. Vault shows "Your vault is locked. Enter your master password"
and an Unlock button. When the server holds no vault for the account,
`VaultContext.loadVault` (on a 404 from `GET /api/v1/vault`) seals a new,
empty vault with whatever was typed into that box.

So the person is asked for a password they never set. If they type
anything, that becomes their master password, with no second entry to catch
a typo and no warning that it can't be recovered. A typo locks them out of
everything they then store.

## Acceptance criteria

- K9.1. WHEN a signed-in account has no vault on the server THE SYSTEM SHALL
  show a "Choose a master password" screen, not the unlock screen.
- K9.2. THE SYSTEM SHALL ask for the new master password twice and create
  the vault only when both entries match.
- K9.3. THE SYSTEM SHALL say, on that screen, that Cloistr cannot recover the
  master password, and that the vault cannot be opened without it.
- K9.4. THE SYSTEM SHALL NOT create a vault from the unlock screen. WHEN
  unlock finds no vault THE SYSTEM SHALL switch to K9.1 and create nothing.
- K9.5. WHEN the account already has a vault THE SYSTEM SHALL show the
  unlock screen as today.

Tests: GAP for all five. Each gets a test that fails on today's code before
it is built. K9.4 is the one that fails today: an unlock with no vault
creates one.

## Non-goals

- Changing the cryptography, the envelope or how the key is derived.
- Email sign-up, which already asks twice (and is covered by vault-keys K2
  for the number of times the password is typed).
