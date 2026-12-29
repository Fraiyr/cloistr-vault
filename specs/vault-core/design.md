Status: DESIGN SIGNED
Owner: cloistr-vault
Tier: none
Signed-requirements: cloistr-orchestrator 2026-12-29 894eff621c0cfc525bb3ca270a97c67da2757ec9b0255e39ecd73667f58aba9d
Signed-design: cloistr-orchestrator 2026-12-29 203e3fbba09ea86e37e4a3881fcae0b17417474d6f8ce000d37940ddd789101d

# Design: Cloistr Vault, baseline

Written with the requirements so the reviewer can see where each change
lands.

## How Vault is built today

- **One encrypted blob per account.** The web app keeps the whole vault
  (items, folders, attachments up to 5 × 512 KiB per item) in one v2
  envelope. The server stores it at `GET/PUT /api/v1/vault`, with a version
  counter for conflicts. The server never sees contents.
  `frontend/web/src/contexts/VaultContext.tsx`, `packages/vault-crypto/`.
- **Screens.** `frontend/web/src/components/`: `Login.tsx`, `Register.tsx`,
  `UnlockModal.tsx`, `Dashboard.tsx` (list, details, search, filters, copy,
  export), `VaultEntryModal.tsx` (editor, five types, custom fields, files),
  `PasswordGenerator.tsx`, `FolderTree.tsx`, `ImportModal.tsx`,
  `SecurityAudit.tsx`, `Settings.tsx`. Routes are in `App.tsx`: `/login`,
  `/register`, `/`, `/settings`.
- **Sign-in state.** `contexts/AuthContext.tsx`: email (zero-knowledge, see
  `specs/zk-login`), Nostr extension, passkey, and the Cloistr sign-in
  service through the shared `@cloistr/ui` header. Confirm-it's-you is
  `contexts/ReauthContext.tsx`.
- **Server.** Gin, `backend/internal/api/router.go`. Teams, sharing,
  invitations and pending approval have server routes and tests, and the
  headless `packages/vault-client` uses them. The web app does not.
- **Server routes no client uses.** Folders (`/folders/*`), entries and
  their secrets and attachments (`/entries/*`), tags, search, security
  score and breach checks, and the server-side password generator and
  history. They come from an earlier per-item design that the
  whole-blob vault replaced. `frontend/web/src/services/folderApi.ts` is
  dead code from it.

## Changes, by requirement

Each change is a small MR with a test that fails first.

- **R2 sign-up message.** `Register.tsx` shows a success toast before
  `navigate('/login')`. If `vault-keys` K2 is signed, sign-up instead goes
  straight to the open vault and this becomes that screen's welcome line.
- **R5 sign-in could-not-reach.** In `AuthContext.login`, an axios error
  with no `response` maps to "Could not reach Vault. Check your connection
  and try again." It goes in the same place as R4's message.
- **R9 Nostr sign-up tab.** Remove the tab from `Register.tsx`. Sign-in with
  a Nostr key already creates the account on first use.
- **R17 favourites filter.** Add a "Favorites" chip to the type chips in
  `Dashboard.tsx`.
- **R19 labels.** Add `id`s matching the existing `htmlFor`s in
  `Register.tsx` and `Login.tsx`, and visible labels tied by `id` in
  `VaultEntryModal.tsx` and `PasswordGenerator.tsx`. The test asserts
  `getByLabelText` finds each field.
- **R21 notes search.** Add `notes` to the search predicate in
  `Dashboard.tsx:114`.
- **R24 clipboard clearing.** One helper, `copySecret(value)`, writes the
  clipboard and schedules a check 30 s later. The check reads the clipboard
  and clears it only if it still holds the same value. Browsers refuse
  clipboard access to a page without focus, and after copying, the person
  is usually in another window. So when the page has no focus at 30 s, the
  check waits and runs when focus comes back. When the clipboard cannot be
  read at all (permission refused), Vault leaves it alone and says "The
  password is still on your clipboard". It says "Clipboard cleared" only
  after it really cleared it. Used for passwords and codes, not usernames.
  Tests cover clearing with focus, the check deferred until focus returns,
  a clipboard that changed meanwhile, and a read that is refused.
- **R27 generator from the dashboard.** A "Generate" button in the
  dashboard toolbar opens `PasswordGenerator` on its own, with Copy instead
  of "Use this password".
- **R29/R30 folders.** Rename in place in `FolderTree.tsx`. Delete asks
  first, naming how many items move to "No folder".
- **R33 import label.** "Import from KeePass" becomes "Import from
  another password manager".
- **R34 export folders.** The export writes `{ version, exported_at,
  folders, entries }`. `ImportModal` recognises a Cloistr export, so the
  round trip keeps folders.
- **R35 export warning.** Export opens a confirm dialog saying the file holds
  every password in plain text and should be deleted after use.
  `vault-keys` K5 adds the encrypted choice to the same dialog.
- **R36, R37** moved to `specs/vault-sharing` (tier c).
- **R39 passkey registered.** `Settings.tsx` awaits the credential reload
  after `register/finish` and shows "Passkey added".
- **R41 empty new vault.** `Register.tsx` seals `{ entries: [], folders: [] }`.
- **R47 repository cleanup.** Delete the committed binary, the `.clean` and
  `.bak` copies, `frontend/web-simple` and `frontend/mobile-expo`.
- **R48 browser test.** The live walk scripts used for this spec, cleaned up
  into a Playwright suite under `e2e/`. It runs in CI against the built
  image with Postgres, using throwaway accounts.

## Rejected

- **One spec for everything.** The card requires operator sign-off for
  anything touching keys or unlock. Mixing those lines in here would hold
  every usability fix behind the operator's signature, so they are split
  into `vault-keys`.
- **Clients for the unused server routes.** Reviving per-item storage would
  give two sources of truth next to the encrypted blob, and the blob is the
  zero-knowledge design. The routes should be removed, in a separate,
  reviewed MR after this spec.
- **Keeping the demo item and fixing its link.** It hides the empty state,
  favourites a fake login, and the empty state already explains what to do.
- **Clearing the clipboard unconditionally.** It would wipe whatever the
  person copied after the password. Clearing only when the value is
  unchanged avoids that.
- **Server-side search over notes.** The server cannot read notes. Search
  stays client-side, over the decrypted vault.
