import { LitElement, html, css } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';

@customElement('confirm-dialog')
export class ConfirmDialog extends LitElement {
  @property({ type: Boolean, reflect: true }) open = false;
  @property({ type: String }) title = 'Підтвердження дії';
  @property({ type: String }) message = 'Ви впевнені, що хочете виконати цю операцію?';
  @property({ type: String }) confirmText = 'Підтвердити';
  @property({ type: String }) cancelText = 'Скасувати';
  @property({ type: Boolean }) danger = false;

  @query('dialog') private dialogEl?: HTMLDialogElement;

  static styles = css`
    :host {
      display: contents;
      font-family: system-ui, -apple-system, sans-serif;
    }

    dialog {
      border: 1px solid #d1d5db;
      border-radius: 8px;
      padding: 0;
      max-width: 440px;
      width: calc(100% - 32px);
      background: #ffffff;
      color: #111827;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
    }

    dialog::backdrop {
      background: rgba(17, 24, 39, 0.55);
    }

    .header {
      padding: 14px 18px;
      border-bottom: 1px solid #e5e7eb;
      font-weight: 600;
      font-size: 16px;
    }

    .body {
      padding: 16px 18px;
      font-size: 14px;
      line-height: 1.5;
      color: #374151;
    }

    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding: 12px 18px;
      border-top: 1px solid #e5e7eb;
      background: #f9fafb;
    }

    button {
      padding: 7px 14px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      border: 1px solid #d1d5db;
      background: #ffffff;
      color: #111827;
    }

    button:hover {
      background: #f3f4f6;
    }

    button.confirm {
      background: #1d4ed8;
      border-color: #1d4ed8;
      color: #ffffff;
    }

    button.confirm:hover {
      background: #1e40af;
    }

    button.confirm.danger {
      background: #b91c1c;
      border-color: #b91c1c;
    }

    button.confirm.danger:hover {
      background: #991b1b;
    }
  `;

  updated(changed: Map<string, unknown>) {
    if (changed.has('open') && this.dialogEl) {
      if (this.open && !this.dialogEl.open) {
        this.dialogEl.showModal();
      } else if (!this.open && this.dialogEl.open) {
        this.dialogEl.close();
      }
    }
  }

  private handleCancel() {
    this.open = false;
    this.dispatchEvent(
      new CustomEvent('cancel', { bubbles: true, composed: true })
    );
  }

  private handleConfirm() {
    this.open = false;
    this.dispatchEvent(
      new CustomEvent('confirm', { bubbles: true, composed: true })
    );
  }

  private handleNativeCancel(e: Event) {
    // Esc у <dialog> генерує подію 'cancel'
    e.preventDefault();
    this.handleCancel();
  }

  render() {
    return html`
      <dialog @cancel=${this.handleNativeCancel}>
        <div class="header">${this.title}</div>
        <div class="body">
          <p>${this.message}</p>
          <slot></slot>
        </div>
        <div class="footer">
          <button type="button" @click=${this.handleCancel}>
            ${this.cancelText}
          </button>
          <button
            type="button"
            class=${this.danger ? 'confirm danger' : 'confirm'}
            @click=${this.handleConfirm}
          >
            ${this.confirmText}
          </button>
        </div>
      </dialog>
    `;
  }
}