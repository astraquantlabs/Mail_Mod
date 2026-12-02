package dashboard

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestEmbeddedDashboardAssetsAreServed(t *testing.T) {
	s := New(nil, nil, nil, nil, nil)
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/static/style.css", nil))
	if w.Code != 200 || !strings.Contains(w.Body.String(), "color-scheme:dark") {
		t.Fatalf("static CSS response status=%d", w.Code)
	}
}

func TestHomePageRendersDiscordLoginLink(t *testing.T) {
	s := New(nil, nil, nil, nil, nil)
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/", nil))
	if w.Code != 200 || !strings.Contains(w.Body.String(), "/auth/login") {
		t.Fatalf("home response status=%d", w.Code)
	}
}

func TestHomePageIncludesProductOverviewSections(t *testing.T) {
	s := New(nil, nil, nil, nil, nil)
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/", nil))
	body := w.Body.String()
	for _, want := range []string{
		"class=\"hero\"",
		"class=\"feature-grid\"",
		"class=\"feature-card\"",
		"Manage your Discord community",
		"Server-isolated controls",
		"Sign in with Discord",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("home page missing %q", want)
		}
	}
}

func TestDashboardStylesSupportResponsiveLayout(t *testing.T) {
	s := New(nil, nil, nil, nil, nil)
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/static/style.css", nil))
	body := w.Body.String()
	for _, want := range []string{
		":root",
		".hero",
		".feature-grid",
		".feature-card",
		".site-header",
		"@media",
		"prefers-reduced-motion",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("dashboard stylesheet missing %q", want)
		}
	}
}
