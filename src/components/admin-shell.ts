import { css, html, LitElement } from "lit";
import { customElement, state } from "lit/decorators.js";
import { apiClient, TIMEOUTS } from "../api/client";
import { ApiError } from "../api/types";
import "./status-badge";
import "./confirm-dialog";
import "./log-viewer";
import type { BadgeStatus } from "./status-badge";
import "../views/operations-view";
import "../views/deploy-view";
import "../views/logs-view";
import "../views/audit-view";

export type NavSection = "operations" | "deploy" | "logs";

@customElement("admin-shell")
export class AdminShell extends LitElement {
    @state()
    private activeSection: NavSection = "operations";
    @state()
    private backendStatus: BadgeStatus = "idle";
    @state()
    private backendLabel = "Не перевірено";
    @state()
    private logContent = "";
    @state()
    private confirmOpen = false;
    @state()
    private pendingAction: "ping" | "deploy-test" | null = null;
    @state()
    private selectedRunId = "";

    static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      font-family: system-ui, -apple-system, sans-serif;
      background: #f8fafc;
      color: #0f172a;
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 20px;
      background: #0f172a;
      color: #f8fafc;
    }

    .brand {
      font-weight: 700;
      font-size: 16px;
      letter-spacing: 0.02em;
    }

    .status-group {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .layout {
      display: grid;
      grid-template-columns: 220px 1fr;
      min-height: calc(100vh - 54px);
    }

    @media (max-width: 768px) {
      .layout {
        grid-template-columns: 1fr;
      }
    }

    .sidebar {
      background: #ffffff;
      border-right: 1px solid #e2e8f0;
      padding: 16px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .nav-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 10px 12px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: #334155;
      font-size: 14px;
      font-weight: 500;
      text-align: left;
      cursor: pointer;
    }

    .nav-btn:hover {
      background: #f1f5f9;
    }

    .nav-btn[aria-current='page'] {
      background: #eff6ff;
      color: #1d4ed8;
      border-color: #bfdbfe;
      font-weight: 600;
    }

    .content {
      padding: 20px 24px;
      max-width: 1080px;
      width: 100%;
      box-sizing: border-box;
    }

    .panel {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 18px 20px;
      margin-bottom: 18px;
    }

    h1 {
      margin: 0 0 8px;
      font-size: 20px;
    }

    .hint {
      margin: 0 0 16px;
      color: #475569;
      font-size: 14px;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 16px;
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

    button.primary:hover {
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

    button.secondary:hover {
      background: #f8fafc;
    }
  `;

    private appendLog(line: string) {
        const ts = new Date().toISOString();
        const entry = `[${ts}] ${line}`;
        this.logContent = this.logContent
            ? `${this.logContent}\n${entry}`
            : entry;
    }

    private async runPingCheck(
        delayMs?: number,
        timeoutMs: number = TIMEOUTS.fastMs,
    ) {
        this.backendStatus = "running";
        this.backendLabel = "Перевірка...";
        this.appendLog(
            `Запит до /test${
                delayMs ? ` (delay_ms=${delayMs})` : ""
            } [timeout=${timeoutMs}ms]`,
        );

        try {
            const res = await apiClient.pingTest({ delayMs, timeoutMs });
            this.backendStatus = "ok";
            this.backendLabel = `API: ${res.message}`;
            this.appendLog(`Відповідь /test: ${JSON.stringify(res)}`);
        } catch (err) {
            if (err instanceof ApiError && err.isTimeout) {
                this.backendStatus = "timeout";
                this.backendLabel = "Таймаут";
                this.appendLog(`Таймаут запиту: ${err.message}`);
            } else {
                this.backendStatus = "error";
                this.backendLabel = "Помилка API";
                const msg = err instanceof Error
                    ? err.message
                    : "Невідома помилка";
                this.appendLog(`Помилка: ${msg}`);
            }
        }
    }

    private requestConfirm(action: "ping" | "deploy-test") {
        this.pendingAction = action;
        this.confirmOpen = true;
    }

    private async handleConfirmed() {
        const action = this.pendingAction;
        this.pendingAction = null;
        this.confirmOpen = false;

        if (action === "ping") {
            await this.runPingCheck();
        } else if (action === "deploy-test") {
            // Перевірка довгого запиту з мок-затримкою 1500 мс
            await this.runPingCheck(1500, TIMEOUTS.standardMs);
        }
    }

    private handleCancelled() {
        this.pendingAction = null;
        this.confirmOpen = false;
        this.appendLog("Дію скасовано користувачем");
    }

    private renderSectionContent() {
        if (this.activeSection === "operations") {
            return html`<operations-view></operations-view>`;
        }

        if (this.activeSection === "deploy") {
            return html`<deploy-view></deploy-view>`;
        }

        return html`
  <logs-view .runId=${this.selectedRunId}></logs-view>
  <div style="margin-top: 18px;">
    <audit-view
      @select-run=${(e: CustomEvent<{ runId: string }>) => {
            this.selectedRunId = e.detail.runId;
        }}
    ></audit-view>
  </div>
`;
    }

    render() {
    const confirmMessage =
      this.pendingAction === 'deploy-test'
        ? 'Запустити тестовий запит деплою до мок-сервісу (/test?delay_ms=1500)?'
        : 'Виконати запит до /test через REST API?';

    return html`
      <header class="topbar">
        <div class="brand">Swarm &amp; NATS Admin</div>
        <div class="status-group">
          <status-badge
            status=${this.backendStatus}
            label=${this.backendLabel}
          ></status-badge>
        </div>
      </header>

      <div class="layout">
        <nav class="sidebar" aria-label="Розділи адмін-панелі">
          <button
            type="button"
            class="nav-btn"
            aria-current=${this.activeSection === 'operations' ? 'page' : 'false'}
            @click=${() => {
              this.activeSection = 'operations';
            }}
          >
            <span>Операції</span>
          </button>
          <button
            type="button"
            class="nav-btn"
            aria-current=${this.activeSection === 'deploy' ? 'page' : 'false'}
            @click=${() => {
              this.activeSection = 'deploy';
            }}
          >
            <span>Деплой</span>
          </button>
          <button
            type="button"
            class="nav-btn"
            aria-current=${this.activeSection === 'logs' ? 'page' : 'false'}
            @click=${() => {
              this.activeSection = 'logs';
            }}
          >
            <span>Логи / Аудит</span>
          </button>
        </nav>

        <main class="content">
          ${this.renderSectionContent()}
          ${this.activeSection !== 'logs'
            ? html`
                <log-viewer
                  .content=${this.logContent}
                  @clear=${() => {
                    this.logContent = '';
                  }}
                ></log-viewer>
              `
            : ''}
        </main>
      </div>

      <confirm-dialog
        .open=${this.confirmOpen}
        title="Підтвердження запиту"
        .message=${confirmMessage}
        @confirm=${this.handleConfirmed}
        @cancel=${this.handleCancelled}
      ></confirm-dialog>
    `;
  }
}
