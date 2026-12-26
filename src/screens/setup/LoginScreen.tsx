/**
 * Owner: Mohamed
 * Purpose: Log in screen (/login): email + password against the local accounts adapter, plus this laptop's accounts
 * FRs: FR-03 (switching person = log out + log in), NFR-06 (demo accounts share one known password), FR-02 (no emails listed)
 */

import { useRef, useState, type ReactElement } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { accounts, DEMO_EMAIL_DOMAIN, DEMO_PASSWORD } from "../../auth/accounts";
import { isSupabaseConfigured } from "../../lib/supabase";
import { displayHandle, initialOf } from "./switcherHelpers";
import "./setup.css";

export default function LoginScreen(): ReactElement {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState(() => searchParams.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [checking, setChecking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  if (accounts.isSignedIn()) return <Navigate to="/me" replace />;

  const from = (location.state as { from?: string } | null)?.from;
  const list = accounts.listAccounts();

  async function handleSubmit(): Promise<void> {
    setChecking(true);
    try {
      const result = await accounts.logIn(email, password);
      if (result === "ok") {
        navigate(from ?? "/me", { replace: true });
        return;
      }
      setWrong(true);
      setPassword("");
      passwordRef.current?.focus();
    } finally {
      setChecking(false);
    }
  }

  function pick(accountEmail: string): void {
    setEmail(accountEmail);
    setWrong(false);
    passwordRef.current?.focus();
  }

  return (
    <main className="auth-shell">
      <div className="auth-split">
        <aside className="auth-stage" aria-label="PULSE studio overview">
          <div className="auth-stage-top">
            <span className="auth-wordmark">
              <span className="app-brand-dot" aria-hidden="true" />
              PULSE
            </span>
            <span className="auth-stage-tag">DANCE TELEMETRY</span>
          </div>
          <div className="auth-stage-copy">
            <p className="auth-stage-headline">Every beat.<br />Tracked live.</p>
            <p className="auth-stage-lead">
              Real-time camera motion tracking paired with heart-rate effort zones — built for dancers, on-device.
            </p>
          </div>
          <dl className="auth-stage-specs">
            <div>
              <dt>Tracking</dt>
              <dd>On-device</dd>
            </div>
            <div>
              <dt>Modes</dt>
              <dd>Standing &amp; Seated</dd>
            </div>
            <div>
              <dt>Clock</dt>
              <dd>Audio-locked</dd>
            </div>
          </dl>
        </aside>

        <div className="auth-panel-col">
          <form
            className="card auth-form-card"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
          >
            <header className="auth-form-head">
              <p className="auth-eyebrow">WELCOME BACK</p>
              <h1 className="profile-setup-title">Log in to PULSE</h1>
              <p className="auth-subtitle">Dance, sweat, share.</p>
            </header>

            <div className="auth-fields">
              <div className="profile-setup-field">
                <label className="profile-setup-label" htmlFor="login-email">Email</label>
                <input
                  id="login-email"
                  className="profile-setup-input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@studio.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="profile-setup-field">
                <label className="profile-setup-label" htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  ref={passwordRef}
                  className="profile-setup-input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  aria-invalid={wrong ? true : undefined}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {wrong && (
              <p className="profile-setup-error" role="alert">
                {accounts.lastError?.() ?? "Email or password is incorrect."}
              </p>
            )}

            <div className="auth-submit-row">
              <button type="submit" className="btn btn-primary auth-submit-btn" disabled={checking}>
                {checking ? "Logging in…" : "Log in"}
              </button>
            </div>

            <div className="auth-form-foot">
              <Link className="auth-link" to="/signup">New here? Create an account</Link>
              <Link className="auth-link-muted" to="/who">Switch dancer →</Link>
            </div>

            {!isSupabaseConfigured() && (
              <p className="auth-demo-note">
                Demo accounts: {"{handle}"}@{DEMO_EMAIL_DOMAIN} · password {DEMO_PASSWORD}
              </p>
            )}
          </form>

          {list.length > 0 && (
            <section className="card auth-accounts" aria-labelledby="auth-accounts-title">
              <div className="auth-accounts-head">
                <h2 id="auth-accounts-title" className="auth-accounts-title">Accounts on this laptop</h2>
                <span className="auth-accounts-count">{list.length}</span>
              </div>
              <div className="auth-accounts-list">
                {list.map((a) => (
                  <button
                    key={a.profileId}
                    type="button"
                    className="auth-account-row"
                    onClick={() => pick(a.email)}
                  >
                    <span className="auth-account-avatar" aria-hidden="true">{initialOf(a.displayName)}</span>
                    <span className="auth-account-meta">
                      <strong>{a.displayName}</strong>
                      <span className="profile-switcher-handle">{displayHandle(a.handle)}</span>
                    </span>
                    <span className="auth-account-arrow" aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
