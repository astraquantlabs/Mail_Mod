package applications

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type HTTPInviteVerifier struct {
	BotToken string
	Client   *http.Client
}

func NewHTTPInviteVerifier(botToken string) *HTTPInviteVerifier {
	return &HTTPInviteVerifier{BotToken: botToken, Client: &http.Client{Timeout: 8 * time.Second}}
}
func (v *HTTPInviteVerifier) Resolve(ctx context.Context, raw string) (InviteDetails, error) {
	if err := validateInviteURL(raw); err != nil {
		return InviteDetails{}, err
	}
	u, _ := url.Parse(raw)
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	code := parts[len(parts)-1]
	endpoint := "https://discord.com/api/v10/invites/" + url.PathEscape(code) + "?with_counts=true"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return InviteDetails{}, err
	}
	if v.BotToken != "" {
		req.Header.Set("Authorization", "Bot "+v.BotToken)
	}
	client := v.Client
	if client == nil {
		client = http.DefaultClient
	}
	resp, err := client.Do(req)
	if err != nil {
		return InviteDetails{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return InviteDetails{}, fmt.Errorf("Discord returned HTTP %d for invite metadata", resp.StatusCode)
	}
	var payload struct {
		Code  string `json:"code"`
		Guild struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		} `json:"guild"`
		ApproximateMemberCount int `json:"approximate_member_count"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return InviteDetails{}, err
	}
	if payload.Guild.ID == "" {
		return InviteDetails{}, fmt.Errorf("invite does not identify a server")
	}
	return InviteDetails{Code: payload.Code, GuildID: payload.Guild.ID, GuildName: payload.Guild.Name, ApproximateMembers: payload.ApproximateMemberCount}, nil
}
