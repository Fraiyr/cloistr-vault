package api_test

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
)

// Passkey sign-in by email is open to anybody. Its answers must not tell an
// address with an account from one without.
//
// Skipped unless VAULT_TEST_PG_DSN is set; see internal/testutil/pgtest.
func TestPasskeyLogin_DoesNotSayWhetherAnAddressHasAnAccount(t *testing.T) {
	srv := newE2EServer(t)
	known := fmt.Sprintf("known-%s@example.test", uuid.NewString())
	unknown := fmt.Sprintf("other-%s@example.test", uuid.NewString())
	call(t, srv, http.MethodPost, "/api/v1/auth/register", "", mustJSON(t, map[string]interface{}{
		"method":     "email",
		"email":      known,
		"auth_key":   zkAuthKey,
		"vault_data": []byte(`{"v":2}`),
	}), http.StatusCreated, nil)

	begin := func(email string) string {
		return answer(t, srv, "/api/v1/auth/webauthn/login/begin", mustJSON(t, map[string]string{"email": email}))
	}
	if k, u := begin(known), begin(unknown); k != u {
		t.Errorf("begin answers differ:\n known:   %s\n unknown: %s", k, u)
	}

	authn := newAuthenticator(t)
	finish := func(email string) string {
		return answer(t, srv, "/api/v1/auth/webauthn/login/finish",
			authn.assertion(t, authn.key, "AAAA", []byte("handle"), map[string]string{"email": email}))
	}
	if k, u := finish(known), finish(unknown); k != u {
		t.Errorf("finish answers differ:\n known:   %s\n unknown: %s", k, u)
	}
}

// answer posts body and returns status and body as one string.
func answer(t *testing.T, srv *httptest.Server, path string, body []byte) string {
	t.Helper()
	resp, err := srv.Client().Post(srv.URL+path, "application/json", bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	return fmt.Sprintf("%d %s", resp.StatusCode, b)
}
