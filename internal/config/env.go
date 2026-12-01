package config

import (
	"os"

	"github.com/joho/godotenv"
)

func init() {
	// A missing .env is expected in production; the hosting platform injects
	// environment variables directly. Existing process variables take priority.
	_ = godotenv.Load()
}

func lookupEnv(key string) string { return os.Getenv(key) }
