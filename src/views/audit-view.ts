import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { apiClient } from '../api/client';
import {
  ApiError,
  type AuditRecord,
  type OperationStatus
} from '../api/types';
import '../components/status-badge';
import type { BadgeStatus } from '../components/status-badge';

const SAMPLE_AUDIT: AuditRecord[] = [
  {
    run_id: 'run-test-001',
    operation: 'ping-test',
    category: 'script',
    actor: 'admin',
    status: 'success',
    exit_code: 0,
    started_at: '2026-12-03T16:53:56Z',
    duration_ms: 18
  },
  {
    run_id: 'run-deploy-002',
    operation: 'mock-deploy',
    category: 'deploy',
    actor: 'admin',
    status: 'success',
    exit_code: 0,
    started_at: '2026-12-03T16:57:34Z',
    duration_ms: 2019
  }
];

function mapAuditStatusToBadge(status: OperationStatus): BadgeStatus {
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

@customElement('audit-view')
export class AuditView extends LitElement {
  @state() private records: AuditRecord[] = [];
  @state() private loading = false;
  @state() private notice = '';

  static styles = css`
    :host {
      display: block;
    }

    .card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 18px 20px;
    }

    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }

    h2 {
      margin: 0;
      font-size: 19px;
      color: #0f172a;
    }

    button.secondary {
      padding: 7px 12px;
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

    .notice {
      margin-bottom: 12px;
      padding: 8px 12px;
      border-radius: 6px;
      background: #fffbeb;
      border: 1px solid #fcd34d;
      color: #92400e;
      font-size: 13px;
    }

    .table-wrap {
      overflow-x: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    th,
    td {
      text-align: left;
      padding: 9px 10px;
      border-bottom: 1px solid #e2e8f0;
      white-space: nowrap;
    }

    th {
      color: #475569;
      font-weight: 600;
      background: #f8fafc;
    }

    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    void this.loadAudit();
  }

  async loadAudit() {
    this.loading = true;
    this.notice = '';

    try {
      this.records = await apiClient.getAudit(50);
    } catch (err) {
      this.records = SAMPLE_AUDIT;
      const detail =
        err instanceof ApiError && err.status ? ` (HTTP ${err.status})` : '';
      this.notice = `Ендпоінт /audit ще не підключено${detail} — показано локальні приклади записів.`;
    } finally {
      this.loading = false;
    }
  }

  private emitSelectRun(runId: string) {
    this.dispatchEvent(
      new CustomEvent<{ runId: string }>('select-run', {
        detail: { runId },
        bubbles: true,
        composed: true
      })
    );
  }

  render() {
    return html`
      <div class="card">
        <div class="card-header">
          <h2>Журнал виконань (аудит)</h2>
          <button
            type="button"
            class="secondary"
            ?disabled=${this.loading}
            @click=${() => this.loadAudit()}
          >
            ${this.loading ? 'Оновлення...' : 'Оновити журнал'}
          </button>
        </div>

        ${this.notice ? html`<div class="notice">${this.notice}</div>` : ''}

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>run_id</th>
                <th>Операція</th>
                <th>Категорія</th>
                <th>Статус</th>
                <th>Exit code</th>
                <th>Час старту</th>
                <th>Дія</th>
              </tr>
            </thead>
            <tbody>
              ${this.records.map(
                (rec) => html`
                  <tr>
                    <td><code>${rec.run_id}</code></td>
                    <td>${rec.operation}</td>
                    <td>${rec.category}</td>
                    <td>
                      <status-badge
                        status=${mapAuditStatusToBadge(rec.status)}
                        label=${rec.status}
                      ></status-badge>
                    </td>
                    <td><code>${rec.exit_code}</code></td>
                    <td>${rec.started_at}</td>
                    <td>
                      <button
                        type="button"
                        class="secondary"
                        @click=${() => this.emitSelectRun(rec.run_id)}
                      >
                        Відкрити лог
                      </button>
                    </td>
                  </tr>
                `
              )}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
}