Status: DRAFT
Owner: cloistr-vault
Tier: c (it decides which old vault contents stay openable, and with which password)

# Requirements: earlier saves of a vault

Wish from cloistr-orchestrator, 2026-12-30.

## Problem

A save replaces the stored vault, and the server keeps no earlier copy. If a
bad save ever gets through (a fault, a wrong import, a mass deletion), the
contents from before are gone. The server cannot tell a bad save from a good
one, because it cannot read either.

## What this does not weaken

An earlier save is the same kind of encrypted blob as the current one. The
server still cannot read it.

## Acceptance criteria

- H1. WHEN a save replaces a vault THE SYSTEM SHALL keep the replaced one, in
  the same transaction, so there is never a new vault without its predecessor.
- H2. THE SYSTEM SHALL keep at most the 5 newest earlier saves of a vault and
  none older than 30 days. An empty vault is not kept.
- H3. THE SYSTEM SHALL give an earlier save only to the account it belongs to,
  under the same checks as the vault itself, including the account name every
  request carries (`X-Vault-Account`).
- H4. WHEN an account is deleted THE SYSTEM SHALL delete its earlier saves with
  it.
- H5. WHEN an account is recovered with a recovery code THE SYSTEM SHALL delete
  its earlier saves. They still open with the old master password, which may be
  the reason for the recovery.
- H6. WHEN a person asks for it in Settings THE SYSTEM SHALL list the earlier
  saves by date and time, and open one with the master password to show how
  many items it holds, before anything is changed.
- H7. WHEN a person restores an earlier save THE SYSTEM SHALL ask them to
  confirm it is them, and keep the current vault as an earlier save, so a
  restore can be undone too.
- H8. WHEN keeping an earlier save fails THE SYSTEM SHALL refuse the new save
  and say so; the vault stays as it was.

## To decide before the design

- D1. **Many small saves.** Every added item is a save, so five saves can be
  five minutes. An import adds its items one save at a time and would push out
  every earlier save. Proposal: keep at most one per hour, always the one from
  BEFORE that hour's first save.
- D2. **A removed passkey.** An earlier save can still be opened with a passkey
  that was enrolled for unlock then and removed since. Proposal: removing
  passkey unlock deletes the earlier saves, as H5 does, and says so.
- D3. **Deleted items stay for up to 30 days** in an earlier save. Proposal:
  say so in Settings, with a button that deletes all earlier saves now.
- D4. **Room.** Attachments are inside the vault, so five earlier saves can take
  five times its size. The largest production vault is not measured yet; the
  design needs that number.

## Non-goals

- Merging an earlier save into the current vault. A restore replaces it.
- Recovering vaults replaced before this ships. There is nothing to recover
  them from inside Vault.
