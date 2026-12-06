import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { api } from './api-client';
import type { AuditRecord } from './types';

@customElement('audit-view')
export class AuditView extends LitElement {
  static styles = css`
    :host { display: block; }
    .bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    button {
      background: #21262d;
      color: #c9d1d9;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 6px 12px;
      cursor: pointer;
    }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px; border-bottom: 1px solid #30363d; }
    th { color: #8b949e; font-weight: 600; }
    .link { color: #58a6ff; cursor: pointer; text-decoration: underline; }
    .empty { color: #8b949e; padding: 16px; border: 1px dashed #30363d; border-radius: 8px; }
  `;

  @state() private rows: AuditRecord[] = [];
  @state() private error = '';

  connectedCallback() {
    super.connectedCallback();
    this.refresh();
  }

  async refresh() {
    this.error = '';
    try {
      this.rows = await api.listAudit();
    } catch (e) {
      this.error = String(e);
    }
  }

  private openLog(runId: string) {
    this.dispatchEvent(
      new CustomEvent('select-run', {
        detail: { runId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    return html`
      <div class="bar">
        <span>Журнал операцій</span>
        <button @click=${this.refresh}>Оновити</button>
      </div>
      ${this.error ? html`<div class="empty">${this.error}</div>` : ''}
      ${this.rows.length === 0
        ? html`<div class="empty">Записів аудиту поки немає (бекенд повертає порожній список).</div>`
        : html`
            <table>
              <thead>
                <tr>
                  <th>Run ID</th>
                  <th>Дія</th>
                  <th>Користувач</th>
                  <th>Статус</th>
                  <th>Час</th>
                </tr>
              </thead>
              <tbody>
                ${this.rows.map(
                  (r) => html`
                    <tr>
                      <td><span class="link" @click=${() => this.openLog(r.run_id)}>${r.run_id}</span></td>
                      <td>${r.action}</td>
                      <td>${r.actor}</td>
                      <td>${r.status}</td>
                      <td>${r.started_at}</td>
                    </tr>
                  `,
                )}
              </tbody>
            </table>
          `}
    `;
  }
}