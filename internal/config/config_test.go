package config

import "testing"

func validEnvironment() map[string]string {
	return map[string]string{
		"APP_ENV":"development","DISCORD_TOKEN":"test-bot-token",
		"DISCORD_APPLICATION_ID":"345678901234567890","OWNER_DISCORD_ID":"123456789012345678",
		"OWNER_GUILD_ID":"234567890123456789","SESSION_SECRET":"0123456789abcdef0123456789abcdef",
		"CSRF_SECRET":"abcdef0123456789abcdef0123456789","SUPABASE_URL":"https://project.example.supabase.co",
		"SUPABASE_PUBLISHABLE_KEY":"sb_publishable_test","SUPABASE_SECRET_KEY":"sb_secret_test",
		"SUPABASE_JWKS_URL":"https://project.example.supabase.co/auth/v1/.well-known/jwks.json",
		"SUPABASE_JWT_ISSUER":"https://project.example.supabase.co/auth/v1",
		"SUPABASE_DB_URL":"postgresql://postgres:password@db.project.example.supabase.co:5432/postgres?sslmode=require",
		"PUBLIC_BASE_URL":"http://localhost:8080",
	}
}
func TestLoadFromRequiresSupabaseAndBotConfiguration(t *testing.T) {
	if _,err:=LoadFrom(func(string)string{return ""});err==nil { t.Fatal("expected missing configuration rejection") }
}
func TestLoadFromAcceptsValidConfigurationAndDefaults(t *testing.T) {
	values:=validEnvironment(); cfg,err:=LoadFrom(func(k string)string{return values[k]})
	if err!=nil { t.Fatal(err) }
	if cfg.CommandPrefix!="!" || cfg.ApplicationChannelID!=ApplicationChannelID || cfg.DashboardAddr!="127.0.0.1:8080" { t.Fatalf("unexpected defaults: %+v",cfg) }
}
func TestLoadFromRejectsMalformedDiscordIDs(t *testing.T) {
	values:=validEnvironment(); values["OWNER_DISCORD_ID"]="owner"
	if _,err:=LoadFrom(func(k string)string{return values[k]});err==nil { t.Fatal("expected malformed ID rejection") }
}
func TestLoadFromRejectsSharedSessionAndCSRFSecrets(t *testing.T) {
	values:=validEnvironment(); values["CSRF_SECRET"]=values["SESSION_SECRET"]
	if _,err:=LoadFrom(func(k string)string{return values[k]});err==nil { t.Fatal("expected distinct secrets") }
}
func TestLoadFromRequiresSecureCookieInProduction(t *testing.T) {
	values:=validEnvironment(); values["APP_ENV"]="production"; values["PUBLIC_BASE_URL"]="https://dashboard.example.test"
	if _,err:=LoadFrom(func(k string)string{return values[k]});err==nil { t.Fatal("expected secure production cookie requirement") }
}
