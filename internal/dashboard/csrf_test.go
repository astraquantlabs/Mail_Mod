package dashboard

import (
	"net/http/httptest"
	"testing"
)

func TestCSRFRequiresSignedDoubleSubmitAndAllowedOrigin(t *testing.T) {
	auth := NewSupabaseAuth(AuthConfig{CSRFSecret: "abcdef0123456789abcdef0123456789", AllowedOrigins: "https://dashboard.example.test"})
	w := httptest.NewRecorder()
	r := httptest.NewRequest("GET", "https://dashboard.example.test/dashboard", nil)
	auth.EnsureCSRF(w, r)
	cookies := w.Result().Cookies()
	if len(cookies) == 0 {
		t.Fatal("expected CSRF cookie")
	}
	req := httptest.NewRequest("PATCH", "https://dashboard.example.test/api/guilds/123456789012345678/settings", nil)
	req.AddCookie(cookies[0])
	req.Header.Set("X-CSRF-Token", cookies[0].Value)
	req.Header.Set("Origin", "https://dashboard.example.test")
	if !auth.ValidateCSRF(req) {
		t.Fatal("expected valid CSRF token and origin")
	}
	req.Header.Set("Origin", "https://evil.example")
	if auth.ValidateCSRF(req) {
		t.Fatal("unexpectedly accepted foreign origin")
	}
}
