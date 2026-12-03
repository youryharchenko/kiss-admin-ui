import { LitElement, html, css, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { apiClient } from '../api/client';
import type { LogChunkResponse } from '../api/types';
import '../components/log-viewer';

@customElement('logs-view')
export class LogsView extends LitElement {
  @property({ type: String }) runId = '';

  @state() private runIdInput = '';
  @state() private fromLine = 0;
  @state() private chunkLimit = 200;
  @state() private logLoading = false;
  @state() private eofReached = false;
  @state() private totalLines: number | undefined = undefined;
  @state() private logContent = '';
  @state() private logStatus = '';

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
      margin-bottom: 10px;
    }

    h2 {
      margin: 0;
      font-size: 19px;
      color: #0f172a;
    }

    .hint {
      margin: 0 0 14px;
      color: #475569;
      font-size: 13.5px;
    }

    .controls-grid {
      display: grid;
      grid-template-columns: 2fr 1fr 1fr;
      gap: 12px;
      margin-bottom: 14px;
    }

    @media (max-width: 720px) {
      .controls-grid {
        grid-template-columns: 1fr;
      }
    }

    label.field {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 12.5px;
      font-weight: 600;
      color: #334155;
    }

    input[type='text'],
    input[type='number'] {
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
      gap: 8px;
      flex-wrap: wrap;
    }

    button.primary {
      padding: 8px 14px;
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
      padding: 8px 12px;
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

    .status-line {
      margin-top: 10px;
      font-size: 12.5px;
      color: #475569;
      display: flex;
      gap: 14px;
      flex-wrap: wrap;
    }

    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
    }
  `;

  protected updated(changed: PropertyValues<this>) {
    if (changed.has('runId')) {
      const nextId = (this.runId ?? '').trim();
      this.runIdInput = nextId;
      this.logContent = '';
      this.fromLine = 0;
      this.eofReached = false;
      this.totalLines = undefined;
      this.logStatus = '';

      if (nextId) {
        void this.readChunk({ reset: true, overrideFromLine: 0 });
      }
    }
  }

  private async readChunk(
    options: {
      reset?: boolean;
      overrideFromLine?: number;
    } = {}
  ) {
    const targetRunId = this.runIdInput.trim();
    if (!targetRunId) {
      this.logStatus = 'Вкажіть run_id для читання логу.';
      return;
    }

    const startLine =
      options.overrideFromLine !== undefined
        ? Math.max(0, options.overrideFromLine)
        : options.reset
          ? 0
          : this.fromLine;

    const limit = Math.max(1, Math.min(2000, this.chunkLimit || 200));

    this.logLoading = true;
    this.logStatus = `Читання ${targetRunId} з рядка ${startLine} (limit=${limit})...`;

    try {
      const res: LogChunkResponse = await apiClient.readLogChunk(
        targetRunId,
        startLine,
        limit
      );

      if (options.reset || options.overrideFromLine !== undefined) {
        this.logContent = res.content;
      } else if (res.content) {
        const cleaned = res.content.replace(/^\n+|\n+$/g, '');
        this.logContent = this.logContent
          ? `${this.logContent}\n${cleaned}`
          : cleaned;
      }

      this.fromLine = res.next_line;
      this.eofReached = res.eof;
      this.totalLines = res.total_lines;
      this.logStatus = `Прочитано до рядка ${res.next_line}${
        res.total_lines !== undefined ? ` з ${res.total_lines}` : ''
      }${res.eof ? ' (кінець файлу)' : ''}.`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Помилка читання логів';
      this.logStatus = `Не вдалося прочитати лог (${targetRunId}): ${msg}`;
    } finally {
      this.logLoading = false;
    }
  }

  render() {
    return html`
      <div class="card">
        <div class="card-header">
          <h2>Часткове читання логів по run_id</h2>
          <button
            type="button"
            class="secondary"
            ?disabled=${this.logLoading}
            @click=${() =>
              this.readChunk({ reset: true, overrideFromLine: 0 })}
          >
            Прочитати з початку
          </button>
        </div>

        <p class="hint">
          Вибірка фрагментів файлового логу з сервера через параметри зміщення (<code>from_line</code>) та розміру порції (<code>limit</code>).
        </p>

        <div class="controls-grid">
          <label class="field">
            <span>Ідентифікатор запуску (run_id)</span>
            <input
              type="text"
              placeholder="наприклад: run-deploy-002"
              .value=${this.runIdInput}
              ?disabled=${this.logLoading}
              @input=${(e: Event) => {
                this.runIdInput = (e.target as HTMLInputElement).value;
              }}
            />
          </label>

          <label class="field">
            <span>Зміщення (from_line)</span>
            <input
              type="number"
              min="0"
              .value=${String(this.fromLine)}
              ?disabled=${this.logLoading}
              @change=${(e: Event) => {
                const val = Number((e.target as HTMLInputElement).value);
                this.fromLine =
                  Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
              }}
            />
          </label>

          <label class="field">
            <span>Розмір порції (limit)</span>
            <input
              type="number"
              min="1"
              max="2000"
              .value=${String(this.chunkLimit)}
              ?disabled=${this.logLoading}
              @change=${(e: Event) => {
                const val = Number((e.target as HTMLInputElement).value);
                this.chunkLimit =
                  Number.isFinite(val) && val >= 1
                    ? Math.min(2000, Math.floor(val))
                    : 200;
              }}
            />
          </label>
        </div>

        <div class="actions">
          <button
            type="button"
            class="primary"
            ?disabled=${this.logLoading}
            @click=${() => this.readChunk({ reset: false })}
          >
            ${this.logLoading ? 'Завантаження...' : 'Прочитати порцію'}
          </button>

          <button
            type="button"
            class="secondary"
            ?disabled=${this.logLoading}
            @click=${() =>
              this.readChunk({ reset: true, overrideFromLine: 0 })}
          >
            Оновити спочатку
          </button>
        </div>

        <div class="status-line">
          <span>Наступний рядок: <strong>${this.fromLine}</strong></span>
          ${this.totalLines !== undefined
            ? html`<span>Усього рядків: <strong>${this.totalLines}</strong></span>`
            : ''}
          <span>Кінець файлу (EOF): <strong>${this.eofReached ? 'так' : 'ні'}</strong></span>
          ${this.logStatus ? html`<span>${this.logStatus}</span>` : ''}
        </div>
      </div>

      <log-viewer
        .content=${this.logContent}
        emptyText="Оберіть run_id або натисніть «Відкрити лог» у журналі аудиту."
        @clear=${() => {
          this.logContent = '';
          this.fromLine = 0;
          this.eofReached = false;
        }}
      ></log-viewer>
    `;
  }
}