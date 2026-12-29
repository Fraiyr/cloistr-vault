Status: DESIGN SIGNED
Owner: cloistr-vault
Tier: none
Signed-requirements: cloistr-orchestrator 2026-12-29 894eff621c0cfc525bb3ca270a97c67da2757ec9b0255e39ecd73667f58aba9d
Signed-design: cloistr-orchestrator 2026-12-29 203e3fbba09ea86e37e4a3881fcae0b17417474d6f8ce000d37940ddd789101d

# Requirements: Cloistr Vault, baseline

Board card #617, from cloistr-orchestrator 2026-12-29 (operator order of the
same day: dial in every app, with proper specs and tests). This is the
baseline spec for what Vault does today and what it is still missing. It
covers the web app at vault.cloistr.xyz, its server, and the state of the
other clients.

**Out of this spec, and why.** Anything that touches key handling,
encryption, lock or unlock is tier (c) and is specified separately in
[`specs/vault-keys/`](../vault-keys/requirements.md) for the operator to
sign. Email sign-in's zero-knowledge flow already has its own spec,
[`specs/zk-login/`](../zk-login/requirements.md), and is referenced here,
not restated.

## Problem

Vault works for its main job. A person can sign up, store logins, notes,
cards, identities and one-time codes, find them, copy them and get them back
after a reload. The live walk-through on 2026-12-29 found that the edges
are rough, though:

- If the server can't be reached during unlock, the correct master password
  is reported as "Invalid master password".
- Sign-up says nothing, and a sign-in that cannot reach the server only
  says "Login failed".
- A brand-new vault arrives with a demo item that links to the wrong domain.
- Export silently writes every password in plain text and drops the folders.
- No form field has a label a screen reader can find.

Several things the server can do have no screen at all: teams and
recovery codes (now in `specs/vault-sharing`) and relay preferences. Before this spec, none of it was
written down with a test against each line.

## How to read the lines

Each requirement is one testable line. It ends with:

- `Test: <file>/<test name>` when an automated test covers it, or `GAP` when
  none does. Web test paths are under `frontend/web/src/`.
- `Live:` the result of the walk on the live site, 2026-12-29: PASS, FAIL or
  NOT CHECKED, with what was seen.

The walk used two throwaway email accounts, both deleted afterwards. The
shared test account was used only for signing in through Cloistr, because
its vault's master password is not on record.

## Acceptance criteria

### Accounts and sign-in

- R1. WHEN a person submits the sign-up form with a matching email, master
  password and confirmation THE SYSTEM SHALL create the account. Test:
  `contexts/AuthContext.zkLogin.test.tsx`/"register sends the auth key and
  not the password". Live: PASS (the account then signed in).
- R2. WHEN sign-up succeeds THE SYSTEM SHALL tell the person so, in words.
  GAP. Live: UNCLEAR. The code shows "Account created successfully! Please
  log in." (`AuthContext.register`), but four live sign-ups showed no such
  message within 5–20 s. The first two checks looked for the wrong toast
  element. The later two used the right one, which did catch other messages
  on that page. Corrected 2026-12-29; to be re-checked by hand.
- R3. WHEN a person signs in with email and master password THE SYSTEM SHALL
  follow `specs/zk-login`. Test: `contexts/AuthContext.zkLogin.test.tsx`,
  `backend/internal/api/zk_login_e2e_test.go`/TestZKLogin_*. Live: PASS.
- R4. WHEN sign-in is refused THE SYSTEM SHALL say "Invalid email or
  password" next to the form. Test: `contexts/AuthContext.zkLogin.test.tsx`/
  "a wrong password is not retried". Live: PASS (seen on both deleted
  accounts).
- R5. WHEN the server cannot be reached during sign-in THE SYSTEM SHALL say
  that the server could not be reached, distinct from R4. GAP. Live: FAIL
  (with the sign-in requests failing at the network, the only message was a
  brief "Login failed" toast, which does not say what went wrong).
- R6. WHEN a person already signed in to Cloistr opens Vault THE SYSTEM
  SHALL sign them in without a second sign-in and show their vault's unlock
  screen with their account named. Test:
  `contexts/AuthContext.signerResilience.test.tsx`. Live: PASS (shared test
  account, under the account lock).
- R7. WHEN the Cloistr sign-in service cannot be reached THE SYSTEM SHALL
  show a recovery screen with a retry, not the sign-in form. Test:
  `contexts/AuthContext.signerResilience.test.tsx`/"shows recovery screen
  (not login) when signer probe fails with a network error". Live: NOT
  CHECKED.
- R8. WHEN a person signs in with a Nostr browser extension THE SYSTEM SHALL
  accept only an event that names Vault's own site. Test:
  `contexts/AuthContext.nostrLogin.test.tsx`,
  `backend/internal/api/nostr_origin_e2e_test.go`/TestNostrEventMustNameThisSite.
  Live: NOT CHECKED (no extension in the test browser).
