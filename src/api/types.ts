export type OperationCategory =
  | 'script'
  | 'deploy'
  | 'docker-build'
  | 'compose'
  | 'docker-ops';

export type OperationStatus =
  | 'queued'
  | 'running'
  | 'success'
  | 'failed'
  | 'timeout';

export interface OperationDescriptor {
  id: string;
  name: string;
  category: OperationCategory;
  description?: string;
  requiresConfirm?: boolean;
  defaultTimeoutSec?: number;
}

export interface RunOperationRequest {
  operation: string;
  params?: Record<string, string>;
}

export interface RunOperationResponse {
  run_id?: string;
  status: OperationStatus;
  exit_code: number;
  stdout: string;
  stderr: string;
  duration_ms?: number;
  log_path?: string;
}

export interface LogChunkResponse {
  run_id: string;
  from_line: number;
  next_line: number;
  total_lines?: number;
  eof: boolean;
  content: string;
}

export interface AuditRecord {
  run_id: string;
  operation: string;
  category: OperationCategory;
  actor: string;
  status: OperationStatus;
  exit_code: number;
  started_at: string;
  finished_at?: string;
  duration_ms?: number;
  log_path?: string;
}

export interface SessionInfo {
  authenticated: boolean;
  username?: string;
  role?: string;
}

export interface TestEndpointResponse {
  status: string;
  message: string;
  timestamp: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly isTimeout: boolean;

  constructor(
    message: string,
    options: { status?: number; code?: string; isTimeout?: boolean } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.code = options.code;
    this.isTimeout = options.isTimeout ?? false;
  }
}