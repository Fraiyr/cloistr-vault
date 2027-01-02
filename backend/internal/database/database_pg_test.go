package database_test

import (
	"database/sql"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"

	"github.com/coldforge/vault/internal/config"
	"github.com/coldforge/vault/internal/database"
	"github.com/coldforge/vault/internal/testutil/pgtest"
)

// Skipped unless VAULT_TEST_PG_DSN is set; see internal/testutil/pgtest.

func addUser(t *testing.T, q interface {
	Exec(string, ...any) (sql.Result, error)
}, email string) uuid.UUID {
	t.Helper()
	id := uuid.New()
	if _, err := q.Exec(`INSERT INTO users (id, email) VALUES ($1, $2)`, id, email); err != nil {
		t.Fatal(err)
	}
	return id
}

func TestCleanupExpiredSessions_KeepsLiveOnes(t *testing.T) {
	db := pgtest.FreshDB(t)
	user := addUser(t, db, "a@example.test")
	for token, expires := range map[string]time.Time{
		"expired": time.Now().Add(-time.Hour),
		"live":    time.Now().Add(time.Hour),
	} {
		if _, err := db.Exec(`INSERT INTO sessions (user_id, token, expires_at) VALUES ($1, $2, $3)`, user, token, expires); err != nil {
			t.Fatal(err)
		}
	}

	if err := db.CleanupExpiredSessions(); err != nil {
		t.Fatal(err)
	}

	var left string
	if err := db.QueryRow(`SELECT string_agg(token, ',') FROM sessions`).Scan(&left); err != nil {
		t.Fatal(err)
	}
	if left != "live" {
		t.Errorf("sessions left: %q, want only the live one", left)
	}
}

func TestWithTransaction_KeepsNothingUnlessItSucceeds(t *testing.T) {
	db := pgtest.FreshDB(t)
	exists := func(email string) bool {
		t.Helper()
		var found bool
		if err := db.QueryRow(`SELECT EXISTS (SELECT 1 FROM users WHERE email = $1)`, email).Scan(&found); err != nil {
			t.Fatal(err)
		}
		return found
	}

	if err := db.WithTransaction(func(tx *sql.Tx) error {
		addUser(t, tx, "kept@example.test")
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	if !exists("kept@example.test") {
		t.Error("a successful transaction was not saved")
	}

	failed := errors.New("failed halfway")
	if err := db.WithTransaction(func(tx *sql.Tx) error {
		addUser(t, tx, "error@example.test")
		return failed
	}); !errors.Is(err, failed) {
		t.Errorf("error = %v, want %v", err, failed)
	}
	if exists("error@example.test") {
		t.Error("a failed transaction was saved")
	}

	func() {
		defer func() {
			if recover() == nil {
				t.Error("the panic was swallowed")
			}
		}()
		_ = db.WithTransaction(func(tx *sql.Tx) error {
			addUser(t, tx, "panic@example.test")
			panic("halfway")
		})
	}()
	if exists("panic@example.test") {
		t.Error("a transaction that panicked was saved")
	}
}

// A password is taken exactly as given: nothing in it is read as a setting.
func TestNewDatabase_PasswordIsNotReadAsSettings(t *testing.T) {
	admin := pgtest.FreshDB(t)
	server := map[string]string{}
	for _, setting := range strings.Fields(os.Getenv(pgtest.DSNEnv)) {
		k, v, _ := strings.Cut(setting, "=")
		server[k] = v
	}

	for _, password := range []string{
		"two words",
		"x sslmode=verify-full",
		`it's a back\slash\`,
		" spaces around ",
	} {
		t.Run(password, func(t *testing.T) {
			role := "vault_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
			if _, err := admin.Exec(`CREATE ROLE ` + role + ` LOGIN PASSWORD ` + pq.QuoteLiteral(password)); err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() {
				if _, err := admin.Exec(`DROP ROLE ` + role); err != nil {
					t.Error(err)
				}
			})

			cfg := config.DatabaseConfig{
				Host: server["host"], Port: server["port"], User: role,
				Password: password, DBName: "postgres", SSLMode: "disable",
			}
			db, err := database.NewDatabase(&cfg)
			if err != nil {
				t.Fatalf("the right password was refused: %v", err)
			}
			_ = db.Close()

			cfg.Password = password + "x"
			if db, err := database.NewDatabase(&cfg); err == nil {
				_ = db.Close()
				t.Error("a wrong password was accepted, so this server does not check them and the test proves nothing")
			}
		})
	}
}
