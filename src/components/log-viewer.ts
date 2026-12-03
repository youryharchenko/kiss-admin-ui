import { LitElement, html, css } from 'lit';
import { customElement, property, state, query } from 'lit/decorators.js';

@customElement('log-viewer')
export class LogViewer extends LitElement {
  @property({ type: String }) content = '';
  @property({ type: String }) emptyText = 'Немає виводу для відображення.';
  @property({ type: Boolean }) autoScroll = true;

  @state() private copied = false;
  @query('pre') private preEl?: HTMLPreElement;

  static styles = css`
    :host {
      display: block;
      font-family: system-ui, -apple-system, sans-serif;
    }

    .toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 10px;
      background: #1f2937;
      color: #e5e7eb;
      border-top-left-radius: 6px;
      border-top-right-radius: 6px;
      font-size: 12px;
    }

    .controls {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    label {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      user-select: none;
    }

    button {
      padding: 3px 9px;
      font-size: 12px;
      border-radius: 4px;
      border: 1px solid #4b5563;
      background: #374151;
      color: #f9fafb;
      cursor: pointer;
    }

    button:hover {
      background: #4b5563;
    }

    pre {
      margin: 0;
      padding: 12px;
      background: #11161d;
      color: #e6edf3;
      border-bottom-left-radius: 6px;
      border-bottom-right-radius: 6px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12.5px;
      line-height: 1.45;
      min-height: 140px;
      max-height: 420px;
      overflow: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .empty {
      color: #8b949e;
      font-style: italic;
    }
  `;

  updated(changed: Map<string, unknown>) {
    if (changed.has('content') && this.autoScroll && this.preEl) {
      this.preEl.scrollTop = this.preEl.scrollHeight;
    }
  }

  private handleClear() {
    this.content = '';
    this.dispatchEvent(
      new CustomEvent('clear', { bubbles: true, composed: true })
    );
  }

  private async handleCopy() {
    if (!this.content) return;
    try {
      await navigator.clipboard.writeText(this.content);
      this.copied = true;
      window.setTimeout(() => {
        this.copied = false;
      }, 1500);
    } catch {
      // Якщо clipboard API недоступний, ігноруємо без падіння
    }
  }

  private toggleAutoScroll(e: Event) {
    const target = e.target as HTMLInputElement;
    this.autoScroll = target.checked;
    if (this.autoScroll && this.preEl) {
      this.preEl.scrollTop = this.preEl.scrollHeight;
    }
  }

  render() {
    const lineCount = this.content ? this.content.split('\n').length : 0;

    return html`
      <div class="toolbar">
        <span>Рядків: ${lineCount}</span>
        <div class="controls">
          <slot name="actions"></slot>
          <label>
            <input
              type="checkbox"
              .checked=${this.autoScroll}
              @change=${this.toggleAutoScroll}
            />
            Автопрокрутка
          </label>
          <button type="button" @click=${this.handleCopy}>
            ${this.copied ? 'Скопійовано' : 'Копіювати'}
          </button>
          <button type="button" @click=${this.handleClear}>Очистити</button>
        </div>
      </div>
      <pre>${this.content
        ? this.content
        : html`<span class="empty">${this.emptyText}</span>`}</pre>
    `;
  }
}