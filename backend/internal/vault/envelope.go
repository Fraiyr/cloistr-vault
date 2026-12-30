package vault

import (
	"encoding/base64"
	"encoding/json"
	"errors"
)

// ErrOtherKey: the vault being saved was made with another key than the stored
// one, so saving it would put one vault in place of another.
var ErrOtherKey = errors.New("vault was made with another key")

// passwordKey is the public part of how a vault's key is derived from the
// master password. A save copies it unchanged; only account recovery, which
// has its own route, replaces it.
type passwordKey struct {
	KDF    string `json:"kdf"`
	Params struct {
		N int `json:"N"`
		R int `json:"r"`
		P int `json:"p"`
	} `json:"params"`
	Salt string `json:"salt"`
}

// passwordKeyOf reads it from a v2 vault envelope (packages/vault-crypto
// envelope.ts). ok is false for an empty vault and for the format before v2.
func passwordKeyOf(data []byte) (key passwordKey, ok bool) {
	var envelope struct {
		Version int `json:"v"`
		Wraps   []struct {
			Type string `json:"type"`
			passwordKey
		} `json:"wraps"`
	}
	if json.Unmarshal(data, &envelope) != nil {
		// Some clients encode the envelope once more.
		inner, err := base64.StdEncoding.DecodeString(string(data))
		if err != nil || json.Unmarshal(inner, &envelope) != nil {
			return passwordKey{}, false
		}
	}
	if envelope.Version != 2 {
		return passwordKey{}, false
	}
	for _, w := range envelope.Wraps {
		if w.Type == "password" {
			return w.passwordKey, true
		}
	}
	return passwordKey{}, false
}

// keepsKey reports whether next may be saved over stored.
func keepsKey(stored, next []byte) bool {
	was, ok := passwordKeyOf(stored)
	if !ok {
		return true // nothing to compare with: empty, or not upgraded to v2 yet
	}
	is, ok := passwordKeyOf(next)
	return ok && is == was
}
