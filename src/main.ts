import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { apiClient, TIMEOUTS } from './api/client';
import { ApiError, type TestEndpointResponse } from './api/types';

import './components/admin-shell';

@customElement('test-ping')
export class TestPing extends LitElement {
  @state() private loading = false;
  @state() private result: TestEndpointResponse | null = null;
  @state() private errorText = '';

  static styles = css`
    :host {
      display: block;
      font-family: system-ui, -apple-system, sans-serif;
      padding: 24px;
      max-width: 640px;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }
    button {
      padding: 8px 14px;
      cursor: pointer;
    }
    pre {
      background: #11161d;
      color: #e6edf3;
      padding: 12px;
      border-radius: 6px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      overflow: auto;
    }
    .error {
      color: #cf222e;
      font-weight: 600;
    }
  `;

  private async runPing(opts: { delayMs?: number; timeoutMs?: number } = {}) {
    this.loading = true;
    this.errorText = '';
    this.result = null;

    try {
      this.result = await apiClient.pingTest({
        delayMs: opts.delayMs,
        timeoutMs: opts.timeoutMs ?? TIMEOUTS.fastMs
      });
    } catch (err) {
      if (err instanceof ApiError) {
        this.errorText = err.isTimeout
          ? `Таймаут: ${err.message}`
          : `Помилка API (${err.status || err.code || 'err'}): ${err.message}`;
      } else {
        this.errorText = err instanceof Error ? err.message : 'Невідома помилка';
      }
    } finally {
      this.loading = false;
    }
  }

  render() {
    return html`
      <h2>Перевірка зв’язку з Mock API (/test)</h2>
      <div class="actions">
        <button ?disabled=${this.loading} @click=${() => this.runPing()}>
          ${this.loading ? 'Запит...' : 'Перевірити /test'}
        </button>
        <button
          ?disabled=${this.loading}
          @click=${() => this.runPing({ delayMs: 1200, timeoutMs: 500 })}
        >
          Тест таймауту (500 мс)
        </button>
      </div>

      ${this.errorText ? html`<p class="error">${this.errorText}</p>` : ''}
      ${this.result
        ? html`<pre>${JSON.stringify(this.result, null, 2)}</pre>`
        : ''}
    `;
  }
}