import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { api } from './api-client';

@customElement('operations-view')
export class OperationsView extends LitElement {
  static styles = css`
    :host { display: block; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    @media (max-width: 800px) { .grid { grid-template-columns: 1fr; } }
    .card {
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 8px;
      padding: 16px;
    }
    h3 { margin: 0 0 12px; font-size: 15px; color: #f0f6fc; }
    label { display: block; font-size: 12px; color: #8b949e; margin-bottom: 4px; }
    select, input, textarea {
      width: 100%;
      box-sizing: border-box;
      background: #0d1117;
      color: #c9d1d9;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 8px;
      font-family: inherit;
      margin-bottom: 12px;
    }
    button {
      background: #238636;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 8px 14px;
      cursor: pointer;
      font-weight: 600;
    }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    pre {
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 10px;
      font-size: 12px;
      overflow-x: auto;
      margin: 12px 0 0;
    }
  `;

  @state() private scriptName = 'deploy-client.sh';
  @state() private targetClient = 'niko';
  @state() private busy = false;
  @state() private opOutput = '';

  @state() private endpoint: '/api' | '/koval' | '/fam' | '/overpay' = '/api';
  @state() private command = 'ping';
  @state() private terminalId = 'TERM-01';
  @state() private serviceOutput = '';

  private async runOp() {
    this.busy = true;
    this.opOutput = '';
    try {
      const res = await api.runOperation({
        script: this.scriptName,
        client: this.targetClient,
      });
      this.opOutput = JSON.stringify(res, null, 2);
      this.dispatchEvent(
        new CustomEvent('select-run', {
          detail: { runId: res.run_id },
          bubbles: true,
          composed: true,
        }),
      );
    } catch (e) {
      this.opOutput = String(e);
    } finally {
      this.busy = false;
    }
  }

  private async testGatewayEndpoint() {
    this.busy = true;
    this.serviceOutput = '';
    try {
      const res = await api.callService(this.endpoint, {
        command: this.command,
        terminalId: this.terminalId,
        transactionId: `ui-${Date.now()}`,
        service: 'core',
        body: { source: 'admin-ui' },
      });
      this.serviceOutput = JSON.stringify(res, null, 2);
    } catch (e) {
      this.serviceOutput = String(e);
    } finally {
      this.busy = false;
    }
  }

  render() {
    return html`
      <div class="grid">
        <div class="card">
          <h3>Запуск операції / деплою</h3>
          <label>Скрипт</label>
          <select .value=${this.scriptName} @change=${(e: Event) => (this.scriptName = (e.target as HTMLSelectElement).value)}>
            <option value="deploy-client.sh">deploy-client.sh</option>
            <option value="restart-service.sh">restart-service.sh</option>
            <option value="health-check.sh">health-check.sh</option>
          </select>

          <label>Клієнт</label>
          <select .value=${this.targetClient} @change=${(e: Event) => (this.targetClient = (e.target as HTMLSelectElement).value)}>
            <option value="niko">niko</option>
            <option value="koval">koval</option>
          </select>

          <button ?disabled=${this.busy} @click=${this.runOp}>Запустити операцію</button>
          ${this.opOutput ? html`<pre>${this.opOutput}</pre>` : ''}
        </div>

        <div class="card">
          <h3>Швидкий тест ручок шлюзу</h3>
          <label>Ендпоінт</label>
          <select .value=${this.endpoint} @change=${(e: Event) => (this.endpoint = (e.target as HTMLSelectElement).value as '/api' | '/koval' | '/fam' | '/overpay')}>
            <option value="/api">/api (niko — базові)</option>
            <option value="/koval">/koval (koval — базові)</option>
            <option value="/fam">/fam (спецсервіс)</option>
            <option value="/overpay">/overpay (спецсервіс)</option>
          </select>

          <label>Command</label>
          <input .value=${this.command} @input=${(e: Event) => (this.command = (e.target as HTMLInputElement).value)} />

          <label>Terminal ID</label>
          <input .value=${this.terminalId} @input=${(e: Event) => (this.terminalId = (e.target as HTMLInputElement).value)} />

          <button ?disabled=${this.busy} @click=${this.testGatewayEndpoint}>Надіслати запит</button>
          ${this.serviceOutput ? html`<pre>${this.serviceOutput}</pre>` : ''}
        </div>
      </div>
    `;
  }
}