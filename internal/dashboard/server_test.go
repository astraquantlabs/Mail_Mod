package dashboard

import (
	"net/http/httptest"
	"testing"
)

func TestProtectedOwnerPageFailsClosedWithoutAuthenticator(t *testing.T) {
	s := New(nil, nil, nil, nil, nil)
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/owner", nil))
	if w.Code != 503 {
		t.Fatalf("status=%d, want 503", w.Code)
	}
}
func TestGuildPageRejectsMalformedGuildID(t *testing.T) {
	s := New(nil, nil, nil, nil, nil)
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/guilds/not-a-snowflake/overview", nil))
	if w.Code != 400 {
		t.Fatalf("status=%d, want 400", w.Code)
	}
}
func TestHealthEndpointIsAvailable(t *testing.T) {
	s := New(nil, nil, nil, nil, nil)
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/healthz", nil))
	if w.Code != 200 || w.Body.String() != "ok" {
		t.Fatalf("health response: %d %q", w.Code, w.Body.String())
	}
}
