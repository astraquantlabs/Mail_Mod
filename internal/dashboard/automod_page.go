// Package dashboard renders server-scoped administration views.
package dashboard

import (
	"html/template"
	"io"

	"github.com/astraquantlabs/Program_bot-/internal/automod"
)

var automodTemplate = template.Must(template.New("automod").Parse(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AutoMod · {{.GuildName}}</title>
<style>
:root{color-scheme:dark;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}
body{margin:0;padding:32px;max-width:980px;margin-inline:auto}header,.panel{background:#151d32;border:1px solid #2a3654;border-radius:16px;padding:22px;margin-bottom:18px}
h1{margin:0 0 8px}p,.muted{color:#aebbd4}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}
label{display:block;margin:12px 0;color:#dce5f8}select,input{accent-color:#8b9cff}select{background:#0d1528;color:#fff;border:1px solid #3b4a70;border-radius:8px;padding:10px;min-width:220px}
button{background:#7588ff;color:#080d1b;border:0;border-radius:9px;padding:11px 16px;font-weight:700}
.warning{border-left:4px solid #e5b75d;padding-left:12px}
</style></head><body>
<header><p class="muted">PROGRAMMING BOT / SERVER SETTINGS</p><h1>AutoMod</h1><p>Guild: <strong>{{.GuildName}}</strong></p><p class="muted">These settings belong only to this server. Changes require server administrator authorization and are audit logged.</p></header>
<section class="panel"><h2>Enforcement policy</h2><label for="policy">Policy selected by this server's administrators</label>
<select id="policy" name="policy">
<option value="conservative" {{if eq .Policy "conservative"}}selected{{end}}>Conservative</option>
<option value="balanced" {{if eq .Policy "balanced"}}selected{{end}}>Balanced</option>
<option value="strict" {{if eq .Policy "strict"}}selected{{end}}>Strict</option>
</select><p class="warning">Conservative is the default. Uncertain detections go to staff review rather than automatic punishment.</p></section>
<section class="panel"><h2>Detection categories</h2><div class="grid">
<div><label><input type="checkbox" name="spam" {{if .SpamEnabled}}checked{{end}}> Spam detection</label><label>Repeated message threshold <input type="number" min="2" max="50" value="{{.SpamThreshold}}"></label></div>
<div><label><input type="checkbox" name="mentions" {{if .MentionsEnabled}}checked{{end}}> Mention abuse</label><label>Mention threshold <input type="number" min="2" max="100" value="{{.MentionThreshold}}"></label></div>
<div><label><input type="checkbox" name="links" {{if .LinksEnabled}}checked{{end}}> Link detection</label><label>Link threshold <input type="number" min="1" max="50" value="{{.LinkThreshold}}"></label></div>
</div></section>
<section class="panel"><h2>Emergency disable</h2><label><input type="checkbox" name="automod_enabled" {{if .Enabled}}checked{{end}}> AutoMod enabled</label><p class="muted">Disabling pauses automated detections and enforcement for this server only.</p></section>
<section class="panel"><h2>Additional controls</h2><p>Exempt roles and channels, confidence thresholds, escalation, staff approval, and appeal/review controls will be configured here as their policy services are implemented.</p><button type="button" disabled>Save settings — API integration pending</button><p class="muted">This page is a rendering foundation, not yet connected to a live save endpoint.</p></section>
</body></html>`))

type automodView struct {
	GuildName        string
	Policy           string
	Enabled          bool
	SpamEnabled      bool
	SpamThreshold    int
	MentionsEnabled  bool
	MentionThreshold int
	LinksEnabled     bool
	LinkThreshold    int
}

// RenderAutoModPage writes an escaped, server-specific AutoMod settings view.
// Authentication, guild authorization and persistence are enforced by the
// HTTP handler/service layer; this renderer intentionally performs no I/O.
func RenderAutoModPage(w io.Writer, guildName string, cfg automod.Config) error {
	if cfg.Policy == "" {
		cfg.Policy = automod.PolicyConservative
	}
	data := automodView{
		GuildName: guildName, Policy: string(cfg.Policy), Enabled: cfg.Enabled,
		SpamEnabled: cfg.Spam.Enabled, SpamThreshold: cfg.Spam.Threshold,
		MentionsEnabled: cfg.Mentions.Enabled, MentionThreshold: cfg.Mentions.Threshold,
		LinksEnabled: cfg.Links.Enabled, LinkThreshold: cfg.Links.Threshold,
	}
	if data.SpamThreshold == 0 {
		data.SpamThreshold = 4
	}
	if data.MentionThreshold == 0 {
		data.MentionThreshold = 8
	}
	if data.LinkThreshold == 0 {
		data.LinkThreshold = 1
	}
	return automodTemplate.Execute(w, data)
}
