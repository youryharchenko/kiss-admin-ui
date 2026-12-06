import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { api } from './api-client';
import './operations-view';
import './logs-view';
import './audit-view';

type Tab = 'operations' | 'logs' | 'audit';

@customElement('admin-app')
export class AdminApp extends LitElement {
  static styles = css`
    :host { display: block; max-width: 1100px; margin: 0 auto; padding: 20px; }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #30363d;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .title { font-size: 18px; font-weight: 700; color: #f0f6fc; }
    .badge {
      font-size: 12px;
      background: #161b22;
      border: 1px solid #30363d;
      padding: 4px 10px;
      border-radius: 999px;
      margin-right: 10px;
    }
    nav { display: flex; gap: 8px; margin-bottom: 18px; }
    nav button {
      background: #161b22;
      color: #8b949e;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 8px 14px;
      cursor: pointer;
    }
    nav button.active {
      color: #f0f6fc;
      border-color: #58a6ff;
      background: #1f2937;
    }
    .login-box {
      max-width: 360px;
      margin: 60px auto;
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 10px;
      padding: 24px;
    }
    .login-box input {
      width: 100%;
      box-sizing: border-box;
      margin-bottom: 12px;
      padding: 9px;
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 6px;
      color: #c9d1d9;
    }
    .login-box button, .logout {
      background: #238636;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 8px 14px;
      cursor: pointer;
    }
    .logout { background: #21262d; border: 1px solid #30363d; }
    .err { color: #f85149; font-size: 13px; margin-bottom: 10px; }
  `;

  @state() private authenticated = false;
  @state() private username = '';
  @state() private loginUser = 'admin';
  @state() private loginPass = 'admin';
  @state() private loginError = '';

  @state() private activeTab: Tab = 'operations';
  @state() private selectedRunId = '';

  async connectedCallback() {
    super.connectedCallback();
    if (api.getToken()) {
      try {
        const res = await api.authTest();
        this.username = res.username;
        this.authenticated = true;
      } catch {
        api.setToken(null);
        this.authenticated = false;
      }
    }
  }

  private async handleLogin(e: Event) {
    e.preventDefault();
    this.loginError = '';
    try {
      await api.login(this.loginUser, this.loginPass);
      const info = await api.authTest();
      this.username = info.username;
      this.authenticated = true;
    } catch (err) {
      this.loginError = String(err);
    }
  }

  private logout() {
    api.setToken(null);
    this.authenticated = false;
    this.username = '';
  }

  private handleSelectRun(e: CustomEvent<{ runId: string }>) {
    this.selectedRunId = e.detail.runId;
    this.activeTab = 'logs';
  }

  render() {
    if (!this.authenticated) {
      return html`
        <form class="login-box" @submit=${this.handleLogin}>
          <h2 style="margin-top:0">Вхід у шлюз</h2>
          ${this.loginError ? html`<div class="err">${this.loginError}</div>` : ''}
          <input
            placeholder="Логін"
            .value=${this.loginUser}
            @input=${(e: Event) => (this.loginUser = (e.target as HTMLInputElement).value)}
          />
          <input
            type="password"
            placeholder="Пароль"
            .value=${this.loginPass}
            @input=${(e: Event) => (this.loginPass = (e.target as HTMLInputElement).value)}
          />
          <button type="submit" style="width:100%">Увійти</button>
        </form>
      `;
    }

    return html`
      <div @select-run=${this.handleSelectRun}>
        <header>
          <div class="title">KISS Admin Gateway</div>
          <div>
            <span class="badge">${this.username}</span>
            <button class="logout" @click=${this.logout}>Вийти</button>
          </div>
        </header>

        <nav>
          <button class=${this.activeTab === 'operations' ? 'active' : ''} @click=${() => (this.activeTab = 'operations')}>
            Операції та шлюз
          </button>
          <button class=${this.activeTab === 'logs' ? 'active' : ''} @click=${() => (this.activeTab = 'logs')}>
            Логи (${this.selectedRunId || '—'})
          </button>
          <button class=${this.activeTab === 'audit' ? 'active' : ''} @click=${() => (this.activeTab = 'audit')}>
            Аудит
          </button>
        </nav>

        ${this.activeTab === 'operations' ? html`<operations-view></operations-view>` : ''}
        ${this.activeTab === 'logs' ? html`<logs-view .runId=${this.selectedRunId}></logs-view>` : ''}
        ${this.activeTab === 'audit' ? html`<audit-view></audit-view>` : ''}
      </div>
    `;
  }
}