package api

import (
	"net/http"
	"sync"
	"testing"
)

// The first page load of a brand-new Cloistr account sends several requests at
// once. All of them must find the account, whichever one creates it.
func TestFirstRequestsOfANewAccountAllSucceed(t *testing.T) {
	s := newAccountSetup(t)
	for round := 0; round < 5; round++ {
		pubkey := string("0123456789"[round]) + pubkeyA[1:]
		const n = 6
		codes := make([]int, n)
		var ready, done sync.WaitGroup
		start := make(chan struct{})
		for i := 0; i < n; i++ {
			ready.Add(1)
			done.Add(1)
			go func(i int) {
				defer done.Done()
				ready.Done()
				<-start
				codes[i], _ = s.do(call{"GET", "/vault", pubkey, "", pubkey, ""})
			}(i)
		}
		ready.Wait()
		close(start)
		done.Wait()
		for i, code := range codes {
			if code != http.StatusOK {
				t.Errorf("round %d, request %d: %d, want 200", round, i, code)
			}
		}
		var accounts int
		if err := s.db.QueryRow(`SELECT count(*) FROM auth_methods WHERE nostr_pubkey = $1`, pubkey).Scan(&accounts); err != nil || accounts != 1 {
			t.Errorf("round %d: %d accounts (%v), want 1", round, accounts, err)
		}
	}
}
