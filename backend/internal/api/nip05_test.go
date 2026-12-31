package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/coldforge/vault/internal/auth"
	"github.com/coldforge/vault/internal/config"
	"github.com/gin-gonic/gin"
)

func TestNIP05LookupNeedsASession(t *testing.T) {
	routers := map[string]*gin.Engine{
		"SetupRouter":     SetupRouter(nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, "", config.AuthConfig{}, config.ClientConfig{}, nil),
		"SetupTestRouter": SetupTestRouter(nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil),
	}
	for name, r := range routers {
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, httptest.NewRequest("GET", "/api/v1/nip05/lookup?address=a@127.0.0.1", nil))
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s: %d, want 401", name, rec.Code)
		}
	}
}

func TestNIP05LookupErrorIsPlain(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/lookup", NewHandlers(&auth.AuthService{}, nil).LookupNIP05)
	bodies := map[string]bool{}
	for _, address := range []string{"a@127.0.0.1", "a@localhost:22", "a@no-such-name.invalid"} {
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, httptest.NewRequest("GET", "/lookup?address="+address, nil))
		if rec.Code != http.StatusNotFound || !strings.Contains(rec.Body.String(), "could not be checked") {
			t.Errorf("%s: %d %s", address, rec.Code, rec.Body)
		}
		bodies[rec.Body.String()] = true
	}
	if len(bodies) != 1 {
		t.Errorf("the answers differ: %v", bodies)
	}
}
