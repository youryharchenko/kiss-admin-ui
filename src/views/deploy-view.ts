import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { apiClient, TIMEOUTS } from '../api/client';
import {
  ApiError,
  type OperationStatus,
  type RunOperationResponse
} from '../api/types';
import '../components/status-badge';
import '../components/confirm-dialog';
import '../components/log-viewer';
import type { BadgeStatus } from '../components/status-badge';

export interface DeployTarget {
  id: string;
  label: string;
  operation: string;
  defaultParams?: Record<string, string>;
}

const DEFAULT_TARGETS: DeployTarget[] = [
  {
    id: 'mock-slow',
    label: 'Мок-деплой (затримка 2 с через /test)',
    operation: 'mock-deploy',
    defaultParams: { env: 'dev', delay_ms: '2000' }
  },
  {
    id: 'svc-gateway',
    label: 'Сервіс Gateway (деплой 1–2 хв)',
    operation: 'deploy-service',
    defaultParams: { service: 'gateway', strategy: 'rolling' }
  },
  {
    id: 'svc-worker',
    label: 'Сервіс Worker (деплой 1–2 хв)',
    operation: 'deploy-service',
    defaultParams: { service: 'worker', strategy: 'rolling' }
  }
];

function mapStatusToBadge(status: OperationStatus | 'idle'): BadgeStatus {
  switch (status) {
    case 'queued':
    case 'running':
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

function formatElapsed(ms: number): string {
  const totalTenths = Math.max(0, Math.floor(ms / 100));
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

@customElement('deploy-view')
export class DeployView extends LitElement {
  @state() private targets: DeployTarget[] = DEFAULT_TARGETS;
  @state() private selectedTargetId = DEFAULT_TARGETS[0].id;
  @state() private versionTag = 'v1.0.0';
  @state() private running = false;
  @state() private status: OperationStatus | 'idle' = 'idle';
  @state() private elapsedMs = 0;
  @state() private lastResult: RunOperationResponse | null = null;
  @state() private logText = '';
  @state() private confirmOpen = false;

  private timerId: number | null = null;
  private startPerfMs = 0;
  private abortController: AbortController | null = null;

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
      grid-template-columns: 1.4fr 1fr;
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

    .telemetry {
      display: flex;
      align-items: center;
      gap: 20px;
      flex-wrap: wrap;
      padding: 10px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      margin-bottom: 16px;
      font-size: 13px;
      color: #334155;
    }

    .timer {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 15px;
      font-weight: 700;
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
  `;

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopTimer();
    this.abortController?.abort();
  }

  private get selectedTarget(): DeployTarget {
    return (
      this.targets.find((t) => t.id === this.selectedTargetId) ??
      this.targets[0]
    );
  }

  private appendLog(line: string) {
    const ts = new Date().toISOString();
    const entry = `[${ts}] ${line}`;
    this.logText = this.logText ? `${this.logText}\n${entry}` : entry;
  }

  private startTimer() {
    this.stopTimer();
    this.startPerfMs = performance.now();
    this.elapsedMs = 0;

    this.timerId = window.setInterval(() => {
      this.elapsedMs = performance.now() - this.startPerfMs;
    }, 100);
  }

  private stopTimer() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.startPerfMs > 0 && this.running) {
      this.elapsedMs = performance.now() - this.startPerfMs;
    }
  }

  private openConfirm() {
    if (this.running) return;
    this.confirmOpen = true;
  }

  private handleConfirmCancel() {
    this.confirmOpen = false;
    this.appendLog('[ui] Деплой скасовано користувачем.');
  }

  private handleConfirmAccept() {
    this.confirmOpen = false;
    void this.runDeploy();
  }

  private cancelDeploy() {
    this.abortController?.abort();
  }

  private async runDeploy() {
    const target = this.selectedTarget;
    const tag = this.versionTag.trim() || 'latest';

    this.running = true;
    this.status = 'running';
    this.lastResult = null;
    this.startTimer();

    const controller = new AbortController();
    this.abortController = controller;

    const timeoutMs = TIMEOUTS.longOpMs;
    this.appendLog(
      `[deploy-start] Ціль: "${target.label}", тег: ${tag}, ліміт часу: ${Math.round(timeoutMs / 1000)} с`
    );

    try {
      if (target.id === 'mock-slow') {
        const delayMs = Number(target.defaultParams?.delay_ms ?? 2000);
        const pingRes = await apiClient.pingTest({ delayMs, timeoutMs });
        this.status = 'success';
        this.appendLog(`[deploy-ok] ${JSON.stringify(pingRes)}`);
        return;
      }

      const res = await apiClient.runOperation(
        {
          operation: target.operation,
          params: {
            ...target.defaultParams,
            tag
          }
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
        `[deploy-done] status=${res.status}, exit_code=${res.exit_code}${
          res.run_id ? `, run_id=${res.run_id}` : ''
        }`
      );
    } catch (err) {
      if (err instanceof ApiError && err.isTimeout) {
        this.status = 'timeout';
        this.appendLog(`[deploy-timeout] ${err.message}`);
      } else if (err instanceof ApiError && err.code === 'ABORTED') {
        this.status = 'failed';
        this.appendLog('[deploy-aborted] Деплой перервано користувачем.');
      } else {
        this.status = 'failed';
        const msg = err instanceof Error ? err.message : 'Невідома помилка';
        this.appendLog(`[deploy-error] ${msg}`);
      }
    } finally {
      this.stopTimer();
      this.running = false;
      this.abortController = null;
    }
  }

  render() {
    const target = this.selectedTarget;
    const badgeStatus = mapStatusToBadge(this.status);

    return html`
      <div class="card">
        <div class="card-header">
          <h2>Деплой сервісів</h2>
          <status-badge
            status=${badgeStatus}
            label=${this.status === 'idle' ? 'Очікує запуску' : this.status}
          ></status-badge>
        </div>

        <p class="desc">
          Виконання тривалих операцій оновлення (1–2 хв у продакшні) з лічильником часу та контролем таймауту.
        </p>

        <div class="form-grid">
          <label class="field">
            <span>Ціль деплою</span>
            <select
              .value=${this.selectedTargetId}
              ?disabled=${this.running}
              @change=${(e: Event) => {
                this.selectedTargetId = (e.target as HTMLSelectElement).value;
              }}
            >
              ${this.targets.map(
                (t) => html`<option value=${t.id}>${t.label}</option>`
              )}
            </select>
          </label>

          <label class="field">
            <span>Версія / тег образу</span>
            <input
              type="text"
              placeholder="наприклад: v1.4.2"
              .value=${this.versionTag}
              ?disabled=${this.running}
              @input=${(e: Event) => {
                this.versionTag = (e.target as HTMLInputElement).value;
              }}
            />
          </label>
        </div>

        <div class="telemetry">
          <span>
            Час виконання: <span class="timer">${formatElapsed(this.elapsedMs)}</span>
          </span>
          <span>
            Таймаут клієнта: <strong>${Math.round(TIMEOUTS.longOpMs / 1000)} с</strong>
          </span>
          ${this.lastResult?.duration_ms !== undefined
            ? html`<span>Сервер: <strong>${this.lastResult.duration_ms} мс</strong></span>`
            : ''}
        </div>

        <div class="actions">
          <button
            type="button"
            class="primary"
            ?disabled=${this.running}
            @click=${this.openConfirm}
          >
            ${this.running ? 'Триває деплой...' : 'Запустити деплой'}
          </button>

          ${this.running
            ? html`
                <button
                  type="button"
                  class="secondary"
                  @click=${this.cancelDeploy}
                >
                  Перервати
                </button>
              `
            : ''}
        </div>
      </div>

      <log-viewer
        .content=${this.logText}
        emptyText="Логи деплою з’являться тут після запуску."
        @clear=${() => {
          this.logText = '';
        }}
      ></log-viewer>

      <confirm-dialog
        .open=${this.confirmOpen}
        title="Підтвердження деплою"
        message=${`Запустити "${target.label}" (тег: ${this.versionTag.trim() || 'latest'})?`}
        confirmText="Почати деплой"
        ?danger=${true}
        @confirm=${this.handleConfirmAccept}
        @cancel=${this.handleConfirmCancel}
      ></confirm-dialog>
    `;
  }
}