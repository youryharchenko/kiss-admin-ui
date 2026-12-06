import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { api } from './api-client';

@customElement('logs-view')
export class LogsView extends LitElement {
  static styles = css`
    :host { display: block; }
    .toolbar { display: flex; gap: 8px; margin-bottom: 12px; align-items: center; }
    input {
      background: #0d1117;
      color: #c9d1d9;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 8px 10px;
      min-width: 240px;
    }
    button {
      background: #21262d;
      color: #c9d1d9;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 8px 12px;
      cursor: pointer;
    }
    button:hover { border-color: #8b949e; }
    pre {
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 8px;
      padding: 14px;
      min-height: 220px;
      max-height: 60vh;
      overflow: auto;
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
    }
    .meta { font-size: 12px; color: #8b949e; }
  `;

  @property({ type: String }) runId = '';
  @state() private content = '';
  @state() private nextLine = 0;
  @state() private eof = false;
  @state() private statusText = 'Введіть run_id або запустіть операцію';

  updated(changed: Map<string, unknown>) {
    if (changed.has('runId') && this.runId) {
      this.reloadFromStart();
    }
  }

  private async reloadFromStart() {
    this.content = '';
    this.nextLine = 0;
    this.eof = false;
    await this.loadMore();
  }

  private async loadMore() {
    if (!this.runId.trim()) return;
    try {
      const chunk = await api.readLog(this.runId.trim(), this.nextLine, 200);
      this.content = this.content ? `${this.content}\n${chunk.content}` : chunk.content;
      this.nextLine = chunk.next_line;
      this.eof = chunk.eof;
      this.statusText = `Рядків: ${chunk.total_lines} | EOF: ${chunk.eof ? 'так' : 'ні'}`;
    } catch (e) {
      this.statusText = `Помилка: ${String(e)}`;
    }
  }

  render() {
    return html`
      <div class="toolbar">
        <input
          placeholder="run_id (напр. run-1733490000000)"
          .value=${this.runId}
          @input=${(e: Event) => (this.runId = (e.target as HTMLInputElement).value)}
        />
        <button @click=${this.reloadFromStart}>Завантажити</button>
        <button ?disabled=${this.eof || !this.runId} @click=${this.loadMore}>Дочитати далі</button>
        <span class="meta">${this.statusText}</span>
      </div>
      <pre>${this.content || 'Лог порожній'}</pre>
    `;
  }
}