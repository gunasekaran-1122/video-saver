import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import PasswordInput from "../components/PasswordInput";
import PasswordStrength from "../components/PasswordStrength";
import Brand from "../components/Brand";
import { extractApiError } from "../api/errors";
import { isStrongPassword, isValidEmail } from "../utils/password";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const pageRef = useRef(null);
  const cardRef = useRef(null);

  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirm_password: "",
  });
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!photo) {
      setPhotoPreview("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(photo);
    setPhotoPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);

  // The register page is locked to the viewport. If validation messages make
  // the card taller than the available space, scale it down slightly so every
  // field and message stays visible without introducing a scrollbar.
  useLayoutEffect(() => {
    const page = pageRef.current;
    const card = cardRef.current;
    if (!page || !card) return undefined;

    const fit = () => {
      card.style.zoom = "1";
      const styles = window.getComputedStyle(page);
      const available =
        page.clientHeight -
        (parseFloat(styles.paddingTop) || 0) -
        (parseFloat(styles.paddingBottom) || 0);
      const naturalHeight = card.getBoundingClientRect().height;
      if (available > 0 && naturalHeight > available) {
        card.style.zoom = String(Math.max(0.5, available / naturalHeight));
      } else {
        card.style.zoom = "";
      }
    };

    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [fieldErrors, error, photo]);

  function update(field) {
    return (e) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    };
  }

  function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file for your profile photo.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Profile photo must be 5 MB or smaller.");
      return;
    }
    setError("");
    setPhoto(file);
  }

  function validate() {
    const errors = {};
    const username = form.username.trim();
    if (!username) errors.username = "Username is required.";
    else if (username.length < 3) errors.username = "Username must be at least 3 characters.";

    if (!isValidEmail(form.email)) errors.email = "Enter a valid email address.";
    if (!isStrongPassword(form.password)) {
      errors.password = "Password is not strong enough yet — aim for Very Strong.";
    }
    if (!form.confirm_password) {
      errors.confirm_password = "Please confirm your password.";
    } else if (form.password !== form.confirm_password) {
      errors.confirm_password = "Passwords do not match.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!validate()) return;

    setBusy(true);
    try {
      const payload = new FormData();
      payload.append("username", form.username.trim());
      payload.append("email", form.email.trim());
      payload.append("password", form.password);
      payload.append("confirm_password", form.confirm_password);
      if (photo) payload.append("profile_photo", photo);

      await register(payload);
      navigate("/verify-otp", { state: { email: form.email.trim() } });
    } catch (err) {
      setError(extractApiError(err, "Registration failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page auth-page-rich auth-page-fit" ref={pageRef}>
      <div className="auth-top-bar">
        <Brand to="/" className="auth-brand-link" />
        <div className="auth-top-actions">
          <Link to="/" className="auth-back-home" aria-label="Back to Home">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span className="auth-back-label">Back to Home</span>
          </Link>
          <ThemeToggle showLabel />
        </div>
      </div>

      <div className="auth-layout">
        <aside className="auth-aside">
          <span className="auth-aside-eyebrow">Join VideoSaver</span>
          <h2>Save your favourite videos in one beautiful library.</h2>
          <p>
            Download from YouTube, Instagram and more in HD or MP3 — fast, secure and always
            organised.
          </p>
          <ul className="auth-benefits">
            <li>
              <span className="auth-benefit-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m13 2-9 12h7l-1 8 9-12h-7z" />
                </svg>
              </span>
              Fast HD downloads
            </li>
            <li>
              <span className="auth-benefit-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </span>
              Secure accounts with email verification
            </li>
            <li>
              <span className="auth-benefit-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </span>
              Complete download history
            </li>
          </ul>
        </aside>

        <form className="auth-card register-card" onSubmit={handleSubmit} noValidate ref={cardRef}>
          <div className="auth-header">
            <Brand to={null} compact showText={false} />
            <h1>Create your account</h1>
            <p className="auth-subtitle">Start saving videos in just a few seconds</p>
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

          <div className="auth-field-row">
            <div className="field">
              <label htmlFor="register-username">Username</label>
              <input
                id="register-username"
                value={form.username}
                onChange={update("username")}
                placeholder="Choose a username"
                autoComplete="username"
                autoFocus
                className={fieldErrors.username ? "input-error" : ""}
              />
              {fieldErrors.username && <span className="field-error">{fieldErrors.username}</span>}
            </div>

            <div className="field">
              <label htmlFor="register-email">Gmail / Email address</label>
              <input
                id="register-email"
                type="email"
                value={form.email}
                onChange={update("email")}
                placeholder="name@gmail.com"
                autoComplete="email"
                className={fieldErrors.email ? "input-error" : ""}
              />
              {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
            </div>
          </div>

          <div className="auth-field-row">
            <PasswordInput
              id="register-password"
              label="Password"
              value={form.password}
              onChange={update("password")}
              placeholder="Strong password"
              autoComplete="new-password"
              error={fieldErrors.password}
            />

            <PasswordInput
              id="register-confirm"
              label="Confirm password"
              value={form.confirm_password}
              onChange={update("confirm_password")}
              placeholder="Repeat password"
              autoComplete="new-password"
              error={fieldErrors.confirm_password}
            />
          </div>

          <PasswordStrength password={form.password} showCriteria />

          <div className="photo-field">
            <div className="photo-preview">
              {photoPreview ? (
                <img src={photoPreview} alt="Profile preview" />
              ) : (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              )}
            </div>
            <div className="photo-copy">
              <span className="photo-label">Profile photo (optional)</span>
              <span className="photo-hint">JPG, PNG, WEBP or GIF · up to 5 MB</span>
              <div className="photo-actions">
                <button type="button" className="btn-soft" onClick={() => fileInputRef.current?.click()}>
                  {photo ? "Change photo" : "Upload photo"}
                </button>
                {photo && (
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => {
                      setPhoto(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handlePhotoChange}
              className="sr-only"
              aria-label="Profile photo"
            />
          </div>

          <button type="submit" disabled={busy} className="btn-full">
            {busy ? "Creating account…" : "Create account"}
          </button>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
