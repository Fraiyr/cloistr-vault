Status: REQUIREMENTS DRAFT
Owner: cloistr-vault
Tier: c
Signed-requirements:
Signed-design:

# Design: Vault keys, lock and unlock

Draft, written with the requirements so the operator can see where each
change lands. Not signed, and none of it is built.

- **K1 could-not-reach on unlock.** `VaultContext.unlock` fetches the vault
  and then decrypts. Today any failure, a network error included, reaches
  `UnlockModal` as "Invalid master password". Change: a fetch failure with
  no server response raises a distinct error, and `UnlockModal` shows "Could
  not reach Vault. Your password was not checked. Try again." Decryption
  failure keeps today's message. Key handling is unchanged.
- **K2 one password entry.** Sign-up already derives the key to seal the
  first vault. It keeps that session and opens the dashboard, instead of
  navigating to `/login`. Email sign-in already runs scrypt over the master
  password to make the auth key (`packages/vault-crypto/src/auth-key.ts`).
  It then unlocks with the same password before discarding it. The password
  stays in memory only for the length of that call, the same as today's
  separate unlock.
- **K3 Lock button.** The header menu and the dashboard toolbar get "Lock",
  which calls the existing `lock()` in `VaultContext`.
- **K4 token out of localStorage.** The server already sets an httpOnly
  session cookie. The client stops writing `vault_token` and `vault_user`,
  sends `withCredentials`, and reads the user from `GET /user/profile`. One
  release accepts both, then the header path is removed.
- **K5 encrypted export.** The file is a v2 envelope whose data key is
  wrapped by scrypt over an export password the person chooses
  (`packages/vault-crypto`), tagged `cloistr-vault-export`. `ImportModal`
  recognises the tag and asks for that password. Plain JSON stays available
  behind the R35 warning.
- **K6 extension.** Delete the Firefox demo. The Chrome extension imports
  `@cloistr/vault-crypto` and `@cloistr/vault-client` instead of its own
  crypto. It signs in with the zero-knowledge auth key, reads the whole
  envelope, unlocks in the extension's memory only, and holds nothing in
  plain text in `chrome.storage`. Needs the data-model decision in K6 first.
- **K7 passkey not on this device.** `evaluatePrfForCredential` passes
  `NotAllowedError` through as cancelled. When the prompt is refused
  immediately (under a second) with a single credential allowed, the UI
  says "This device doesn't have that passkey". A slower refusal is still
  treated as a cancel.
- **K8 auto-lock time.** If the operator wants a choice: 1, 5, 15, 60
  minutes, stored inside the encrypted vault, so the server never learns it.

## Rejected

- **Keeping the key across reloads** (for example in `sessionStorage`). It
  would make "reload locks" false, and a token readable by scripts already
  worries us (K4).
- **Making the master password and the sign-in password separate secrets.**
  That is the 1Password model. It doubles what people must remember and
  isn't needed: the zero-knowledge sign-in already derives a separate auth
  key from the same password.
- **Showing "wrong password or network problem" for K1.** It still leaves
  people guessing, and the two cases are easy to tell apart in code.
