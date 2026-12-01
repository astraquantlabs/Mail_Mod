package dashboard

import("net/http/httptest";"strings";"testing")
func TestEmbeddedDashboardAssetsAreServed(t *testing.T){
	s:=New(nil,nil,nil,nil,nil)
	w:=httptest.NewRecorder();s.Handler().ServeHTTP(w,httptest.NewRequest("GET","/static/style.css",nil))
	if w.Code!=200||!strings.Contains(w.Body.String(),"color-scheme:dark"){t.Fatalf("static CSS response status=%d",w.Code)}
}
func TestHomePageRendersDiscordLoginLink(t *testing.T){
	s:=New(nil,nil,nil,nil,nil)
	w:=httptest.NewRecorder();s.Handler().ServeHTTP(w,httptest.NewRequest("GET","/",nil))
	if w.Code!=200||!strings.Contains(w.Body.String(),"/auth/login"){t.Fatalf("home response status=%d",w.Code)}
}
