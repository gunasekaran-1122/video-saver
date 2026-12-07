import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext";
import { extractApiError } from "../api/errors";
import { isValidEmail } from "../utils/password";

function Avatar({ src, username, size = "lg" }) {
  const initial = username ? username.charAt(0).toUpperCase() : "U";
  return (
    <div className={`profile-avatar profile-avatar-${size}`}>
      {src ? <img src={src} alt={`${username || "User"} profile`} /> : <span>{initial}</span>}
    </div>
  );
}

export default function Profile() {
  const { refreshMe, logout } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ username: "", email: "", first_name: "", last_name: "" });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [verifyCode, setVerifyCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState("");
  const [verifyError, setVerifyError] = useState("");

  async function load() {
    try {
      const { data: me } = await client.get("/me/");
      setData(me);
      setForm({
        username: me.username || "",
        email: me.email || "",
        first_name: me.first_name || "",
        last_name: me.last_name || "",
      });
    } catch (err) {
      setError(extractApiError(err, "Could not load your profile."));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(avatarFile);
    setAvatarPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [avatarFile]);

  function startEditing() {
    setForm({
      username: data.username || "",
      email: data.email || "",
      first_name: data.first_name || "",
      last_name: data.last_name || "",
    });
    setAvatarFile(null);
    setFieldErrors({});
    setNotice("");
    setError("");
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setAvatarFile(null);
    setFieldErrors({});
    setError("");
  }

  function update(field) {
    return (e) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    };
  }

  function handleAvatarChange(e) {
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
    setAvatarFile(file);
  }

  function validate() {
    const errors = {};
    if (!form.username.trim()) errors.username = "Username is required.";
    if (!isValidEmail(form.email)) errors.email = "Enter a valid email address.";
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSave(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = new FormData();
      payload.append("username", form.username.trim());
      payload.append("email", form.email.trim());
      payload.append("first_name", form.first_name);
      payload.append("last_name", form.last_name);
      if (avatarFile) payload.append("avatar", avatarFile);

      const { data: updated } = await client.patch("/me/", payload);
      setData(updated);
      setEditing(false);
      setAvatarFile(null);
      setNotice(updated.detail || "Profile updated successfully.");
      if (updated.email_verification_required) {
        setVerifyNotice("Enter the 6-digit code sent to your new email address to verify it.");
      }
      await refreshMe();
    } catch (err) {
      setError(extractApiError(err, "Could not update your profile."));
    } finally {
      setSaving(false);
    }
  }

  async function handleVerifyEmail(e) {
    e.preventDefault();
    setVerifyError("");
    setVerifyNotice("");
    if (!/^\d{6}$/.test(verifyCode.trim())) {
      setVerifyError("Enter the 6-digit code from your email.");
      return;
    }
    setVerifying(true);
    try {
      const { data: result } = await client.post("/me/email/verify/", { code: verifyCode.trim() });
      setData((prev) => (prev ? { ...prev, email_verified: true } : prev));
      setVerifyCode("");
      setVerifyNotice(result.detail || "Email address verified.");
      await refreshMe();
    } catch (err) {
      setVerifyError(extractApiError(err, "Could not verify this code."));
    } finally {
      setVerifying(false);
    }
  }

  async function handleResendEmailCode() {
    setVerifyError("");
    setVerifyNotice("");
    try {
      const { data: result } = await client.post("/me/email/resend/");
      setVerifyNotice(result.detail || "A new verification code has been sent.");
    } catch (err) {
      setVerifyError(extractApiError(err, "Could not resend the verification code."));
    }
  }

  async function handleDeleteAccount() {
    if (!confirm("Deactivate your account? You'll be logged out and won't be able to log back in.")) return;
    try {
      await client.post("/me/delete/");
      await logout();
      navigate("/login");
    } catch {
      setError("Could not deactivate your account. Please try again.");
    }
  }

  if (!data) {
    return error ? (
      <p className="error">{error}</p>
    ) : (
      <p className="page-loading">Loading profile…</p>
    );
  }

  const shownAvatar = avatarPreview || data.avatar_url;

  return (
    <div className="profile-page">
      <h1>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span>Account Profile</span>
      </h1>

      {notice && (
        <p className="notice">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          <span>{notice}</span>
        </p>
      )}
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

      <div className="card profile-hero">
        <Avatar src={shownAvatar} username={data.username} />
        <div className="profile-hero-copy">
          <div className="profile-name-row">
            <h2>{data.username}</h2>
            <span className={`pill ${data.account_status === "Active" ? "pill-completed" : "pill-failed"}`}>
              {data.account_status}
            </span>
          </div>
          <div className="profile-email-row">
            <span>{data.email}</span>
            <span className={`email-badge ${data.email_verified ? "verified" : "pending"}`}>
              {data.email_verified ? "Verified" : "Email not verified"}
            </span>
          </div>
          <p className="muted">Member since {new Date(data.created_at).toLocaleDateString()}</p>
        </div>
        <button type="button" className="btn-soft profile-edit-btn" onClick={startEditing}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
          </svg>
          Edit Profile
        </button>
      </div>

      {!data.email_verified && (
        <div className="card email-verify-card">
          <div className="email-verify-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </svg>
          </div>
          <div className="email-verify-body">
            <h3>Verify your email address</h3>
            <p className="muted">
              We sent a 6-digit code to <strong>{data.email}</strong>. Enter it below to confirm the
              change.
            </p>
            {verifyError && <p className="field-error">{verifyError}</p>}
            {verifyNotice && <p className="notice compact-notice">{verifyNotice}</p>}
            <form className="email-verify-form" onSubmit={handleVerifyEmail}>
              <input
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                inputMode="numeric"
                maxLength={6}
                aria-label="Email verification code"
              />
              <button type="submit" disabled={verifying}>
                {verifying ? "Verifying…" : "Verify email"}
              </button>
              <button type="button" className="btn-link" onClick={handleResendEmailCode}>
                Resend code
              </button>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <form className="card edit-profile-card" onSubmit={handleSave}>
          <div className="edit-profile-header">
            <div>
              <h2>Edit profile</h2>
              <p className="muted">Update your photo, display name and account email.</p>
            </div>
            <button type="button" className="btn-link" onClick={cancelEditing}>
              Cancel
            </button>
          </div>

          <div className="edit-photo-row">
            <Avatar src={avatarPreview || data.avatar_url} username={form.username || data.username} size="md" />
            <div>
              <span className="photo-label">Profile photo</span>
              <span className="photo-hint">JPG, PNG, WEBP or GIF · up to 5 MB</span>
              <div className="photo-actions">
                <button type="button" className="btn-soft" onClick={() => fileInputRef.current?.click()}>
                  {avatarFile ? "Change photo" : "Upload new photo"}
                </button>
                {avatarFile && (
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => {
                      setAvatarFile(null);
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
              onChange={handleAvatarChange}
              className="sr-only"
              aria-label="New profile photo"
            />
          </div>

          <div className="edit-grid">
            <div className="field">
              <label htmlFor="profile-username">Username</label>
              <input
                id="profile-username"
                value={form.username}
                onChange={update("username")}
                placeholder="Your display name"
                className={fieldErrors.username ? "input-error" : ""}
              />
              {fieldErrors.username && <span className="field-error">{fieldErrors.username}</span>}
            </div>

            <div className="field">
              <label htmlFor="profile-email">Email address</label>
              <input
                id="profile-email"
                type="email"
                value={form.email}
                onChange={update("email")}
                placeholder="name@example.com"
                className={fieldErrors.email ? "input-error" : ""}
              />
              {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
            </div>

            <div className="field">
              <label htmlFor="profile-first-name">First name</label>
              <input
                id="profile-first-name"
                value={form.first_name}
                onChange={update("first_name")}
                placeholder="e.g. John"
              />
            </div>

            <div className="field">
              <label htmlFor="profile-last-name">Last name</label>
              <input
                id="profile-last-name"
                value={form.last_name}
                onChange={update("last_name")}
                placeholder="e.g. Doe"
              />
            </div>
          </div>

          <p className="form-hint">
            Changing your email address requires a new verification code, sent to the new address.
          </p>

          <div className="edit-actions">
            <button type="button" className="btn-ghost" onClick={cancelEditing} disabled={saving}>
              Cancel
            </button>
            <button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      )}

      <div className="card">
        <h2 className="card-title">Account information</h2>
        <dl className="detail-list">
          <dt>Username</dt>
          <dd>{data.username}</dd>
          <dt>Email address</dt>
          <dd>
            {data.email}{" "}
            <span className={`email-badge ${data.email_verified ? "verified" : "pending"}`}>
              {data.email_verified ? "Verified" : "Pending"}
            </span>
          </dd>
          <dt>Date joined</dt>
          <dd>{new Date(data.created_at).toLocaleDateString()}</dd>
          <dt>Account status</dt>
          <dd>{data.account_status}</dd>
          <dt>Total downloads</dt>
          <dd className="accent-text">{data.total_downloads}</dd>
        </dl>
      </div>

      <div className="card danger-zone">
        <div className="danger-title">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" strokeWidth="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <h2>Danger zone</h2>
        </div>
        <p className="muted">
          Deactivating your account will immediately revoke access and sign you out. Your media
          download archive will be quarantined.
        </p>
        <button className="btn-danger" onClick={handleDeleteAccount}>
          Deactivate Account
        </button>
      </div>
    </div>
  );
}
