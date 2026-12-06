// frontend/src/api-client.ts
import type {
  AuditRecord,
  AuthTestResponse,
  LogChunkResponse,
  LoginResponse,
  OperationRunResponse,
  ServiceEnvelope,
} from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export class ApiClient {
  private token: string | null = sessionStorage.getItem('gateway_jwt');

  getToken(): string | null {
    return this.token;
  }

  setToken(token: string | null): void {
    this.token = token;
    if (token) {
      sessionStorage.setItem('gateway_jwt', token);
    } else {
      sessionStorage.removeItem('gateway_jwt');
    }
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    signal?: AbortSignal,
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    const res = await fetch(path, { ...init, headers, signal });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok) {
      if (res.status === 401) {
        this.setToken(null);
      }
      const msg = data?.message || `HTTP ${res.status}`;
      throw new ApiError(res.status, msg);
    }

    return data as T;
  }

  async login(username: string, password: string): Promise<string> {
    const res = await this.request<LoginResponse>('/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    this.setToken(res.token);
    return res.token;
  }

  authTest(signal?: AbortSignal): Promise<AuthTestResponse> {
    return this.request<AuthTestResponse>('/auth_test', { method: 'GET' }, signal);
  }

  adminHealth(signal?: AbortSignal): Promise<{ status: string; timestamp: string }> {
    return this.request('/admin/health', { method: 'GET' }, signal);
  }

  runOperation(
    payload: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<OperationRunResponse> {
    return this.request<OperationRunResponse>(
      '/admin/operations/run',
      { method: 'POST', body: JSON.stringify(payload) },
      signal,
    );
  }

  readLog(
    runId: string,
    fromLine = 0,
    limit = 200,
    signal?: AbortSignal,
  ): Promise<LogChunkResponse> {
    const q = new URLSearchParams({
      from_line: String(fromLine),
      limit: String(limit),
    });
    return this.request<LogChunkResponse>(
      `/admin/logs/${encodeURIComponent(runId)}?${q.toString()}`,
      { method: 'GET' },
      signal,
    );
  }

  listAudit(signal?: AbortSignal): Promise<AuditRecord[]> {
    return this.request<AuditRecord[]>('/admin/audit', { method: 'GET' }, signal);
  }

  callService(
    endpoint: '/api' | '/koval' | '/fam' | '/overpay',
    envelope: ServiceEnvelope,
    signal?: AbortSignal,
  ): Promise<unknown> {
    return this.request(
      endpoint,
      { method: 'POST', body: JSON.stringify(envelope) },
      signal,
    );
  }
}

export const api = new ApiClient();