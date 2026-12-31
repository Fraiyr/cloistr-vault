package api

import (
	"net/http"
	"strings"

	"git.aegis-hq.xyz/coldforge/cloistr-common/errors"
	"github.com/coldforge/vault/internal/models"
	"github.com/gin-gonic/gin"
)

const (
	// accountHeader names the account a request is meant for: its Vault user
	// ID or its Nostr public key.
	accountHeader = "X-Vault-Account"

	codeAccountMismatch  = "ACCOUNT_MISMATCH"
	codeAccountRequired  = "ACCOUNT_REQUIRED"
	codeVaultKeyMismatch = "VAULT_KEY_MISMATCH"
)

// checkAccount answers 409 and returns false when the request is not meant for
// the account it was authenticated as.
//
// The browser attaches the Cloistr cookie by itself, and every open page
// shares it, so it says who is signed in now and not whom a page was opened
// for. A change authenticated by that cookie must therefore name its account.
// A Vault token was handed to one client for one account, so there the name is
// optional; whenever it is sent, it must match.
func checkAccount(c *gin.Context, user *models.User, byCookie bool) bool {
	if strings.HasSuffix(c.FullPath(), "/auth/logout") {
		return true // ends only the token it carries; never refuse it
	}
	name := c.GetHeader(accountHeader)
	if name == "" {
		read := c.Request.Method == http.MethodGet || c.Request.Method == http.MethodHead
		if read || !byCookie {
			return true
		}
		errors.Conflict(codeAccountRequired, "This page is out of date. Reload Vault.").Abort(c)
		return false
	}
	if strings.EqualFold(name, user.ID.String()) || (user.NostrPubkey != "" && strings.EqualFold(name, user.NostrPubkey)) {
		return true
	}
	errors.Conflict(codeAccountMismatch, "Another account is signed in here").Abort(c)
	return false
}
