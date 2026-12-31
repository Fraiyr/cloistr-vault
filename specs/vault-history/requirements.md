Status: REQUIREMENTS DRAFT
Owner: cloistr-vault
Tier: c
Signed-requirements:
Signed-design:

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

- H1. WHEN a save replaces a vault and H2 or H9 says to keep the replaced one
  THE SYSTEM SHALL keep it in the same transaction as the new save.
- H2. THE SYSTEM SHALL keep at most one ordinary earlier save per hour, always
  the one from BEFORE that hour's first save; at most the 5 newest of those;
  and none older than 30 days. An empty vault is not kept.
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
- H7. WHEN a person restores an earlier save THE SYSTEM SHALL ask for the
  master password, even when the vault is already unlocked, and always keep the
  vault it replaces, whatever the hour, so a restore can be undone too.
- H8. WHEN keeping an earlier save fails THE SYSTEM SHALL refuse the new save
  and say so; the vault stays as it was.
- H9. THE SYSTEM SHALL always keep the last vault before a big change, whatever
  the hour. A big change is an import, a deletion of many items in one action,
  or a save that makes the stored vault less than half its size. The web app
  marks the first two; the server sees the third by itself, from the size of
  the encrypted blob, so it also works when the web app is what went wrong.
- H10. THE SYSTEM SHALL count the saves kept by H7 and H9 apart from the hourly
  ones: at most the 5 newest, none older than 30 days. Otherwise five hours of
  ordinary use would push out the copy from before a bad import.

## To decide before the design

- D1. **An import is many saves today**, one per item. Only its first save may
  carry the H9 mark, or one import fills all five places. Proposal: mark the
  start of the import, not each item.
- D2. **A removed passkey.** An earlier save can still be opened with a passkey
  that was enrolled for unlock then and removed since. Proposal: removing
  passkey unlock deletes the earlier saves, as H5 does, and says so.
- D3. **Deleted items stay for up to 30 days** in an earlier save. Proposal:
  say so in Settings, with a button that deletes all earlier saves now.
- D4. **Room.** Attachments are inside the vault, so ten earlier saves (H2 and
  H10) can take ten times its size. The largest production vault is not measured yet; the
  design needs that number.

## Settled with cloistr-orchestrator, 2026-12-31

One per hour (H2), always the last one before a big change (H9), and the master
password for a restore (H7). The operator has not signed any of this yet.

## Non-goals

- Merging an earlier save into the current vault. A restore replaces it.
- Recovering vaults replaced before this ships. There is nothing to recover
  them from inside Vault.
