package main

import (
	"encoding/json"
	"log"
	"net/http"
	"time"
)

type testResponse struct {
	Status    string `json:"status"`
	Message   string `json:"message"`
	Timestamp string `json:"timestamp"`
}

func main() {
	mux := http.NewServeMux()

	mux.HandleFunc("/test", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// За потреби можна передати ?delay_ms=1500 для тестування очікування/таймаутів
		delayParam := r.URL.Query().Get("delay_ms")
		if delayParam != "" {
			if d, err := time.ParseDuration(delayParam + "ms"); err == nil && d > 0 && d <= 3*time.Minute {
				time.Sleep(d)
			}
		}

		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		resp := testResponse{
			Status:    "ok",
			Message:   "ок",
			Timestamp: time.Now().UTC().Format(time.RFC3339),
		}
		_ = json.NewEncoder(w).Encode(resp)
	})

	addr := ":8080"
	log.Printf("Mock API listening on http://localhost%s (/test)", addr)
	if err := http.ListenAndServe(addr, mux); err != nil {
		log.Fatal(err)
	}
}