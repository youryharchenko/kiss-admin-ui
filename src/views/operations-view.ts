import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { apiClient, TIMEOUTS } from '../api/client';
import {
  ApiError,
  type OperationDescriptor,
  type OperationStatus,
  type RunOperationResponse
} from '../api/types';
import '../components/status-badge';
import '../components/confirm-dialog';
import '../components/log-viewer';
import type { BadgeStatus } from '../components/status-badge';

const DEFAULT_OPERATIONS: OperationDescriptor[] = [
  {
    id: 'ping-test',
    name: 'Перевірка з’єднання (/test)',
    category: 'script',
    description: 'Швидка перевірка доступності REST API та мок-ендпоінту /test.',
    requiresConfirm: false,
    defaultTimeoutSec: 10
  },
  {
    id: 'docker-ps',
    name: 'Docker: список контейнерів',
    category: 'docker-ops',
    description: 'Перевірка стану запущених контейнерів на сервері клієнта.',
    requiresConfirm: false,
    defaultTimeoutSec: 30
  },
  {
    id: 'compose-up',
    name: 'Docker Compose: перезапуск сервісів',
    category: 'compose',
    description: 'Оновлення та перезапуск сервісів через docker compose.',
    requiresConfirm: true,
    defaultTimeoutSec: 180
  },
  {
    id: 'docker-build',
    name: 'Docker Build: збірка образу',
    category: 'docker-build',
    description: 'Збірка образу на сервері клієнта (може тривати до 1–2 хв).',
    requiresConfirm: true,
    defaultTimeoutSec: 180
  }
];

function mapOperationStatusToBadge(status: OperationStatus | 'idle'): BadgeStatus {
  switch (status) {
    case 'running':
    case 'queued':
      return 'running';
    case 'success':
      return 'ok';
    case 'failed':
      return 'error';
    case 'timeout':
      return 'timeout';
    default:
      return 'idle';
  }
}

@customElement('operations-view')
export class OperationsView extends LitElement {
  @state() private operations: OperationDescriptor[] = DEFAULT_OPERATIONS;
  @state() private selectedId = DEFAULT_OPERATIONS[0].id;
  @state() private paramsRaw = '';
  @state() private running = false;
  @state() private status: OperationStatus | 'idle' = 'idle';
  @state() private lastResult: RunOperationResponse | null = null;
  @state() private logOutput = '';
  @state() private confirmOpen = false;
  @state() private abortController: AbortController | null = null;

  static styles = css`
    :host {
      display: block;
    }

    .card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 18px 20px;
      margin-bottom: 18px;
    }

    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 8px;
    }

    h2 {
      margin: 0;
      font-size: 19px;
      color: #0f172a;
    }

    .desc {
      margin: 0 0 16px;
      color: #475569;
      font-size: 14px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 16px;
    }

    @media (max-width: 720px) {
      .form-grid {
        grid-template-columns: 1fr;
      }
    }

    label.field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
      font-weight: 600;
      color: #334155;
    }

    select,
    input[type='text'] {
      padding: 8px 10px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 14px;
      font-family: inherit;
      background: #ffffff;
      color: #0f172a;
    }

    .actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    button.primary {
      padding: 8px 16px;
      border-radius: 6px;
      border: 1px solid #1d4ed8;
      background: #1d4ed8;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    button.primary:hover:not(:disabled) {
      background: #1e40af;
    }

    button.secondary {
      padding: 8px 14px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    button.secondary:hover:not(:disabled) {
      background: #f8fafc;
    }

    button:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .meta {
      margin-top: 12px;
      font-size: 12.5px;
      color: #475569;
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
    }
  `;

  private get selectedOperation(): OperationDescriptor {
    return (
      this.operations.find((op) => op.id === this.selectedId) ??
      this.operations[0]
    );
  }

  private appendLog(text: string) {
    this.logOutput = this.logOutput ? `${this.logOutput}\n${text}` : text;
  }

