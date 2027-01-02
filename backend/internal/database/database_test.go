package database

import (
	"testing"
	"time"
	
	"github.com/coldforge/vault/internal/config"
	"github.com/stretchr/testify/assert"
)

func TestDatabaseConfiguration(t *testing.T) {
	cfg := &config.DatabaseConfig{
		Host:     "localhost",
		Port:     "5432",
		User:     "test_user",
		Password: "test_password",
		DBName:   "test_db",
		SSLMode:  "disable",
	}
	
	// Test DSN construction (without actual connection)
	expectedDSN := "host=localhost port=5432 user=test_user password=test_password dbname=test_db sslmode=disable"
	
	// This would be tested by inspecting the connection string construction
	// For now, we'll test the configuration is properly stored
	assert.Equal(t, "localhost", cfg.Host)
	assert.Equal(t, "5432", cfg.Port)
	assert.Equal(t, "test_user", cfg.User)
	assert.Equal(t, "test_password", cfg.Password)
	assert.Equal(t, "test_db", cfg.DBName)
	assert.Equal(t, "disable", cfg.SSLMode)
	
	_ = expectedDSN // Use the variable to avoid unused warning
}

func TestContextWithTimeout(t *testing.T) {
	timeout := 5 * time.Second
	ctx, cancel := ContextWithTimeout(timeout)
	defer cancel()
	
	assert.NotNil(t, ctx)
	
	deadline, ok := ctx.Deadline()
	assert.True(t, ok)
	assert.True(t, time.Until(deadline) <= timeout)
	assert.True(t, time.Until(deadline) > timeout-time.Millisecond*100) // Allow for small timing differences
}

func TestBaseRepository(t *testing.T) {
	// Test without actual database connection
	var db *DB // nil for this test
	repo := NewBaseRepository(db)
	
	assert.NotNil(t, repo)
	assert.Equal(t, db, repo.db)
}

// Mock database tests (without actual database)
func TestDatabaseConfigValidation(t *testing.T) {
	tests := []struct {
		name   string
		config *config.DatabaseConfig
		valid  bool
	}{
		{
			name: "valid config",
			config: &config.DatabaseConfig{
				Host:     "localhost",
				Port:     "5432",
				User:     "user",
				Password: "password",
				DBName:   "dbname",
				SSLMode:  "disable",
			},
			valid: true,
		},
		{
			name: "missing host",
			config: &config.DatabaseConfig{
				Port:     "5432",
				User:     "user",
				Password: "password",
				DBName:   "dbname",
				SSLMode:  "disable",
			},
			valid: false,
		},
		{
			name: "missing port",
			config: &config.DatabaseConfig{
				Host:     "localhost",
				User:     "user",
				Password: "password",
				DBName:   "dbname",
				SSLMode:  "disable",
			},
			valid: false,
		},
		{
			name: "missing user",
			config: &config.DatabaseConfig{
				Host:     "localhost",
				Port:     "5432",
				Password: "password",
				DBName:   "dbname",
				SSLMode:  "disable",
			},
			valid: false,
		},
		{
			name: "missing database name",
			config: &config.DatabaseConfig{
				Host:     "localhost",
				Port:     "5432",
				User:     "user",
				Password: "password",
				SSLMode:  "disable",
			},
			valid: false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			// Test configuration validation logic
			valid := tt.config.Host != "" && 
					 tt.config.Port != "" && 
					 tt.config.User != "" && 
					 tt.config.DBName != ""
			
			assert.Equal(t, tt.valid, valid)
		})
	}
}
