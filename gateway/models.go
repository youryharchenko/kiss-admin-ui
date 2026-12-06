package main

import "encoding/json"

type ErrorResponse struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
}

type AuthTestResponse struct {
	Username string `json:"username"`
}

// Універсальний конверт для клієнтських (/api, /koval) та спецсервісів (/fam, /overpay)
type ServiceEnvelope struct {
	Command       string          `json:"command"`
	TerminalID    string          `json:"terminalId"`
	TransactionID string          `json:"transactionId,omitempty"`
	Service       string          `json:"service,omitempty"`
	Body          json.RawMessage `json:"body"`
	Model         json.RawMessage `json:"model,omitempty"`
}

type ServiceResponse struct {
	Command       string          `json:"command"`
	TerminalID    string          `json:"terminalId"`
	TransactionID string          `json:"transactionId,omitempty"`
	Service       string          `json:"service,omitempty"`
	Status        int             `json:"status"`
	Body          json.RawMessage `json:"body"`
}

type HeartBeatRequest struct {
	Command      string          `json:"command"`
	TerminalID   string          `json:"terminalId"`
	OrgID        string          `json:"orgId,omitempty"`
	State        string          `json:"state"`
	Pins         json.RawMessage `json:"pins"`
	BillAcceptor json.RawMessage `json:"billAcceptor"`
}

type HeartBeatResponse struct {
	Command string          `json:"command"`
	Error   string          `json:"error"`
	Params  json.RawMessage `json:"params"`
}
