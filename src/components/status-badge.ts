import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

export type BadgeStatus =
  | 'idle'
  | 'running'
  | 'ok'
  | 'warning'
  | 'error'
  | 'timeout';

const DEFAULT_LABELS: Record<BadgeStatus, string> = {
  idle: 'Очікує',
  running: 'Виконується',
  ok: 'Успішно',
  warning: 'Увага',
  error: 'Помилка',
  timeout: 'Таймаут'
};

@customElement('status-badge')
export class StatusBadge extends LitElement {
  @property({ type: String, reflect: true }) status: BadgeStatus = 'idle';
  @property({ type: String }) label = '';

  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      vertical-align: middle;
      font-family: system-ui, -apple-system, sans-serif;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.4;
      border: 1px solid transparent;
      user-select: none;
    }

    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      flex-shrink: 0;
    }

    :host([status='idle']) .badge {
      background: #f3f4f6;
      color: #4b5563;
      border-color: #d1d5db;
    }

    :host([status='running']) .badge {
      background: #eff6ff;
      color: #1d4ed8;
      border-color: #93c5fd;
    }

    :host([status='running']) .dot {
      animation: pulse 1.2s infinite ease-in-out;
    }

    :host([status='ok']) .badge {
      background: #ecfdf5;
      color: #047857;
      border-color: #6ee7b7;
    }

    :host([status='warning']) .badge {
      background: #fffbeb;
      color: #b45309;
      border-color: #fcd34d;
    }

    :host([status='error']) .badge {
      background: #fef2f2;
      color: #b91c1c;
      border-color: #fca5a5;
    }

    :host([status='timeout']) .badge {
      background: #fff7ed;
      color: #c2410c;
      border-color: #fdba74;
    }

    @keyframes pulse {
      0%, 100% {
        opacity: 1;
        transform: scale(1);
      }
      50% {
        opacity: 0.4;
        transform: scale(0.8);
      }
    }
  `;

  render() {
    const normalized: BadgeStatus =
      this.status in DEFAULT_LABELS ? this.status : 'idle';
    const text = this.label.trim() || DEFAULT_LABELS[normalized];

    return html`
      <span class="badge" role="status">
        <span class="dot"></span>
        <span>${text}</span>
      </span>
    `;
  }
}