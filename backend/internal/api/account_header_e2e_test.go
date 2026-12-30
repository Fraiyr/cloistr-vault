package api

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/coldforge/vault/internal/auth"
	"github.com/coldforge/vault/internal/config"
	"github.com/coldforge/vault/internal/database"
	"github.com/coldforge/vault/internal/testutil/pgtest"
	"github.com/coldforge/vault/internal/vault"
	"github.com/gin-gonic/gin"
)

// envelope is a v2 vault as the page stores it, reduced to what the server
// may look at.
func envelope(salt, body string) string {
	return base64.StdEncoding.EncodeToString([]byte(
		`{"v":2,"wraps":[{"type":"password","kdf":"scrypt","params":{"N":32768,"r":8,"p":1},"salt":"` + salt + `","nonce":"n","ct":"c"}],"nonce":"n","ct":"` + body + `"}`))
}

type accountSetup struct {
	t      *testing.T
	db     *database.DB
	auth   *auth.AuthService
	router *gin.Engine
}

const (
	pubkeyA = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
	pubkeyB = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
)

func newAccountSetup(t *testing.T) accountSetup {
	gin.SetMode(gin.TestMode)
	db := pgtest.FreshDB(t)
	signer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie("auth_token")
		if err != nil {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		_, _ = w.Write([]byte(`{"pubkey":"` + strings.TrimPrefix(c.Value, "session-of-") + `"}`))
	}))
	t.Cleanup(signer.Close)

	svc := auth.NewAuthService(db.DB, nil)
	h := NewHandlers(svc, vault.NewService(db))
	router := gin.New()
	g := router.Group("/api/v1", AuthMiddleware(svc, config.AuthConfig{SignerURL: signer.URL, CookieName: "auth_token"}))
	g.GET("/vault", h.GetVault)
	g.PUT("/vault", h.UpdateVault)
	ok := func(c *gin.Context) { c.Status(http.StatusOK) }
	g.DELETE("/account", ok)
	g.POST("/auth/reauth", ok)
	g.POST("/auth/logout", ok)
	return accountSetup{t, db, svc, router}
}

type call struct {
	method, path, cookie, bearer, account, body string
}

