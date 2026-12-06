package main

import (
	"context"
	"embed"
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"
)

//go:embed dist
var embeddedDist embed.FS

type Server struct {
	jwtSecret []byte
	jwtTTL    time.Duration
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, ErrorResponse{
		Code:    status,
		Message: message,
	})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20) // ліміт 2 МБ
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(dst); err != nil {
		writeError(w, http.StatusBadRequest, "невалідний JSON: "+err.Error())
		return false
	}
	return true
}

// --- Публічні хендлери ---

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Username == "" || req.Password == "" {
		writeError(w, http.StatusBadRequest, "username та password обов'язкові")
		return
	}

	// TODO: замінити на реальну перевірку користувача / NATS auth
	if req.Username != "admin" || req.Password != "admin" {
		writeError(w, http.StatusUnauthorized, "невірний логін або пароль")
		return
	}

	token, err := signJWT(req.Username, s.jwtSecret, s.jwtTTL)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "не вдалося згенерувати токен")
		return
	}

	writeJSON(w, http.StatusOK, LoginResponse{Token: token})
}

func (s *Server) handleHeartBeat(w http.ResponseWriter, r *http.Request) {
	var req HeartBeatRequest
	if !decodeJSON(w, r, &req) {
		return
	}

	// TODO: переслати heartbeat у NATS із r.Context()
	writeJSON(w, http.StatusOK, HeartBeatResponse{
		Command: req.Command,
		Error:   "",
		Params:  json.RawMessage(`{"ok":true}`),
	})
}

// --- Захищені клієнтські та спеціальні сервіси ---

func (s *Server) handleAuthTest(w http.ResponseWriter, r *http.Request) {
	claims, _ := claimsFromContext(r.Context())
	writeJSON(w, http.StatusOK, AuthTestResponse{
		Username: claims.Sub,
	})
}

// handleClientService обробляє базові сервіси конкретного клієнта ("niko" -> /api, "koval" -> /koval)
func (s *Server) handleClientService(clientID string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req ServiceEnvelope
		if !decodeJSON(w, r, &req) {
			return
		}
		if req.Command == "" || req.TerminalID == "" {
			writeError(w, http.StatusBadRequest, "command та terminalId обов'язкові")
			return
		}

		// TODO: виклик NATS subject для базового сервісу клієнта (напр. "client."+clientID+"."+req.Service)
		_ = r.Context()

		writeJSON(w, http.StatusOK, ServiceResponse{
			Command:       req.Command,
			TerminalID:    req.TerminalID,
			TransactionID: req.TransactionID,
			Service:       req.Service,
			Status:        0,
			Body:          json.RawMessage(`{"client":"` + clientID + `","handled":true}`),
		})
	}
}

// handleSpecialService обробляє спеціальні сервіси (/fam, /overpay)
func (s *Server) handleSpecialService(serviceName string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req ServiceEnvelope
		if !decodeJSON(w, r, &req) {
			return
		}
		if req.Command == "" || req.TerminalID == "" {
			writeError(w, http.StatusBadRequest, "command та terminalId обов'язкові")
			return
		}

		// TODO: виклик NATS subject спеціального сервісу ("special."+serviceName)
		_ = r.Context()

		writeJSON(w, http.StatusOK, ServiceResponse{
			Command:       req.Command,
			TerminalID:    req.TerminalID,
			TransactionID: req.TransactionID,
			Service:       serviceName,
			Status:        0,
			Body:          json.RawMessage(`{"specialService":"` + serviceName + `","handled":true}`),
		})
	}
}

// --- Адмін-ендпоінти для Lit UI ---

func (s *Server) handleAdminHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":    "ok",
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}

func (s *Server) handleAdminOperationRun(w http.ResponseWriter, r *http.Request) {
	var payload map[string]any
	if !decodeJSON(w, r, &payload) {
		return
	}
	// TODO: запуск BASH/NATS-операції з прив'язкою до r.Context() і записом логу в директорію run_id
	writeJSON(w, http.StatusAccepted, map[string]any{
		"run_id": "run-" + strconv.FormatInt(time.Now().UnixMilli(), 10),
		"status": "running",
	})
}

