package automod

import (
	"testing"
	"time"
)

func TestWindowTrackerCountsMessagesAndRepeatedContent(t *testing.T) {
	tracker := NewWindowTracker(100, 10*time.Second, 20)
	now := time.Date(2026, 12, 2, 10, 0, 0, 0, time.UTC)

	first := tracker.Observe("guild-a", "user-a", "same", now)
	second := tracker.Observe("guild-a", "user-a", "same", now.Add(time.Second))
	third := tracker.Observe("guild-a", "user-a", "different", now.Add(2*time.Second))

	if first.MessageCount != 1 || first.RepeatedCount != 1 {
		t.Fatalf("first event: %+v", first)
	}
	if second.MessageCount != 2 || second.RepeatedCount != 2 {
		t.Fatalf("second event: %+v", second)
	}
	if third.MessageCount != 3 || third.RepeatedCount != 1 {
		t.Fatalf("third event: %+v", third)
	}
}

func TestWindowTrackerExpiresOldEvents(t *testing.T) {
	tracker := NewWindowTracker(100, 5*time.Second, 20)
	now := time.Now()
	tracker.Observe("guild-a", "user-a", "repeat", now)
	got := tracker.Observe("guild-a", "user-a", "repeat", now.Add(6*time.Second))
	if got.MessageCount != 1 || got.RepeatedCount != 1 {
		t.Fatalf("expired events should not count: %+v", got)
	}
}

func TestWindowTrackerSeparatesGuildsAndUsers(t *testing.T) {
	tracker := NewWindowTracker(100, 10*time.Second, 20)
	now := time.Now()
	tracker.Observe("guild-a", "user-a", "same", now)
	for _, pair := range [][2]string{{"guild-b", "user-a"}, {"guild-a", "user-b"}} {
		got := tracker.Observe(pair[0], pair[1], "same", now.Add(time.Second))
		if got.MessageCount != 1 || got.RepeatedCount != 1 {
			t.Fatalf("cross-tenant event leaked into counters for %v: %+v", pair, got)
		}
	}
}

func TestWindowTrackerBoundsEntriesAndEvents(t *testing.T) {
	tracker := NewWindowTracker(2, time.Minute, 2)
	now := time.Now()
	tracker.Observe("guild-a", "user-a", "one", now)
	tracker.Observe("guild-a", "user-b", "two", now.Add(time.Second))
	tracker.Observe("guild-a", "user-c", "three", now.Add(2*time.Second))

	if tracker.EntryCount() > 2 {
		t.Fatalf("entry cap exceeded: %d", tracker.EntryCount())
	}
	got := tracker.Observe("guild-a", "user-c", "three", now.Add(3*time.Second))
	if got.MessageCount > 2 || got.RepeatedCount > 2 {
		t.Fatalf("event cap exceeded: %+v", got)
	}
}

func TestWindowTrackerRejectsMissingTenantIdentity(t *testing.T) {
	tracker := NewWindowTracker(10, time.Second, 2)
	got := tracker.Observe("", "user-a", "message", time.Now())
	if got.MessageCount != 0 || got.RepeatedCount != 0 || tracker.EntryCount() != 0 {
		t.Fatalf("invalid identity must not be tracked: %+v", got)
	}
}

func TestWindowTrackerEvictsLeastRecentlyUsedEntryAtCapacity(t *testing.T) {
	tracker := NewWindowTracker(2, time.Minute, 10)
	now := time.Now().UTC()
	tracker.Observe("guild-a", "user-a", "a", now)
	tracker.Observe("guild-a", "user-b", "b", now.Add(time.Second))
	tracker.Observe("guild-a", "user-a", "a", now.Add(2*time.Second))
	tracker.Observe("guild-a", "user-c", "c", now.Add(3*time.Second))

	// user-a should remain tracked, while user-b should have been evicted.
	got := tracker.Observe("guild-a", "user-a", "a", now.Add(4*time.Second))
	if got.MessageCount != 3 {
		t.Fatalf("recently used entry should remain tracked, got %+v", got)
	}
	got = tracker.Observe("guild-a", "user-b", "b", now.Add(5*time.Second))
	if got.MessageCount != 1 {
		t.Fatalf("least-recently-used entry should reset after eviction, got %+v", got)
	}
}
