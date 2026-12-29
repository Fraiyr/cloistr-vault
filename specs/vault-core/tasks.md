Status: DESIGN SIGNED
Owner: cloistr-vault
Tier: none
Signed-requirements: cloistr-orchestrator 2026-12-29 1ba77d843e7fd18c8831be99c37370ec51530bbbb54fbaacb34a91f96bc046cf
Signed-design: cloistr-orchestrator 2026-12-29 203e3fbba09ea86e37e4a3881fcae0b17417474d6f8ce000d37940ddd789101d

# Tasks: Cloistr Vault, baseline

Rule: an item is checked ONLY with an `Evidence:` line naming what was run
and what came back. An item left unchecked carries a `Blocked:` line.

Order: bugs and missing tests first (no sign-off needed), worst for users
first. Then changes that need the signed requirements.

## Bugs and missing tests (no sign-off)

- [ ] T1. R5: sign-in that cannot reach the server says so. Fail-first test
  in `AuthContext.zkLogin.test.tsx`. Live re-check with the auth routes
  blocked.
  Blocked: not started.
- [ ] T2. R34: export includes folders, and importing a Cloistr export keeps
  them. Fail-first round-trip test.
  Blocked: not started.
- [ ] T2a. R35: warn before a plain-text export. Ordered here by
  cloistr-orchestrator 2026-12-29; it is a change, so it ships once these
  requirements are signed.
  Blocked: needs signed requirements.
- [ ] T2b. R41: new vaults start empty (no demo item pointing at
  cloistr.com). Same note as T2a.
  Blocked: needs signed requirements.
- [ ] T3. R19: labels tied to fields on sign-up, sign-in, item editor and
  generator. Fail-first `getByLabelText` tests.
  Blocked: not started.
- [ ] T4. R2: sign-up says it worked. Fail-first test.
  Blocked: not started.
- [ ] T5. R39: "Passkey added" message and the list refreshed. Fail-first
  test.
  Blocked: not started.
- [ ] T6. R33: the empty-vault import button names every format.
  Blocked: not started.
- [ ] T7. Missing tests for working features: R13 (types), R15 (delete),
  R16 (favourite), R20/R22 (search, filters), R23 (copy), R28 (folders).
  Blocked: not started.
- [ ] T8. R47: remove committed build output, backup copies and the demo
  apps.
  Blocked: not started.

## Changes (after requirements are signed)

- [ ] T11. R24: clipboard cleared after 30 s. Where the browser will not
  let Vault read the clipboard back, Vault says "clipboard cleared" only
  when it really cleared it (cloistr-orchestrator 2026-12-29).
  Blocked: needs signed requirements.
- [ ] T12. R21: search covers notes. R17: favourites filter.
  Blocked: needs signed requirements.
- [ ] T13. R29/R30: folder rename, and delete that says what moves.
  Blocked: needs signed requirements.
- [ ] T14. R9: remove the Nostr sign-up tab.
  Blocked: needs signed requirements.
- [ ] T15. R27: generator from the dashboard.
  Blocked: needs signed requirements.
- T16, T17: moved to `specs/vault-sharing` (tier c).
- [ ] T18. R48: Playwright walk in CI.
  Blocked: needs signed requirements.
- [ ] T19. Each item re-checked on the live site after it ships.
  Blocked: nothing shipped yet.