  private parseParams(): Record<string, string> | undefined {
    const trimmed = this.paramsRaw.trim();
    if (!trimmed) return undefined;

    const result: Record<string, string> = {};
    for (const part of trimmed.split(',')) {
      const idx = part.indexOf('=');
      if (idx > 0) {
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) result[key] = val;
      }
    }
    return Object.keys(result).length > 0 ? result : undefined;
  }

  private onRunClick() {
    const op = this.selectedOperation;
    if (op.requiresConfirm) {
      this.confirmOpen = true;
      return;
    }
    void this.executeOperation(op);
  }

  private handleConfirmCancel() {
    this.confirmOpen = false;
    this.appendLog('[ui] Запуск операції скасовано користувачем.');
  }

  private handleConfirmAccept() {
    this.confirmOpen = false;
    void this.executeOperation(this.selectedOperation);
  }

  private cancelInFlight() {
    this.abortController?.abort();
  }

  private async executeOperation(op: OperationDescriptor) {
    this.running = true;
    this.status = 'running';
    this.lastResult = null;

    const controller = new AbortController();
    this.abortController = controller;

    const timeoutMs =
      op.defaultTimeoutSec && op.defaultTimeoutSec > 0
        ? op.defaultTimeoutSec * 1000
        : op.category === 'deploy' || op.category === 'docker-build' || op.category === 'compose'
          ? TIMEOUTS.longOpMs
          : TIMEOUTS.standardMs;

    this.appendLog(
      `[start] Операція "${op.name}" (${op.id}), таймаут ${Math.round(timeoutMs / 1000)} с...`
    );

    try {
      // Тимчасово для мок-ендпоінту /test використовуємо pingTest,
      // для інших операцій викликаємо runOperation на REST API.
      if (op.id === 'ping-test') {
        const pingRes = await apiClient.pingTest({ timeoutMs });
        this.status = 'success';
        this.appendLog(`[ok] ${JSON.stringify(pingRes)}`);
        return;
      }

      const res = await apiClient.runOperation(
        {
          operation: op.id,
          params: this.parseParams()
        },
        {
          timeoutMs,
          signal: controller.signal
        }
      );

      this.lastResult = res;
      this.status = res.status;

      if (res.stdout) this.appendLog(res.stdout.trimEnd());
      if (res.stderr) this.appendLog(`[stderr]\n${res.stderr.trimEnd()}`);
      this.appendLog(
        `[done] status=${res.status}, exit_code=${res.exit_code}${
          res.run_id ? `, run_id=${res.run_id}` : ''
        }`
      );
    } catch (err) {
      if (err instanceof ApiError && err.isTimeout) {
        this.status = 'timeout';
        this.appendLog(`[timeout] ${err.message}`);
      } else if (err instanceof ApiError && err.code === 'ABORTED') {
        this.status = 'failed';
        this.appendLog('[aborted] Запит перервано користувачем.');
      } else {
        this.status = 'failed';
        const msg = err instanceof Error ? err.message : 'Невідома помилка';
        this.appendLog(`[error] ${msg}`);
      }
    } finally {
      this.running = false;
      this.abortController = null;
    }
  }

  private async fetchMoreLogs() {
    const runId = this.lastResult?.run_id;
    if (!runId) return;

    const currentLines = this.logOutput ? this.logOutput.split('\n').length : 0;
    try {
      const chunk = await apiClient.readLogChunk(runId, currentLines, 200);
      if (chunk.content) {
        this.appendLog(chunk.content.trimEnd());
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Помилка читання логів';
      this.appendLog(`[log-error] ${msg}`);
    }
  }

  render() {
    const op = this.selectedOperation;
    const badgeStatus = mapOperationStatusToBadge(this.status);

    return html`
      <div class="card">
        <div class="card-header">
          <h2>Операції на сервері клієнта</h2>
          <status-badge
            status=${badgeStatus}
            label=${this.status === 'idle' ? 'Готово' : this.status}
          ></status-badge>
        </div>

        <p class="desc">
          ${op.description ?? 'Виконання інфраструктурної операції через REST API.'}
        </p>

        <div class="form-grid">
          <label class="field">
            <span>Операція</span>
            <select
              .value=${this.selectedId}
              ?disabled=${this.running}
              @change=${(e: Event) => {
                this.selectedId = (e.target as HTMLSelectElement).value;
              }}
            >
              ${this.operations.map(
                (item) => html`<option value=${item.id}>${item.name}</option>`
              )}
            </select>
          </label>

          <label class="field">
            <span>Параметри (key=val, через кому)</span>
            <input
              type="text"
              placeholder="наприклад: service=api, tag=v1.2.0"
              .value=${this.paramsRaw}
              ?disabled=${this.running}
              @input=${(e: Event) => {
                this.paramsRaw = (e.target as HTMLInputElement).value;
              }}
            />
          </label>
        </div>

        <div class="actions">
          <button
            type="button"
            class="primary"
            ?disabled=${this.running}
            @click=${this.onRunClick}
          >
            ${this.running ? 'Виконується...' : 'Запустити операцію'}
          </button>

          ${this.running
            ? html`
                <button
                  type="button"
                  class="secondary"
                  @click=${this.cancelInFlight}
                >
                  Перервати запит
                </button>
              `
            : ''}
        </div>

        ${this.lastResult
          ? html`
              <div class="meta">
                <span>exit_code: <strong>${this.lastResult.exit_code}</strong></span>
                ${this.lastResult.duration_ms !== undefined
                  ? html`<span>тривалість: <strong>${this.lastResult.duration_ms} мс</strong></span>`
                  : ''}
                ${this.lastResult.run_id
                  ? html`<span>run_id: <code>${this.lastResult.run_id}</code></span>`
                  : ''}
              </div>
            `
          : ''}
      </div>

      <log-viewer
        .content=${this.logOutput}
        @clear=${() => {
          this.logOutput = '';
        }}
      >
        ${this.lastResult?.run_id
          ? html`
              <button
                slot="actions"
                type="button"
                @click=${this.fetchMoreLogs}
              >
                Дочитати лог
              </button>
            `
          : ''}
      </log-viewer>

      <confirm-dialog
        .open=${this.confirmOpen}
        title="Підтвердження критичної операції"
        message=${`Запустити "${op.name}" на сервері клієнта?`}
        confirmText="Запустити"
        ?danger=${op.category === 'compose' || op.category === 'docker-build'}
        @confirm=${this.handleConfirmAccept}
        @cancel=${this.handleConfirmCancel}
      ></confirm-dialog>
    `;
  }
}