Status: REQUIREMENTS DRAFT
Owner: cloistr-vault
Tier: c
Signed-requirements:
Signed-design:

# Tasks: Vault keys, lock and unlock

Rule: an item is checked ONLY with an `Evidence:` line naming what was run
and what came back. An item left unchecked carries a `Blocked:` line.

Nothing here merges until the operator signs the requirements.

- [ ] KT1. K1: distinct could-not-reach message on unlock. Fail-first test
  in `VaultContext`/`UnlockModal`. Live re-check with `/api/v1/vault`
  blocked.
  Blocked: operator signature (tier c). An MR may be prepared for review.
- [ ] KT2. K3: Lock button.
  Blocked: operator signature.
- [ ] KT3. K2: sign-up opens the vault; email sign-in unlocks in one step.
  Blocked: operator signature.
- [ ] KT4. K7: say when this device lacks the passkey.
  Blocked: operator signature.
- [ ] KT5. K4: session token out of `localStorage`, in two releases.
  Blocked: operator signature.
- [ ] KT6. K5: encrypted export and import.
  Blocked: operator signature.
- [ ] KT7. K6: extension rewrite.
  Blocked: operator signature and the data-model decision.
- [ ] KT8. K8: auto-lock choice.
  Blocked: operator's answer to the question in K8.
- [x] KT9. Tests for what works today: K0d (reload locks), K0e (idle
  lock).
  Evidence: `App.lock.test.tsx`, shipped in !223 (93ab3a71). Each test fails
  when the behaviour is taken out (idle lock removed; key put in storage).