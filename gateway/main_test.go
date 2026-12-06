package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"sync"
	"testing"
	"time"
)

func baseURL() string {
	if v := os.Getenv("GATEWAY_URL"); v != "" {
		return v
	}
	return "http://localhost:8080"
}

func httpClient() *http.Client {
	return &http.Client{
		Timeout: 5 * time.Second,
	}
}

var (
	tokenOnce sync.Once
	testToken string
	tokenErr  error
)

func getTestToken(t *testing.T) string {
	t.Helper()

	tokenOnce.Do(func() {
		body, err := json.Marshal(LoginRequest{
			Username: "admin",
			Password: "admin",
		})
		if err != nil {
			tokenErr = err
			return
		}

		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()

		req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL()+"/login", bytes.NewReader(body))
		if err != nil {
			tokenErr = err
			return
		}
		req.Header.Set("Content-Type", "application/json")

		resp, err := httpClient().Do(req)
		if err != nil {
			tokenErr = err
			return
		}
		defer resp.Body.Close()

		raw, err := io.ReadAll(resp.Body)
		if err != nil {
			tokenErr = err
			return
		}
		if resp.StatusCode != http.StatusOK {
			tokenErr = fmt.Errorf("login status %d: %s", resp.StatusCode, string(raw))
			return
		}

		var res LoginResponse
		if err := json.Unmarshal(raw, &res); err != nil {
			tokenErr = err
			return
		}
		if res.Token == "" {
			tokenErr = fmt.Errorf("порожній token у відповіді: %s", string(raw))
			return
		}
		testToken = res.Token
	})

	if tokenErr != nil {
		t.Fatalf("не вдалося отримати JWT: %v", tokenErr)
	}
	return testToken
}

func doJSONRequest(t *testing.T, method, path string, payload any, authToken string) (int, []byte) {
	t.Helper()

	var bodyReader io.Reader
	if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			t.Fatalf("маршалінг запиту: %v", err)
		}
		bodyReader = bytes.NewReader(raw)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, method, baseURL()+path, bodyReader)
	if err != nil {
		t.Fatalf("створення запиту %s %s: %v", method, path, err)
	}
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if authToken != "" {
		req.Header.Set("Authorization", "Bearer "+authToken)
	}

	resp, err := httpClient().Do(req)
	if err != nil {
		t.Fatalf("виконання запиту %s %s: %v", method, path, err)
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("читання відповіді %s %s: %v", method, path, err)
	}
	return resp.StatusCode, respBytes
}

func TestLogin(t *testing.T) {
	token := getTestToken(t)
	//t.Logf("JWT отримано (довжина: %d)", len(token))
	t.Errorf("JWT отримано (довжина: %d)", len(token))
}

func TestUnauthorizedWithoutToken(t *testing.T) {
	status, body := doJSONRequest(t, http.MethodGet, "/auth_test", nil, "")
	if status != http.StatusUnauthorized {
		t.Fatalf("очікували 401, отримали %d: %s", status, string(body))
	}
}

func TestAuthTest(t *testing.T) {
	token := getTestToken(t)
	status, body := doJSONRequest(t, http.MethodGet, "/auth_test", nil, token)
	if status != http.StatusOK {
		t.Fatalf("очікували 200, отримали %d: %s", status, string(body))
	}
	//t.Logf("AuthTest відповідь: %s", string(body))
	t.Errorf("AuthTest відповідь: %s", string(body))
}

func TestClientNikoAPI(t *testing.T) {
	token := getTestToken(t)
	reqPayload := ServiceEnvelope{
		Command:       "ping",
		TerminalID:    "TERM-NIKO-01",
		TransactionID: "tx-niko-100",
		Service:       "base",
		Body:          json.RawMessage(`{"action":"status"}`),
	}

	status, body := doJSONRequest(t, http.MethodPost, "/api", reqPayload, token)
	if status != http.StatusOK {
		t.Fatalf("очікували 200, отримали %d: %s", status, string(body))
	}
	//t.Logf("/api (niko) відповідь: %s", string(body))
	t.Errorf("/api (niko) відповідь: %s", string(body))
}

func TestClientKoval(t *testing.T) {
	token := getTestToken(t)
	reqPayload := ServiceEnvelope{
		Command:       "ping",
		TerminalID:    "TERM-KOVAL-01",
		TransactionID: "tx-koval-100",
		Service:       "base",
		Body:          json.RawMessage(`{"action":"status"}`),
	}

	status, body := doJSONRequest(t, http.MethodPost, "/koval", reqPayload, token)
	if status != http.StatusOK {
		t.Fatalf("очікували 200, отримали %d: %s", status, string(body))
	}
	//t.Logf("/koval відповідь: %s", string(body))
	t.Errorf("/koval відповідь: %s", string(body))
}

func TestSpecialFam(t *testing.T) {
	token := getTestToken(t)
	reqPayload := ServiceEnvelope{
		Command:       "check",
		TerminalID:    "TERM-01",
		TransactionID: "tx-fam-1",
		Service:       "fam",
		Body:          json.RawMessage(`{}`),
	}

	status, body := doJSONRequest(t, http.MethodPost, "/fam", reqPayload, token)
	if status != http.StatusOK {
		t.Fatalf("очікували 200, отримали %d: %s", status, string(body))
	}
	//t.Logf("/fam відповідь: %s", string(body))
	t.Errorf("/fam відповідь: %s", string(body))
}

func TestSpecialOverpay(t *testing.T) {
	token := getTestToken(t)
	reqPayload := ServiceEnvelope{
		Command:       "check",
		TerminalID:    "TERM-01",
		TransactionID: "tx-overpay-1",
		Service:       "overpay",
		Body:          json.RawMessage(`{}`),
	}

	status, body := doJSONRequest(t, http.MethodPost, "/overpay", reqPayload, token)
	if status != http.StatusOK {
		t.Fatalf("очікували 200, отримали %d: %s", status, string(body))
	}
	//t.Logf("/overpay відповідь: %s", string(body))
	t.Errorf("/overpay відповідь: %s", string(body))
}
