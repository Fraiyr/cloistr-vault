package auth

import (
	"database/sql"
	"testing"
	
	"github.com/coldforge/vault/internal/crypto"
	"github.com/coldforge/vault/internal/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	_ "github.com/lib/pq"
)

// Mock database setup for testing
func setupTestDB(t *testing.T) *sql.DB {
	// In a real test, you'd use a test database or mock
	// For now, we'll create a mock structure
	return nil // TODO: Setup test database or use testify/mock
}

func TestNewAuthService(t *testing.T) {
	db := setupTestDB(t)
	service := NewAuthService(db, nil) // nil relay prefs client for testing

	assert.NotNil(t, service)
	assert.Equal(t, db, service.db)
}

func TestInvalidAuthMethods(t *testing.T) {
	service := NewAuthService(nil, nil) // nil DB and relay prefs for testing
	
	// Test invalid registration method
	req := &models.RegisterRequest{
		Method:    "invalid-method",
		VaultData: []byte("data"),
	}
	_, err := service.RegisterUser(req)
	assert.Equal(t, ErrInvalidAuthMethod, err)
	
	// Test invalid login method
	loginReq := &models.LoginRequest{
		Method: "invalid-method",
	}
	_, err = service.LoginUser(loginReq)
	assert.Equal(t, ErrInvalidAuthMethod, err)
}

func TestChallengeGeneration(t *testing.T) {
	// Test challenge generation without database dependencies
	challenge1, err := crypto.GenerateChallenge()
	require.NoError(t, err)
	
	challenge2, err := crypto.GenerateChallenge()
	require.NoError(t, err)
	
	// Challenges should be different
	assert.NotEqual(t, challenge1, challenge2)
	
	// Challenges should be proper length (64 hex chars = 32 bytes)
	assert.Len(t, challenge1, 64)
	assert.Len(t, challenge2, 64)
}

func TestNostrSignatureFlow(t *testing.T) {
	// Test Nostr signature verification without database
	kp, err := crypto.GenerateNostrKeyPair()
	require.NoError(t, err)
	
	challenge := "test-challenge-for-signature"
	
	// Sign challenge
	signature, err := kp.SignChallenge(challenge)
	require.NoError(t, err)
	
	// Verify signature
	valid := crypto.VerifyNostrSignature(challenge, signature, kp.PublicKeyHex())
	assert.True(t, valid)
	
	// Test with wrong challenge
	wrongValid := crypto.VerifyNostrSignature("wrong-challenge", signature, kp.PublicKeyHex())
	assert.False(t, wrongValid)
}

// Benchmark tests
func BenchmarkPasswordHashing(b *testing.B) {
	password := "benchmark-password"
	salt, _ := crypto.GenerateSalt()
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, _ = crypto.HashPassword(password, salt)
	}
}

func BenchmarkPasswordVerification(b *testing.B) {
	password := "benchmark-password"
	salt, _ := crypto.GenerateSalt()
	hash, _ := crypto.HashPassword(password, salt)
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = crypto.VerifyPassword(password, salt, hash)
	}
}