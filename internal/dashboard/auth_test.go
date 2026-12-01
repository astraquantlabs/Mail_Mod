package dashboard

import "testing"

func TestSessionCookieEncryptionRoundTrip(t *testing.T){
	auth:=NewSupabaseAuth(AuthConfig{SessionSecret:"0123456789abcdef0123456789abcdef"})
	want:=tokenSet{AccessToken:"access",RefreshToken:"refresh",ProviderToken:"discord-provider",ExpiresAt:123456}
	sealed,err:=auth.seal(want);if err!=nil{t.Fatal(err)}
	got,err:=auth.open(sealed);if err!=nil{t.Fatal(err)}
	if got!=want{t.Fatalf("round trip mismatch: got %#v want %#v",got,want)}
}
func TestSessionCookieRejectsTampering(t *testing.T){
	auth:=NewSupabaseAuth(AuthConfig{SessionSecret:"0123456789abcdef0123456789abcdef"})
	sealed,err:=auth.seal(tokenSet{AccessToken:"access",RefreshToken:"refresh",ExpiresAt:123456});if err!=nil{t.Fatal(err)}
	last:=sealed[len(sealed)-1];replacement:=byte('A');if last=='A'{replacement='B'}
	tampered:=sealed[:len(sealed)-1]+string(replacement)
	if _,err:=auth.open(tampered);err==nil{t.Fatal("tampered cookie must not decrypt")}
}