func (s *Server) handleAdminReadLog(w http.ResponseWriter, r *http.Request) {
	runID := r.PathValue("run_id")
	fromLine, _ := strconv.Atoi(r.URL.Query().Get("from_line"))
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 2000 {
		limit = 200
	}

	// TODO: читання рядків [fromLine : fromLine+limit] із файлу логу для runID
	writeJSON(w, http.StatusOK, map[string]any{
		"run_id":      runID,
		"content":     "[mock] лог для " + runID + " з рядка " + strconv.Itoa(fromLine),
		"next_line":   fromLine + 1,
		"total_lines": fromLine + 1,
		"eof":         true,
	})
}

func (s *Server) handleAdminAudit(w http.ResponseWriter, r *http.Request) {
	// TODO: читання останніх записів аудиту з BuntDB / файлового журналу
	writeJSON(w, http.StatusOK, []any{})
}

// --- SPA-обробник для //go:embed dist ---

func newSPAHandler(distFS embed.FS) (http.Handler, error) {
	sub, err := fs.Sub(distFS, "dist")
	if err != nil {
		return nil, err
	}
	fileServer := http.FileServerFS(sub)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			writeError(w, http.StatusMethodNotAllowed, "метод не підтримується")
			return
		}

		cleanPath := strings.TrimPrefix(r.URL.Path, "/")
		if cleanPath == "" {
			cleanPath = "index.html"
		}

		if info, err := fs.Stat(sub, cleanPath); err == nil && !info.IsDir() {
			fileServer.ServeHTTP(w, r)
			return
		}

		// Фолбек на index.html для клієнтської навігації SPA
		r2 := r.Clone(r.Context())
		r2.URL.Path = "/"
		fileServer.ServeHTTP(w, r2)
	}), nil
}

func loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("%s %s (%s)", r.Method, r.URL.Path, time.Since(start).Round(time.Millisecond))
	})
}

func main() {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = "dev-secret-change-me"
	}

	srv := &Server{
		jwtSecret: []byte(secret),
		jwtTTL:    12 * time.Hour,
	}

	auth := jwtMiddleware(srv.jwtSecret)
	mux := http.NewServeMux()

	// 1. Публічні маршрути автентифікації та heartbeat
	mux.HandleFunc("POST /login", srv.handleLogin)
	mux.HandleFunc("POST /api/auth", srv.handleLogin)
	mux.HandleFunc("POST /heart-beat", srv.handleHeartBeat)
	mux.HandleFunc("POST /api/heart-beat", srv.handleHeartBeat)

	// 2. Захищена перевірка токена
	mux.Handle("GET /auth_test", auth(http.HandlerFunc(srv.handleAuthTest)))

	// 3. Базові сервіси під конкретних клієнтів
	mux.Handle("POST /api", auth(srv.handleClientService("niko")))
	mux.Handle("POST /koval", auth(srv.handleClientService("koval")))

	// 4. Спеціальні сервіси
	mux.Handle("POST /fam", auth(srv.handleSpecialService("fam")))
	mux.Handle("POST /overpay", auth(srv.handleSpecialService("overpay")))

	// 5. Захищена група адмін-ендпоінтів для Lit UI
	adminMux := http.NewServeMux()
	adminMux.HandleFunc("GET /admin/health", srv.handleAdminHealth)
	adminMux.HandleFunc("POST /admin/operations/run", srv.handleAdminOperationRun)
	adminMux.HandleFunc("GET /admin/logs/{run_id}", srv.handleAdminReadLog)
	adminMux.HandleFunc("GET /admin/audit", srv.handleAdminAudit)
	mux.Handle("/admin/", auth(adminMux))

	// 6. Статика фронтенду (dist/) з SPA-фолбеком на корені
	spaHandler, err := newSPAHandler(embeddedDist)
	if err != nil {
		log.Fatal(err)
	}
	mux.Handle("/", spaHandler)

	httpServer := &http.Server{
		Addr:              ":8080",
		Handler:           loggingMiddleware(mux),
		ReadHeaderTimeout: 10 * time.Second,
	}

	// Graceful shutdown
	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh

		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = httpServer.Shutdown(ctx)
	}()

	log.Println("Сервер запущено на :8080")
	if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
