package redisstore

import (
	"context"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
)

func TestNewConnectsAndPings(t *testing.T) {
	server := miniredis.RunT(t)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()

	client, err := New(ctx, "redis://" + server.Addr())
	if err != nil {
		t.Fatalf("New returned error: %v", err)
	}
	defer client.Close()

	if err := client.Ping(ctx); err != nil {
		t.Fatalf("Ping returned error: %v", err)
	}
}

func TestNewRejectsInvalidURL(t *testing.T) {
	if _, err := New(context.Background(), "https://redis.example.com"); err == nil {
		t.Fatal("expected invalid Redis URL to be rejected")
	}
}

func TestPingReportsUnavailableRedis(t *testing.T) {
	server := miniredis.RunT(t)
	client, err := New(context.Background(), "redis://"+server.Addr())
	if err != nil {
		t.Fatalf("New returned error: %v", err)
	}
	defer client.Close()
	server.Close()

	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := client.Ping(ctx); err == nil {
		t.Fatal("expected Ping to report unavailable Redis")
	}
}
