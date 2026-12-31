package auth

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"

	"github.com/coldforge/vault/internal/observability"
)

const testKey = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

// siteFetcher sends every lookup to a local TLS server running h. The address
// check stays in place unless allow says otherwise.
func siteFetcher(t *testing.T, allow func(netip.AddrPort) bool, h http.HandlerFunc) *nip05Fetcher {
	t.Helper()
	srv := httptest.NewTLSServer(h)
	t.Cleanup(srv.Close)
	f := newNIP05Fetcher()
	if allow != nil {
		f.allowAddr = allow
	}
	tr := f.client.Transport.(*http.Transport)
	tr.TLSClientConfig = srv.Client().Transport.(*http.Transport).TLSClientConfig.Clone()
	tr.TLSClientConfig.ServerName = "example.com" // the test certificate's name
	guarded := tr.DialContext
	tr.DialContext = func(ctx context.Context, network, _ string) (net.Conn, error) {
		return guarded(ctx, network, srv.Listener.Addr().String())
	}
	return f
}

func anyAddr(netip.AddrPort) bool { return true }

func TestNIP05FetchFindsTheKey(t *testing.T) {
	var asked string
	f := siteFetcher(t, anyAddr, func(w http.ResponseWriter, r *http.Request) {
		asked = r.URL.String()
		_, _ = w.Write([]byte(`{"names":{"a&b=c":"` + testKey + `"},"relays":{"` + testKey + `":["wss://r.example"]}}`))
	})
	key, relays, err := f.fetch(context.Background(), "a&b=c@site.example")
	if err != nil || key != testKey || len(relays) != 1 {
		t.Fatalf("got %q %v %v", key, relays, err)
	}
	if asked != "/.well-known/nostr.json?name=a%26b%3Dc" {
		t.Errorf("asked %q", asked)
	}
}

func TestNIP05FetchRefusesALocalAddressBehindAName(t *testing.T) {
	reached := false
	f := siteFetcher(t, nil, func(http.ResponseWriter, *http.Request) { reached = true })
	_, _, err := f.fetch(context.Background(), "a@site.example")
	if !errors.Is(err, errNIP05NotPublic) || reached {
		t.Fatalf("err %v, reached %v", err, reached)
	}
}

func TestNIP05FetchLimits(t *testing.T) {
	good := `{"names":{"a":"` + testKey + `"}}`
	hits := 0
	for name, h := range map[string]http.HandlerFunc{
		"redirect": func(w http.ResponseWriter, r *http.Request) {
			hits++
			if r.URL.Path == "/elsewhere" {
				_, _ = w.Write([]byte(good))
				return
			}
			http.Redirect(w, r, "/elsewhere", http.StatusFound)
		},
		"too large": func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write([]byte(good + strings.Repeat(" ", nip05MaxResponse)))
		},
		"not listed": func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte(`{"names":{}}`)) },
		"not a key": func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write([]byte(`{"names":{"a":"` + strings.Repeat("z", 64) + `"}}`))
		},
		"server error": func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(500); _, _ = w.Write([]byte(good)) },
	} {
		if key, _, err := siteFetcher(t, anyAddr, h).fetch(context.Background(), "a@site.example"); err == nil {
			t.Errorf("%s: accepted, key %q", name, key)
		}
	}
	if hits != 1 {
		t.Errorf("redirect followed: %d requests", hits)
	}
	if c := newNIP05Fetcher().client; c.Timeout != nip05Timeout || c.Transport.(*http.Transport).Proxy != nil {
		t.Error("the client needs its time limit and no proxy")
	}
}

func TestNIP05DomainAndAddressChecks(t *testing.T) {
	for _, d := range []string{"", "localhost", "vault", "127.0.0.1", "127.1", "0x7f.1", "1.2.3.4.", "[::1]", "a.example:8080", "a.example/x",
		"u@a.example", "a.example?x", "a.example#", "a .example", "a\n.example", "db.svc", "x.cluster.local", "x.internal", "nas.lan"} {
		if checkNIP05Domain(d) == nil {
			t.Errorf("domain %q accepted", d)
		}
	}
	for _, d := range []string{"cloistr.xyz", "me.staging.cloistr.xyz", "Example.COM.", "xn--bcher-kva.example"} {
		if err := checkNIP05Domain(d); err != nil {
			t.Errorf("domain %q refused: %v", d, err)
		}
	}
	for _, a := range []string{"127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1",
		"255.255.255.255", "::1", "::", "fc00::1", "fe80::1", "::ffff:10.0.0.1", "::10.0.0.1", "64:ff9b::a00:1", "2002:a00:1::"} {
		if isPublicAddr(netip.MustParseAddr(a)) {
			t.Errorf("%s counts as public", a)
		}
	}
	for _, a := range []string{"1.1.1.1", "72.18.53.189", "2606:4700::1111"} {
		if !isPublicAddr(netip.MustParseAddr(a)) {
			t.Errorf("%s counts as not public", a)
		}
	}
	allow := newNIP05Fetcher().allowAddr
	if !allow(netip.MustParseAddrPort("1.1.1.1:443")) || allow(netip.MustParseAddrPort("1.1.1.1:22")) {
		t.Error("only port 443 may be connected to")
	}
}

// Whatever went wrong, the caller learns only that the check did not work.
func TestLookupNIP05GivesOnePlainError(t *testing.T) {
	observability.InitLogger("error")
	for _, address := range []string{"nonsense", "a@127.0.0.1", "a@localhost", "a@no-such-name.invalid"} {
		_, _, err := (&AuthService{}).LookupNIP05(context.Background(), address)
		if err != ErrNIP05Unchecked {
			t.Errorf("%s: %v", address, err)
		}
	}
}
