package api_test

import (
	"bytes"
	"encoding/base64"
	"encoding/hex"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/coldforge/vault/internal/observability"
)

type lockedBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (l *lockedBuffer) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.b.Write(p)
}

// Runs Vault's main flows with known names, addresses, keys and tokens, and
// searches every line for them, at the chattiest level. Anything the server
// prints past the logger (fmt, gin) is caught through standard output.
func TestNoLineNamesAPerson(t *testing.T) {
	srv, _ := newE2EServerWithDB(t)
	var lines lockedBuffer
	out, errOut, ginOut, ginErr := os.Stdout, os.Stderr, gin.DefaultWriter, gin.DefaultErrorWriter
	pr, pw, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	drained := make(chan struct{})
	go func() { _, _ = io.Copy(&lines, pr); close(drained) }()
	os.Stdout, os.Stderr, gin.DefaultWriter, gin.DefaultErrorWriter = pw, pw, pw, pw
	restore := sync.OnceFunc(func() {
		os.Stdout, os.Stderr, gin.DefaultWriter, gin.DefaultErrorWriter = out, errOut, ginOut, ginErr
		observability.InitLogger("error")
		_ = pw.Close()
		<-drained
	})
	t.Cleanup(restore)
	observability.InitLogger("debug")

	const (
		email    = "marguerite.long@private-mail.example"
		stranger = "someone.unknown@private-mail.example"
		device   = "Marguerites-iPhone"
		looked   = "theodora@no-such-place.invalid"
		asked    = "theophilus"
		file     = "tax-return-2026.pdf"
		recovery = "WXYZ-7788-QRST-9911"
	)
	known := map[string]string{"email": email, "unknown email": stranger, "device name": device, "address looked up": looked,
		"its domain": "no-such-place", "name asked for": asked, "file name": file, "recovery code": recovery, "auth key": zkAuthKey, "caller's address": "198.51.100.77"}

	// E-mail account, passkey, proof, recovery.
	var reg loginResult
	call(t, srv, http.MethodPost, "/api/v1/auth/register", "", mustJSON(t, map[string]any{
		"method": "email", "email": email, "auth_key": zkAuthKey, "vault_data": []byte(`{"v":2}`)}), http.StatusCreated, &reg)
	known["session token"] = reg.Token
	call(t, srv, http.MethodPost, "/api/v1/auth/login", "", mustJSON(t, map[string]string{
		"method": "email", "email": stranger, "auth_key": zkAuthKey}), http.StatusUnauthorized, nil)
	authn := newAuthenticator(t)
	var creation publicKeyOptions
	proof := proveEmail(t, srv, reg.Token, "add_passkey")
	known["proof"] = proof
	callProof(t, srv, http.MethodPost, "/api/v1/user/webauthn/register/begin", reg.Token, proof, nil, http.StatusOK, &creation)
	callProof(t, srv, http.MethodPost, "/api/v1/user/webauthn/register/finish?name="+device, reg.Token, proof,
		authn.attestation(t, creation.PublicKey.Challenge), http.StatusCreated, nil)
	known["passkey challenge"] = creation.PublicKey.Challenge
	recoverBody := func(who string) []byte {
		return mustJSON(t, map[string]any{"email": who, "recovery_code": recovery, "new_auth_key": zkAuthKey, "vault_data": []byte(`{"v":2}`)})
	}
	for _, who := range []string{email, stranger} {
		status(t, srv.URL, http.MethodPost, "/api/v1/auth/recover", "", recoverBody(who))
	}

	// Nostr account.
	pub, token := nostrAccount(t, srv)
	known["public key, 9 characters"], known["nostr session token"] = pub[:9], token

	// Lookups, a foreign client's query, an id that is none, a wrong token.
	status(t, srv.URL, http.MethodGet, "/api/v1/nip05/lookup?address="+looked, token, nil)
	status(t, srv.URL, http.MethodPost, "/api/v1/nip05/verify", token, mustJSON(t, map[string]string{"nip05_address": looked}))
	status(t, srv.URL, http.MethodGet, "/.well-known/nostr.json?name="+asked, "", nil)
	status(t, srv.URL, http.MethodGet, "/api/v1/vault?token="+token+"&email="+email, token, nil)
	status(t, srv.URL, http.MethodGet, "/api/v1/entries/"+file, token, nil)
	status(t, srv.URL, http.MethodGet, "/"+file, "", nil)
	status(t, srv.URL, http.MethodGet, "/api/v1/vault", token+"x", nil)
	call(t, srv, http.MethodGet, "/api/v1/user/profile", token, nil, http.StatusOK, nil)
	log.Printf("a library says: %s", email)

	restore()
	all := lines.b.String()
	for what, value := range known {
		forms := []string{value, strings.ReplaceAll(value, "@", "%40"), hex.EncodeToString([]byte(value)), base64.StdEncoding.EncodeToString([]byte(value))}
		for _, f := range forms {
			if f == "" {
				t.Fatalf("no value for %s", what)
			}
			if i := strings.Index(all, f); i >= 0 {
				start := strings.LastIndex(all[:i], "\n") + 1
				line, _, _ := strings.Cut(all[start:], "\n")
				t.Errorf("%s stands in a line: %s", what, line)
				break
			}
		}
	}
	// The lines were really there to search.
	for _, want := range []string{"user registered", "WebAuthn credential registered", "recovery attempt", "Nostr authentication", "NIP-05 lookup failed", `"route":"/api/v1/vault"`, "a library says"} {
		if !strings.Contains(all, want) {
			t.Errorf("no line with %q", want)
		}
	}
}

// status sends a request whose answer does not matter here.
func status(t *testing.T, base, method, path, token string, body []byte) {
	t.Helper()
	req, err := http.NewRequest(method, base+path, bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Real-IP", "198.51.100.77")
	req.Header.Set("Cookie", "auth_token=cookie-of-a-person-123456")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
}
