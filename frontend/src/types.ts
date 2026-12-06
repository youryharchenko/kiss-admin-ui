// frontend/src/types.ts
export interface LoginResponse {
  token: string;
}

export interface AuthTestResponse {
  username: string;
}

export interface OperationRunResponse {
  run_id: string;
  status: string;
}

export interface LogChunkResponse {
  run_id: string;
  content: string;
  next_line: number;
  total_lines: number;
  eof: boolean;
}

export interface AuditRecord {
  run_id: string;
  action: string;
  actor: string;
  status: string;
  started_at: string;
}

export interface ServiceEnvelope {
  command: string;
  terminalId: string;
  transactionId?: string;
  service?: string;
  body: Record<string, unknown>;
}