package auth

import (
	"context"
	"crypto/tls"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"syscall"
	"time"
)

// The person names the domain, so what is fetched is limited: https on its
// standard port, public addresses only, no redirects, a short time and a small
// answer. The checks follow cloistr-email's nip05_guard.go; both move to the
// shared helper in cloistr-common once it is released.
const (
	nip05Timeout     = 5 * time.Second
	nip05MaxResponse = 64 << 10
)

// ErrNIP05Unchecked is the one answer for every lookup that did not work. The
// reason is logged, never returned.
var ErrNIP05Unchecked = errors.New("this NIP-05 address could not be checked")

var errNIP05NotPublic = errors.New("not a public address")

// nip05Fetcher looks up NIP-05 addresses. allowAddr decides on each address
// about to be connected to; tests replace it to reach a local server.
type nip05Fetcher struct {
	client    *http.Client
	allowAddr func(netip.AddrPort) bool
}

func newNIP05Fetcher() *nip05Fetcher {
	f := &nip05Fetcher{allowAddr: func(a netip.AddrPort) bool { return a.Port() == 443 && isPublicAddr(a.Addr()) }}
	dialer := &net.Dialer{
		// Runs after the name is resolved, on the address the socket is about
		// to connect to, so a name that points inside is refused as well.
		Control: func(_, address string, _ syscall.RawConn) error {
			a, err := netip.ParseAddrPort(address)
			if err != nil {
				return err
			}
			if !f.allowAddr(a) {
				return fmt.Errorf("%w: %s", errNIP05NotPublic, address)
			}
			return nil
		},
	}
	f.client = &http.Client{
		Timeout: nip05Timeout,
		Transport: &http.Transport{
			Proxy:             nil, // a proxy would connect unchecked
			DialContext:       dialer.DialContext,
			DisableKeepAlives: true,
		},
		// NIP-05: redirects from this endpoint must be ignored.
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return errors.New("redirects are not followed")
		},
	}
	return f
}

// fetch returns the public key and relays an address names.
func (f *nip05Fetcher) fetch(ctx context.Context, address string) (string, []string, error) {
	name, domain, ok := strings.Cut(address, "@")
	if !ok || name == "" {
		return "", nil, errors.New("expected username@domain")
	}
	if err := checkNIP05Domain(domain); err != nil {
		return "", nil, err
	}

	u := url.URL{
		Scheme:   "https",
		Host:     domain,
		Path:     "/.well-known/nostr.json",
		RawQuery: url.Values{"name": {name}}.Encode(),
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return "", nil, err
	}
	resp, err := f.client.Do(req)
	if err != nil {
		return "", nil, err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return "", nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, nip05MaxResponse+1))
	if err != nil {
		return "", nil, err
	}
	if len(body) > nip05MaxResponse {
		return "", nil, errors.New("answer too large")
	}
	var data NIP05Response
	if err := json.Unmarshal(body, &data); err != nil {
		return "", nil, fmt.Errorf("invalid answer: %w", err)
	}
	pubkey, ok := data.Names[name]
	if !ok {
		return "", nil, errors.New("name not listed")
	}
	if raw, err := hex.DecodeString(pubkey); err != nil || len(raw) != 32 {
		return "", nil, errors.New("invalid public key")
	}
	return pubkey, data.Relays[pubkey], nil
}

// nip05Reason is why a lookup failed, for the log. What the network says names
// the address the person typed, so only the kind of failure is kept of that.
func nip05Reason(err error) string {
	var asked *url.Error
	if !errors.As(err, &asked) {
		return err.Error()
	}
	var dns *net.DNSError
	var cert *tls.CertificateVerificationError
	switch {
	case errors.Is(err, errNIP05NotPublic):
		return errNIP05NotPublic.Error()
	case asked.Timeout():
		return "timed out"
	case errors.As(err, &dns):
		return "host name not resolved"
	case errors.As(err, &cert):
		return "certificate refused"
	}
	return "request failed"
}

// checkNIP05Domain refuses what can only name something internal: IP addresses
// in any spelling, single-label names and local suffixes. A port, path or user
// part is refused too.
func checkNIP05Domain(domain string) error {
	d := strings.ToLower(strings.TrimSuffix(domain, "."))
	if d == "" || strings.ContainsFunc(d, func(r rune) bool { return r <= ' ' || strings.ContainsRune(`:[]/\@?#%`, r) }) {
		return errors.New("not a domain name")
	}
	labels := strings.Split(d, ".")
	last := labels[len(labels)-1]
	// A numeric or hex last label is an IP address (127.1, 0x7f.1), not a TLD.
	if len(labels) < 2 || strings.Trim(last, "0123456789") == "" || strings.HasPrefix(last, "0x") {
		return errNIP05NotPublic
	}
	for _, suffix := range []string{".local", ".localhost", ".internal", ".svc", ".lan", ".home.arpa"} {
		if strings.HasSuffix("."+d, suffix) {
			return errNIP05NotPublic
		}
	}
	return nil
}

var nonPublicPrefixes = func() []netip.Prefix {
	var out []netip.Prefix
	for _, p := range []string{
		"0.0.0.0/8", "100.64.0.0/10", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24",
		"198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "240.0.0.0/4",
		// IPv6 that carries an IPv4 address, or is not routed.
		"::/96", "64:ff9b::/96", "64:ff9b:1::/48", "100::/64", "2001::/32", "2001:db8::/32", "2002::/16", "fec0::/10",
	} {
		out = append(out, netip.MustParsePrefix(p))
	}
	return out
}()

// isPublicAddr reports whether a is a globally routable unicast address.
func isPublicAddr(a netip.Addr) bool {
	a = a.Unmap()
	if !a.IsGlobalUnicast() || a.IsPrivate() {
		return false // also loopback, link-local (cloud metadata), multicast
	}
	for _, p := range nonPublicPrefixes {
		if p.Contains(a) {
			return false
		}
	}
	return true
}