- R9. THE SYSTEM SHALL either offer sign-up with a Nostr key or not show that
  choice on the sign-up page. GAP. Live: FAIL (a "Nostr" tab on sign-up
  leads to "coming soon").
- R10. WHEN a person signs out THE SYSTEM SHALL clear the page at once, end
  the session on the server and on the Cloistr sign-in service, and return
  to the sign-in page. Test: `App.signOut.test.tsx`,
  `backend/internal/api/signer_signout_test.go`. Live: PASS (token removed,
  `POST /auth/logout` 200, a reload stays signed out).
- R11. WHEN the server ends a session THE SYSTEM SHALL say why, wipe the
  decrypted vault, keep an unsaved draft encrypted and return to the same
  place after sign-in. Test: `App.sessionEnded.test.tsx`. Live: NOT CHECKED.

### Items

- R12. WHEN a person adds an item with a name THE SYSTEM SHALL save it, list
  it and say "Item added". Test: `contexts/VaultContext.emptyVault.test.tsx`/
  "%s opens empty, saves an item and has it after a reload". Live: PASS.
- R13. THE SYSTEM SHALL offer the item types login, note, card, identity and
  one-time code (TOTP), each with the fields that type needs. GAP (TOTP
  maths only: `crypto/totp.test.ts`). Live: PASS (all five offered; a card
  asks for number, holder, expiry and CVV).
- R14. WHEN a person edits an item and saves THE SYSTEM SHALL show the change
  and keep it after a reload. Test: `contexts/VaultContext.test.tsx`/"tracks
  the server version across consecutive saves". Live: PASS.
- R15. WHEN a person deletes an item THE SYSTEM SHALL ask once to confirm and
  then remove it. GAP. Live: PASS (inline "Confirm Delete"; the count went
  from 1 to 0).
- R16. WHEN a person marks an item as a favourite THE SYSTEM SHALL show it as
  one and count it. GAP. Live: PASS.
- R17. WHEN a person filters by favourites THE SYSTEM SHALL list only
  favourites. GAP. Live: FAIL (no favourites filter; favourites only appear
  as a count).
- R18. WHEN a save fails THE SYSTEM SHALL keep the form open with what was
  typed and say why. Test: `App.sessionEnded.test.tsx`/"a failed save leaves
  the form open with what was typed". Live: NOT CHECKED.
