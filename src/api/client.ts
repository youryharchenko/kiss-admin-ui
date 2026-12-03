import {
  ApiError,
  type AuditRecord,
  type LogChunkResponse,
  type OperationDescriptor,
  type RunOperationRequest,
  type RunOperationResponse,
  type SessionInfo
} from './types';

export const TIMEOUTS = {
  fastMs: 10_000,       // перевірки стану, списки, читання логів
  standardMs: 30_000,   // короткі docker/compose дії
  longOpMs: 180_000     // deploy 1-2 хв та збірка образів із запасом
} as const;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface TestEndpointResponse {
  status: string;
  message: string;
  timestamp: string;
}

export interface ApiClientConfig {
  baseUrl?: string;
  onUnauthorized?: () => void;
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly onUnauthorized?: () => void;

  constructor(config: ApiClientConfig = {}) {
    this.baseUrl = (config.baseUrl ?? '').replace(/\/+$/, '');
    this.onUnauthorized = config.onUnauthorized;
  }

  pingTest(options: { delayMs?: number; timeoutMs?: number } = {}): Promise<TestEndpointResponse> {
    const suffix =
      options.delayMs !== undefined
        ? `?delay_ms=${Math.max(0, Math.floor(options.delayMs))}`
        : '';
    return this.request<TestEndpointResponse>(`/test${suffix}`, {
      timeoutMs: options.timeoutMs ?? TIMEOUTS.fastMs
    });
  }

  private createTimeoutSignal(
    timeoutMs: number,
    externalSignal?: AbortSignal
  ): { signal: AbortSignal; cleanup: () => void } {
    const controller = new AbortController();
    let timedOut = false;

    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new DOMException('Request timeout', 'TimeoutError'));
    }, timeoutMs);

    const onExternalAbort = () => {
      controller.abort(
        externalSignal?.reason ?? new DOMException('Aborted', 'AbortError')
      );
    };

    if (externalSignal) {
      if (externalSignal.aborted) {
        onExternalAbort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const cleanup = () => {
      window.clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    };

    return {
      signal: controller.signal,
      cleanup: () => {
        if (!timedOut) {
          cleanup();
        } else {
          window.clearTimeout(timer);
        }
      }
    };
  }

  async request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${this.baseUrl}${normalizedPath}`;
    const timeoutMs = opts.timeoutMs ?? TIMEOUTS.standardMs;
    const { signal, cleanup } = this.createTimeoutSignal(timeoutMs, opts.signal);

    const headers: Record<string, string> = {
      Accept: 'application/json'
    };

    let payload: BodyInit | undefined;
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(opts.body);
    }

    try {
      const response = await fetch(url, {
        method: opts.method ?? 'GET',
        headers,
        body: payload,
        credentials: 'same-origin',
        signal
      });

      if (response.status === 401) {
        this.onUnauthorized?.();
      }

      const contentType = response.headers.get('content-type') ?? '';
      const isJson = contentType.includes('application/json');
      const data = isJson ? await response.json() : await response.text();

      if (!response.ok) {
        const message =
          typeof data === 'object' && data !== null && 'error' in data
            ? String((data as { error: unknown }).error)
            : `HTTP ${response.status}: ${response.statusText}`;

        throw new ApiError(message, { status: response.status });
      }

      return data as T;
    } catch (err) {
      if (err instanceof ApiError) {
        throw err;
      }

      if (err instanceof DOMException && err.name === 'TimeoutError') {
        throw new ApiError(
          `Перевищено час очікування (${Math.round(timeoutMs / 1000)} с)`,
          { isTimeout: true, code: 'TIMEOUT' }
        );
      }

      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Запит скасовано', { code: 'ABORTED' });
      }

      throw new ApiError(
        err instanceof Error ? err.message : 'Помилка мережі при зверненні до API',
        { code: 'NETWORK_ERROR' }
      );
    } finally {
      cleanup();
    }
  }

  getSession(): Promise<SessionInfo> {
    return this.request<SessionInfo>('/session', { timeoutMs: TIMEOUTS.fastMs });
  }

  login(username: string, password: string): Promise<SessionInfo> {
    return this.request<SessionInfo>('/auth/login', {
      method: 'POST',
      body: { username, password },
      timeoutMs: TIMEOUTS.fastMs
    });
  }

  logout(): Promise<void> {
    return this.request<void>('/auth/logout', {
      method: 'POST',
      timeoutMs: TIMEOUTS.fastMs
    });
  }

  listOperations(): Promise<OperationDescriptor[]> {
    return this.request<OperationDescriptor[]>('/operations', {
      timeoutMs: TIMEOUTS.fastMs
    });
  }

  runOperation(
    req: RunOperationRequest,
    options: { timeoutMs?: number; signal?: AbortSignal } = {}
  ): Promise<RunOperationResponse> {
    return this.request<RunOperationResponse>('/operations/run', {
      method: 'POST',
      body: req,
      timeoutMs: options.timeoutMs ?? TIMEOUTS.longOpMs,
      signal: options.signal
    });
  }

  getAudit(limit = 50): Promise<AuditRecord[]> {
    const safeLimit = Math.max(1, Math.min(200, limit));
    return this.request<AuditRecord[]>(`/audit?limit=${safeLimit}`, {
      timeoutMs: TIMEOUTS.fastMs
    });
  }

  readLogChunk(
    runId: string,
    fromLine = 0,
    limit = 200
  ): Promise<LogChunkResponse> {
    const query = new URLSearchParams({
      run_id: runId,
      from_line: String(Math.max(0, fromLine)),
      limit: String(Math.max(1, Math.min(2000, limit)))
    });
    return this.request<LogChunkResponse>(`/logs?${query.toString()}`, {
      timeoutMs: TIMEOUTS.fastMs
    });
  }
}

export const apiClient = new ApiClient();