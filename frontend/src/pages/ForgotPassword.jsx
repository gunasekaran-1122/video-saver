import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import client from "../api/client";
import ThemeToggle from "../components/ThemeToggle";
import PasswordInput from "../components/PasswordInput";
import PasswordStrength from "../components/PasswordStrength";
import Brand from "../components/Brand";
import { isStrongPassword } from "../utils/password";

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState("request"); // "request" -> "reset"
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestCode(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await client.post("/auth/forgot-password/", { email });
      setNotice("If that account exists, a reset code has been sent.");
      setStep("reset");
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(e) {
    e.preventDefault();
    setError("");
    if (!isStrongPassword(newPassword)) {
      setError("Your new password is not strong enough yet — aim for Very Strong.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await client.post("/auth/reset-password/", {
        email, code, new_password: newPassword, confirm_password: confirmPassword,
      });
      navigate("/login");
    } catch (err) {
      const data = err.response?.data;
      setError(data ? Object.values(data).flat().join(" ") : "Reset failed.");
    } finally {
      setBusy(false);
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
      <form className="auth-card" onSubmit={step === "request" ? requestCode : resetPassword}>
        <div className="auth-header">
          <div className="brand-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          </div>
          <h1>{step === "request" ? "Reset password" : "Set new password"}</h1>
          <p className="auth-subtitle">
            {step === "request" 
              ? "We'll send you a recovery code to regain access" 
              : "Enter your verification code and new password"}
          </p>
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
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={step === "reset"} placeholder="name@example.com" />

        {step === "reset" && (
          <>
            <label>Reset code</label>
            <input 
              value={code} 
              onChange={(e) => setCode(e.target.value)} 
              maxLength={6} 
              placeholder="123456"
              style={{ letterSpacing: "0.25em", textAlign: "center", fontSize: "1.2rem", fontWeight: 700 }}
              required 
            />
            <PasswordInput
              id="reset-new-password"
              label="New password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Create a strong password"
              autoComplete="new-password"
            />
            <PasswordStrength password={newPassword} />

            <PasswordInput
              id="reset-confirm-password"
              label="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
              autoComplete="new-password"
            />
          </>
        )}

        <button type="submit" disabled={busy} style={{ width: "100%", marginTop: "1.25rem" }}>
          {busy ? "Please wait…" : step === "request" ? "Send Reset Code" : "Update Password"}
        </button>

        <p className="auth-switch">
          <Link to="/login">← Back to log in</Link>
        </p>
      </form>
    </div>
  );
}