func (s accountSetup) do(c call) (int, string) {
	s.t.Helper()
	req := httptest.NewRequest(c.method, "/api/v1"+c.path, strings.NewReader(c.body))
	req.Header.Set("Content-Type", "application/json")
	if c.cookie != "" {
		req.AddCookie(&http.Cookie{Name: "auth_token", Value: "session-of-" + c.cookie})
	}
	if c.bearer != "" {
		req.Header.Set("Authorization", "Bearer "+c.bearer)
	}
	if c.account != "" {
		req.Header.Set("X-Vault-Account", c.account)
	}
	rec := httptest.NewRecorder()
	s.router.ServeHTTP(rec, req)
	var body struct {
		Code string `json:"code"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &body)
	return rec.Code, body.Code
}

func (s accountSetup) stored(pubkey string) (data string, version int) {
	s.t.Helper()
	var raw []byte
	if err := s.db.QueryRow(`SELECT v.encrypted_data, v.version FROM vaults v
		JOIN auth_methods am ON am.user_id = v.user_id WHERE am.nostr_pubkey = $1`, pubkey).Scan(&raw, &version); err != nil {
		s.t.Fatal(err)
	}
	return base64.StdEncoding.EncodeToString(raw), version
}

func put(blob string, version string) string {
	return `{"encrypted_data":"` + blob + `","version":` + version + `}`
}

func TestRequestNamesItsAccount(t *testing.T) {
	s := newAccountSetup(t)
	mine := envelope("salt-b", "b")
	if code, _ := s.do(call{"PUT", "/vault", pubkeyB, "", pubkeyB, put(mine, "0")}); code == http.StatusOK {
		t.Fatal("a wrong version was accepted")
	}
	if code, c := s.do(call{"PUT", "/vault", pubkeyB, "", pubkeyB, put(mine, "1")}); code != http.StatusOK {
		t.Fatalf("own first save: %d %s", code, c)
	}

	other := envelope("salt-a", "a")
	refused := []struct {
		name string
		call call
		code string
	}{
		{"a save naming another account", call{"PUT", "/vault", pubkeyB, "", pubkeyA, put(other, "2")}, "ACCOUNT_MISMATCH"},
		{"a save naming nobody", call{"PUT", "/vault", pubkeyB, "", "", put(other, "2")}, "ACCOUNT_REQUIRED"},
		{"a save whose own token is gone", call{"PUT", "/vault", pubkeyB, "gone", "", put(other, "2")}, "ACCOUNT_REQUIRED"},
		{"a read naming another account", call{"GET", "/vault", pubkeyB, "", pubkeyA, ""}, "ACCOUNT_MISMATCH"},
		{"account deletion naming nobody", call{"DELETE", "/account", pubkeyB, "", "", ""}, "ACCOUNT_REQUIRED"},
		{"account deletion naming another account", call{"DELETE", "/account", pubkeyB, "", pubkeyA, ""}, "ACCOUNT_MISMATCH"},
		{"a confirmation naming nobody", call{"POST", "/auth/reauth", pubkeyB, "", "", ""}, "ACCOUNT_REQUIRED"},
	}
	for _, tt := range refused {
		t.Run(tt.name, func(t *testing.T) {
			if status, code := s.do(tt.call); status != http.StatusConflict || code != tt.code {
				t.Errorf("got %d %s, want 409 %s", status, code, tt.code)
			}
			if data, version := s.stored(pubkeyB); data != mine || version != 2 {
				t.Errorf("stored vault changed (version %d)", version)
			}
		})
	}

	for name, c := range map[string]call{
		"a read naming its account":  {"GET", "/vault", pubkeyB, "", strings.ToUpper(pubkeyB), ""},
		"a read naming nobody":       {"GET", "/vault", pubkeyB, "", "", ""},
		"signing out always works":   {"POST", "/auth/logout", pubkeyB, "", pubkeyA, ""},
		"signing out, naming nobody": {"POST", "/auth/logout", pubkeyB, "", "", ""},
	} {
		if status, code := s.do(c); status != http.StatusOK {
			t.Errorf("%s: %d %s, want 200", name, status, code)
		}
	}
}

// A vault token belongs to one account whatever cookie the browser holds, so
// clients that only use a token need not send the name. If they do, it counts.
func TestTokenRequestsNameTheirAccountByUserID(t *testing.T) {
	s := newAccountSetup(t)
	user, err := s.auth.FindOrProvisionByNostrPubkey(pubkeyA)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(`INSERT INTO sessions (id, user_id, token, expires_at, created_at)
		VALUES (gen_random_uuid(), $1, 'token-a', NOW() + INTERVAL '1 hour', NOW())`, user.ID); err != nil {
		t.Fatal(err)
	}
	for i, account := range []string{"", user.ID.String(), pubkeyA} {
		version := string(rune('1' + i))
		if status, code := s.do(call{"PUT", "/vault", pubkeyB, "token-a", account, put(envelope("salt-a", "a"), version)}); status != http.StatusOK {
			t.Errorf("account %q: %d %s, want 200", account, status, code)
		}
	}
	if status, code := s.do(call{"PUT", "/vault", pubkeyB, "token-a", pubkeyB, put(envelope("salt-a", "a"), "4")}); status != http.StatusConflict || code != "ACCOUNT_MISMATCH" {
		t.Errorf("another account's name: %d %s, want 409", status, code)
	}
}

// A save keeps the password part of the stored vault. One that would change it
// comes from a vault made with another key, and is refused.
func TestSaveKeepsTheStoredKey(t *testing.T) {
	s := newAccountSetup(t)
	save := func(blob, version string) (int, string) {
		return s.do(call{"PUT", "/vault", pubkeyA, "", pubkeyA, put(blob, version)})
	}
	first := envelope("salt-1", "one")
	if status, code := save(first, "1"); status != http.StatusOK {
		t.Fatalf("first save into an empty vault: %d %s", status, code)
	}
	if status, code := save(envelope("salt-1", "two"), "2"); status != http.StatusOK {
		t.Fatalf("save with the same key: %d %s", status, code)
	}
	weaker := base64.StdEncoding.EncodeToString([]byte(`{"v":2,"wraps":[{"type":"password","kdf":"scrypt","params":{"N":2,"r":8,"p":1},"salt":"salt-1"}]}`))
	for name, blob := range map[string]string{
		"another salt":         envelope("salt-2", "x"),
		"other key settings":   weaker,
		"not a vault envelope": base64.StdEncoding.EncodeToString([]byte("U2FsdGVkX18")),
	} {
		if status, code := save(blob, "3"); status != http.StatusConflict || code != "VAULT_KEY_MISMATCH" {
			t.Errorf("%s: %d %s, want 409 VAULT_KEY_MISMATCH", name, status, code)
		}
	}
	if data, version := s.stored(pubkeyA); data != envelope("salt-1", "two") || version != 3 {
		t.Errorf("stored vault changed (version %d)", version)
	}
}

// Vaults from before the envelope format are re-keyed by the page once.
func TestOldFormatVaultCanStillBeUpgraded(t *testing.T) {
	s := newAccountSetup(t)
	old := base64.StdEncoding.EncodeToString([]byte("U2FsdGVkX1+old"))
	for i, blob := range []string{old, envelope("salt-1", "one")} {
		if status, code := s.do(call{"PUT", "/vault", pubkeyA, "", pubkeyA, put(blob, string(rune('1'+i)))}); status != http.StatusOK {
			t.Fatalf("save %d: %d %s", i+1, status, code)
		}
	}
}
