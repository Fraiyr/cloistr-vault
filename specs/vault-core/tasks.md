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

- [x] T1. R5: sign-in that cannot reach the server says so. Fail-first test
  in `AuthContext.zkLogin.test.tsx`. Live re-check with the auth routes
  blocked.
  Shipped: !194, merged through !202 (dfb2c6bb, 2026-12-29).
  Evidence: browser suite (!216) against vault.cloistr.xyz, 2026-12-30, at 1400 px
  and 390 px, throwaway accounts since deleted:
  with the sign-in requests refused at the network, the page says "Could not
  reach Vault. Check your connection and try again." PASS.
- [x] T2. R34: export includes folders, and importing a Cloistr export keeps
  them. Fail-first round-trip test.
  Shipped: !195, merged through !202 (dfb2c6bb, 2026-12-29).
  Evidence: browser suite (!216) against vault.cloistr.xyz, 2026-12-30, at 1400 px
  and 390 px, throwaway accounts since deleted:
  exported, deleted the folder, imported the file back; the folder and its
  item returned. PASS.
- [x] T2a. R35: warn before a plain-text export. Ordered here by
  cloistr-orchestrator 2026-12-29; it is a change, so it ships once these
  requirements are signed.
  Shipped: !196, merged through !202 (dfb2c6bb, 2026-12-29).
  Evidence: browser suite (!216) against vault.cloistr.xyz, 2026-12-30, at 1400 px
  and 390 px, throwaway accounts since deleted:
  the warning shows first, Cancel writes no file, only "Export plain-text
  file" does. PASS.
- [x] T2b. R41: new vaults start empty (no demo item pointing at
  cloistr.com). Same note as T2a.
  Shipped: !197, merged through !202 (dfb2c6bb, 2026-12-29).
  Evidence: browser suite (!216) against vault.cloistr.xyz, 2026-12-30, at 1400 px
  and 390 px, throwaway accounts since deleted:
  a new account has no items. PASS.
- [x] T3. R19: labels tied to fields on sign-up, sign-in, item editor and
  generator. Fail-first `getByLabelText` tests.
  Shipped: !199, merged through !202 (dfb2c6bb, 2026-12-29).
  Evidence: shipped in !223 (93ab3a71) with `namedControls.test.tsx` and
  `formLabels.test.tsx`. Browser suite against vault.cloistr.xyz on
  93ab3a71, 2026-12-31, at 1400 px and 390 px:
  no field on sign-in, sign-up, dashboard, item form or generator without a
  label. PASS. Before the release the same test failed on the search box.
- [x] T4. R2: sign-up says it worked. Fail-first test.
  Evidence: already worked; the first walk missed the short message (!203).
  Browser suite (!216) against vault.cloistr.xyz, 2026-12-30, at 1400 px
  and 390 px, throwaway accounts since deleted:
  "Account created successfully! Please log in." was shown. PASS.
- [x] T5. R39: "Passkey added" message and the list refreshed. Fail-first
  test.
  Evidence: already worked; the first walk missed it (!203).
  Browser suite (!216) against vault.cloistr.xyz, 2026-12-30, at 1400 px
  and 390 px, throwaway accounts since deleted:
  the message shows and the passkey is listed without a reload. PASS.
- [x] T6. R33: the empty-vault import button names every format.
  Evidence: shipped with T2b (94885c1); the button reads "Import from another
  password manager".
  Browser suite (!216) against vault.cloistr.xyz, 2026-12-30, at 1400 px
  and 390 px, throwaway accounts since deleted. PASS.
- [x] T7. Missing tests for working features: R13 (types), R15 (delete),
  R16 (favourite), R20/R22 (search, filters), R23 (copy), R28 (folders).
  Evidence: `components/itemFeatures.test.tsx`, shipped in !223 (93ab3a71):
  one test each for R13, R15, R16, R20, R22, R23 and R28; CI pipeline 61730
  green.
- [x] T8. R47: remove committed build output, backup copies and the demo
  apps.
  Evidence: !215 (032ff863, 2026-12-30) removed `home`, `main_simple.go.bak`,
  `App.tsx.clean`, `frontend/web-simple` and `frontend/mobile-expo`;
  `repoHygiene.test.ts` failed before and passes after, CI pipeline 60973
  green. !218 removes `scripts/start-network-server.sh` (it ran the removed
  Expo app) and adds it to the same test.

## Changes (after requirements are signed)

- [ ] T11. R24: clipboard cleared after 30 s. Where the browser will not
  let Vault read the clipboard back, Vault says "clipboard cleared" only
  when it really cleared it (cloistr-orchestrator 2026-12-29).
  Blocked: built (branch `train/vault-next-b`, for !224), waits for review and
  the build line. Clears every field except item name, user name and web
  address.
- [x] T12. R21: search covers notes. R17: favourites filter.
  Evidence: shipped in !215 (032ff863). Live check 2026-12-30 on
  vault.cloistr.xyz with a throwaway account: notes search PASS; Favorites
  chip (aria-pressed) PASS.
- [x] T13. R29/R30: folder rename, and delete that says what moves.
  Evidence: shipped in !215. Live check 2026-12-30: rename PASS; delete
  asked "Delete the folder …? Its 1 item stays in your vault, with no
  folder." PASS.
- [x] T14. R9: remove the Nostr sign-up tab.
  Evidence: shipped in !215. Live check 2026-12-30: sign-up has no Nostr
  tab, only the link "Sign in with your Nostr key". PASS.
- [x] T15. R27: generator from the dashboard.
  Evidence: shipped in !215. Live check 2026-12-30: the dashboard button
  (visible "Generate", accessible name "Generate password") opens the
  generator, which ends with "Done". PASS.
- T16, T17: moved to `specs/vault-sharing` (tier c).
- [ ] T18. R48: Playwright walk in CI.
  Blocked: the manual job `test:e2e` shipped in !223 but has not been started
  in CI yet (one pipeline at a time, 2026-12-31). Run by hand from its
  lockfile, against vault.cloistr.xyz on 93ab3a71: 10 pass, 1 skipped
  (waits for vault-keys K3).
- [ ] T19. Each item re-checked on the live site after it ships.
  Blocked: T11 is left of the web app's items. Browser suite against vault.cloistr.xyz on 93ab3a71, 2026-12-31: every
  shipped item passes; throwaway accounts deleted.

## Leftovers

- Four throwaway accounts were left on production by the live check of
  032ff863 (2026-12-30): addresses `vault-live-<8 hex>@example.com`. The
  check's browser locked the vault before the deletion step, the lock
  screen took the clicks, and the passwords were never written to disk, so
  the full addresses cannot be recovered and no one can sign in to delete
  them. They hold test items only (Marina, Email, TestItem, folder Office).
  Nobody deletes them by hand (cloistr-orchestrator 2026-12-30). They go if
  an admin deletion path through the app is ever built. Since then, every
  live check writes a throwaway's sign-in to disk before creating it.
- A Cloistr account deleted at the signer appears to keep its Vault
  account: the signer's deletion code (`internal/api/account_delete.go`)
  cleans only its own key store and never calls Vault. Read from code, not
  checked live. Open as a gap, not a task here.
