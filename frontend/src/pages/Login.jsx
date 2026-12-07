import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import PasswordInput from "../components/PasswordInput";
import Brand from "../components/Brand";
import { extractApiError } from "../api/errors";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const me = await login(username, password);
      navigate(me?.role === "ADMIN" ? "/admin/users" : "/dashboard");
    } catch (err) {
      setError(extractApiError(err, "Login failed. Check your credentials."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page auth-page-rich">
      <div className="auth-top-bar">
        <Brand to="/" className="auth-brand-link" />
        <div className="auth-top-actions">
          <Link to="/" className="auth-back-home">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Back to Home
          </Link>
          <ThemeToggle showLabel />
        </div>
      </div>

      <div className="auth-layout">
        <aside className="auth-aside">
          <span className="auth-aside-eyebrow">Welcome back</span>
          <h2>Your saved videos are waiting for you.</h2>
          <p>
            Sign in to preview and download videos, track your history and keep your media library
            organised.
          </p>
          <div className="auth-preview-stack" aria-hidden="true">
            <div className="auth-preview-card">
              <span className="auth-preview-thumb" />
              <div>
                <span />
                <span className="short" />
              </div>
            </div>
            <div className="auth-preview-card offset">
              <span className="auth-preview-thumb alt" />
              <div>
                <span />
                <span className="short" />
              </div>
            </div>
          </div>
        </aside>

        <form className="auth-card" onSubmit={handleSubmit}>
          <div className="auth-header">
            <Brand to={null} compact showText={false} />
            <h1>Welcome back</h1>
            <p className="auth-subtitle">Sign in to your VideoSaver account</p>
          </div>

          {error && (
            <p className="error">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{error}</span>
            </p>
          )}

          <div className="field">
            <label htmlFor="login-username">Username</label>
            <input
              id="login-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your username"
              autoComplete="username"
              required
              autoFocus
            />
          </div>

          <PasswordInput
            id="login-password"
            label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            autoComplete="current-password"
          />

          <div className="auth-row">
            <Link to="/forgot-password" className="auth-inline-link">
              Forgot password?
            </Link>
          </div>

          <button type="submit" disabled={busy} className="btn-full">
            {busy ? "Signing in…" : "Sign In"}
          </button>

          <p className="auth-switch">
            No account? <Link to="/register">Create one now</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