- R19. THE SYSTEM SHALL give every form field a label that assistive
  technology reads as its name: sign-up, sign-in, item editor, generator.
  GAP. Live: FAIL (sign-up and sign-in labels are on screen but not tied to
  their inputs; the item editor's fields have placeholders only).

### Finding and copying

- R20. WHEN a person types in search THE SYSTEM SHALL list items whose name,
  username or address matches, and say "No results found" when none does.
  GAP. Live: PASS (name and address both matched; the other item was hidden;
  the no-match message showed).
- R21. WHEN a person searches for words in an item's notes THE SYSTEM SHALL
  list that item. GAP. Live: FAIL (a note's body text did not match).
- R22. WHEN a person picks a type filter THE SYSTEM SHALL list only that
  type. GAP. Live: PASS.
- R23. WHEN a person copies a username, password, field or one-time code THE
  SYSTEM SHALL put exactly that value on the clipboard and say so. GAP. Live:
  PASS (the copied value matched the item's password; "Password copied to
  clipboard").
- R24. WHEN a person copies a password or one-time code THE SYSTEM SHALL
  clear it from the clipboard after 30 seconds, if the clipboard still holds
  that value. GAP. Live: FAIL (still on the clipboard after 45 s).

### Password generator

- R25. WHEN a person opens the generator THE SYSTEM SHALL produce a password
  of the chosen length (4–128, default 20) from the chosen character classes,
  from a cryptographic random source. Test: `crypto/random.test.ts`/
  generatePasswordFromOptions. Live: PASS (length 20, all four classes).
- R26. WHEN a person chooses "Use this password" THE SYSTEM SHALL put it in
  the item's password field. GAP. Live: PASS.
- R27. THE SYSTEM SHALL open the generator from the dashboard as well as from
  inside an item. GAP. Live: FAIL (only from inside the item editor).

### Folders

- R28. WHEN a person creates a folder and files an item in it THE SYSTEM
  SHALL list the folder and, when it is picked, show only its items. GAP.
  Live: PASS.
- R29. WHEN a person renames a folder THE SYSTEM SHALL keep its items in it.
  GAP. Live: FAIL (there is no rename).
- R30. WHEN a person deletes a folder THE SYSTEM SHALL keep its items, moved
  to no folder, and say so before deleting. GAP. Live: NOT CHECKED.

### Import and export

- R31. WHEN a person imports a KeePass XML, KeePass CSV, 1Password CSV or
  generic CSV file THE SYSTEM SHALL preview the entries, add the chosen ones,
  keep every existing item and say "Import complete". Test:
  `components/ImportModal.allItems.test.tsx`/"keeps every imported item and
  the ones already there". Live: PASS (generic CSV; the item was listed and
  survived a reload).
- R32. THE SYSTEM SHALL have a parser test for each import format, using a
  sample file from that product. GAP. Live: n/a.
- R33. WHEN the vault is empty THE SYSTEM SHALL name every import format it
  offers. GAP. Live: FAIL by code (the empty-vault button reads "Import from
  KeePass"); not seen live, see R41.
- R34. WHEN a person exports THE SYSTEM SHALL include every item and every
  folder, so that importing the file back gives the same vault. GAP. Live:
  FAIL (the file has no folders).
- R35. WHEN a person exports THE SYSTEM SHALL warn, before writing the file,
  that it holds every password unencrypted. GAP. Live: FAIL (it downloads at
  once; the generated password is in the file in plain text).

### Teams, recovery and settings

- R36, R37: moved to [`specs/vault-sharing/`](../vault-sharing/requirements.md)
  (teams, sharing a folder, recovery codes). They decide who can open a
  vault, so they are tier (c).
- R38. THE SYSTEM SHALL let a person add, rename and remove passkeys in
  Settings, confirming it is them before adding or removing. Test:
  `contexts/ReauthContext.test.tsx`,
  `contexts/AuthContext.settingsActions.test.tsx`,
  `backend/internal/api/reauth_e2e_test.go`. Live: PASS (added with a virtual
  authenticator after "Confirm with password"; listed with Rename and
  Remove).
- R39. WHEN registering a passkey succeeds THE SYSTEM SHALL say so and list
  the new passkey without a reload. GAP. Live: NOT CHECKED. The code shows
  "Passkey registered…" and reloads the list; the passkey did appear in the
  list. The walk's message check looked for the wrong toast element, so its
  earlier FAIL is withdrawn (corrected 2026-12-29).
- R40. WHEN a person deletes their account THE SYSTEM SHALL require typing
  DELETE, confirming it is them and acknowledging what others lose, then
  remove everything. Test: `components/Settings.deleteAccount.test.tsx`,
  `backend/internal/api/delete_account_e2e_test.go`,
  `delete_account_shared_e2e_test.go`. Live: PASS (both throwaway accounts
  deleted; their sign-ins then answered 401).
- R41. THE SYSTEM SHALL start a new vault empty, showing the import and add
  choices, with no demo item. GAP. Live: FAIL (every new vault holds a
  favourited "Welcome to Cloistr Vault" login linking to
  `https://cloistr.com`, which is not Cloistr's domain).

### Look, layout and states

- R42. THE SYSTEM SHALL have no sideways scrolling at 390 px and at 1400 px
  on the dashboard, item details, item editor and Settings. GAP. Live: PASS
  (0 px overflow on all four at both widths).
- R43. WHEN the vault is empty, loading, or could not be reached THE SYSTEM
  SHALL show three different screens, each saying which it is. GAP. Live:
  FAIL (new users never see the empty state, see R41; could-not-reach is
  R5 and `vault-keys` K1).
- R44. THE SYSTEM SHALL show errors in plain words, never a raw error code or
  a stack trace. GAP. Live: PASS for every error seen; K1's message is plain
  but wrong.
- R45. THE SYSTEM SHALL use the shared Cloistr header and follow the light
  and dark themes. GAP. Live: PASS for the header and app menu; dark theme
  NOT CHECKED.

### Other clients and the repository

- R46. THE SYSTEM SHALL either ship a browser extension that reads the v2
  vault and signs in without sending the master password, or not advertise
  one. GAP. Live: NOT CHECKED (no extension is published). Code: the Chrome
  extension sends the password and cannot read v2; the Firefox one is a demo
  whose unlock password is `demo123`. The rewrite is tier (c): `vault-keys`
  K6.
- R47. THE SYSTEM SHALL NOT keep committed build output, backup copies or
  demo apps that look like real clients in the repository. GAP. Live: n/a.
  Code: a compiled `vault-api` binary under `home/forgemaster/...`,
  `frontend/web/src/App.tsx.clean`, `backend/cmd/server/main_simple.go.bak`,
  `frontend/mobile-expo` (demo, `demo123`), `frontend/web-simple`.
- R48. THE SYSTEM SHALL have a browser test that walks R1–R45 against a
  running Vault, run in CI. GAP.

## Non-goals

- Mobile and desktop apps. Both are skeletons with no working encryption.
  Rebuilding them is roadmap work with its own spec.
- Lightning sign-in. It is switched off on purpose (503) until it is rebuilt
  on LUD-04.
- The ~40 server routes no client calls (entries, tags, search, security,
  the server-side generator). `design.md` lists them for a keep-or-remove
  decision; this spec adds no clients for them.
