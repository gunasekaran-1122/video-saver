import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import client from "../api/client";
import ThemeToggle from "../components/ThemeToggle";
import Brand from "../components/Brand";

export default function VerifyOtp() {
  const { verifyOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || "");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (code.length !== 6) {
      setError("Enter the full 6-digit code.");
      return;
    }
    setBusy(true);
    try {
      await verifyOtp(email, code);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Invalid or expired code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setError("");
    setNotice("");
    try {
      await client.post("/auth/resend-otp/", { email });
      setNotice("If that account exists, a new code has been sent.");
    } catch {
      setError("Could not resend code right now.");
    }
  }

  return (
    <div className="auth-page">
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
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-header">
          <div className="brand-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <h1>Verify email</h1>
          <p className="auth-subtitle">Enter the 6-digit verification code sent to your inbox</p>
        </div>

        {error && (
          <p className="error">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            <span>{error}</span>
          </p>
        )}
        {notice && (
          <p className="notice">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            <span>{notice}</span>
          </p>
        )}

        <label>Email address</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

        <label htmlFor="otp-code">6-digit code</label>
        <input
          id="otp-code"
          className="otp-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          maxLength={6}
          placeholder="123456"
          required
          autoFocus
        />

        <button type="submit" disabled={busy} style={{ width: "100%", marginTop: "1.25rem" }}>
          {busy ? "Verifying…" : "Verify Email"}
        </button>

        <div style={{ textAlign: "center", marginTop: "1rem" }}>
          <button type="button" className="btn-link" onClick={handleResend} style={{ fontSize: "0.88rem" }}>
            Didn't receive the code? Resend
          </button>
        </div>

        <p className="auth-switch">
          Already verified? <Link to="/login">Back to log in</Link>
        </p>
      </form>
    </div>
  );
}
