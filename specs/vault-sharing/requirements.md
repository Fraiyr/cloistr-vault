Status: REQUIREMENTS DRAFT
Owner: cloistr-vault
Tier: c
Signed-requirements:
Signed-design:

# Requirements: Vault teams, sharing and recovery codes

Moved out of [`specs/vault-core/`](../vault-core/requirements.md) (R36,
R37) by cloistr-orchestrator on 2026-12-29. These decide who can open a
vault, so they are tier (c) and the operator signs them. This spec is parked
for later; no signature has been requested yet.

The format and the meaning of `Test:`, `GAP` and `Live:` are as in
`vault-core`.

## Problem

The server can already run teams, invitations, approval of email-matched
members, folder sharing and recovery codes, and its tests pass. The web app
has no screen for any of it, so a person can't use any of it.

## What exists today (server, no change asked)

- S0a. Teams: create a team, invite by email or Nostr key, accept only as
  the invited account, and require an approval when an email-matched person
  accepts (`POST /teams`, `/teams/:id/invite`, `/invitations/:id/accept`,
  `/teams/:id/pending/...`). Test:
  `backend/internal/api/team_invitation_e2e_test.go`,
  `team_pending_e2e_test.go`.
- S0b. Folder sharing: share a folder with a team and list shared folders
  (`POST /sharing/folder`, `GET /sharing/folders`). Test:
  `team_pending_e2e_test.go`. `GET /sharing/folders/:id/key` and
  `DELETE /sharing/:id` have no test.
- S0c. Recovery codes: recover an account, check how many codes are left,
  make new ones behind confirm-it's-you (`POST /auth/recover`,
  `GET /recovery/status`, `POST /recovery/regenerate`). Test:
  `backend/internal/api/handlers_recovery_test.go`,
  `reauth_action_e2e_test.go`.
- S0d. The headless `packages/vault-client` does teams and sharing,
  including the key exchange. Test: `packages/vault-client/src/client.test.ts`,
  `access-control.test.ts` (mocked server).

## Acceptance criteria (changes)

- S1. THE SYSTEM SHALL let a person create a team, invite by email or Nostr
  key, see pending members with how each signs in, and approve or reject
  them, from the web app. GAP. Live: FAIL (no team screen).
- S2. THE SYSTEM SHALL let a person share a folder with a team and stop
  sharing it, from the web app, with the folder's key passed only to
  approved members. GAP. Live: FAIL (no screen).
- S3. THE SYSTEM SHALL let a person see how many recovery codes are left and
  make new ones from Settings, behind confirm-it's-you, showing the new codes
  once with Copy and Download. GAP. Live: FAIL (no screen).
- S4. WHEN a person signs up THE SYSTEM SHALL decide, as the operator rules,
  whether recovery codes are shown then. GAP. **Question for the
  operator:** show codes at sign-up, or only on request in Settings?

## Non-goals

- Changing the server's team, invitation or recovery rules. They passed
  audit in December 2026.
