package automod

import (
	"container/list"
	"crypto/sha256"
	"sync"
	"time"
)

type MessageSignals struct {
	MessageCount  int
	RepeatedCount int
}

type messageSample struct {
	at   time.Time
	hash [32]byte
}

type messageBucket struct {
	lastSeen time.Time
	events   []messageSample
}

type trackedEntry struct {
	key    string
	bucket *messageBucket
}

// WindowTracker keeps bounded, content-hash-only message history per guild
// and user. It never stores message bodies and is safe for concurrent gateway
// handlers. Entry and event caps prevent unbounded memory growth.
type WindowTracker struct {
	mu         sync.Mutex
	entries    map[string]*list.Element
	lru        *list.List
	maxEntries int
	maxEvents  int
	window     time.Duration
}

func NewWindowTracker(maxEntries int, window time.Duration, maxEvents int) *WindowTracker {
	if maxEntries < 1 {
		maxEntries = 8192
	}
	if window <= 0 {
		window = 10 * time.Second
	}
	if maxEvents < 1 {
		maxEvents = 20
	}
	return &WindowTracker{
		entries:    make(map[string]*list.Element),
		lru:        list.New(),
		maxEntries: maxEntries,
		maxEvents:  maxEvents,
		window:     window,
	}
}

func (t *WindowTracker) Observe(guildID, userID, content string, now time.Time) MessageSignals {
	if t == nil || guildID == "" || userID == "" || now.IsZero() {
		return MessageSignals{}
	}
	key := guildID + "\x00" + userID
	hash := sha256.Sum256([]byte(content))

	t.mu.Lock()
	defer t.mu.Unlock()

	element, ok := t.entries[key]
	var bucket *messageBucket
	if ok {
		bucket = element.Value.(trackedEntry).bucket
		t.lru.MoveToBack(element)
	} else {
		if len(t.entries) >= t.maxEntries {
			t.evictOldestLocked()
		}
		bucket = &messageBucket{}
		element = t.lru.PushBack(trackedEntry{key: key, bucket: bucket})
		t.entries[key] = element
	}

	if now.Before(bucket.lastSeen) {
		now = bucket.lastSeen
	}
	cutoff := now.Add(-t.window)
	kept := bucket.events[:0]
	for _, event := range bucket.events {
		if !event.at.Before(cutoff) {
			kept = append(kept, event)
		}
	}
	bucket.events = kept
	if now.After(bucket.lastSeen) {
		bucket.lastSeen = now
	}

	bucket.events = append(bucket.events, messageSample{at: now, hash: hash})
	if len(bucket.events) > t.maxEvents {
		bucket.events = append([]messageSample(nil), bucket.events[len(bucket.events)-t.maxEvents:]...)
	}

	repeated := 0
	for _, event := range bucket.events {
		if event.hash == hash {
			repeated++
		}
	}
	return MessageSignals{MessageCount: len(bucket.events), RepeatedCount: repeated}
}

func (t *WindowTracker) EntryCount() int {
	if t == nil {
		return 0
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	return len(t.entries)
}

func (t *WindowTracker) evictOldestLocked() {
	oldest := t.lru.Front()
	if oldest == nil {
		return
	}
	entry := oldest.Value.(trackedEntry)
	delete(t.entries, entry.key)
	t.lru.Remove(oldest)
}
