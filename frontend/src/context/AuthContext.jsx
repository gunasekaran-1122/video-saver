import { createContext, useContext, useEffect, useState, useCallback } from "react";
import client, { clearTokens, getTokens, setTokens } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    const { access } = getTokens();
    if (!access) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await client.get("/me/");
      setUser(data);
      return data;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  useEffect(() => {
    function handleExpired() {
      setUser(null);
      setLoading(false);
    }
    window.addEventListener("videosaver:auth-expired", handleExpired);
    return () => window.removeEventListener("videosaver:auth-expired", handleExpired);
  }, []);

  async function login(username, password) {
    const { data } = await client.post("/auth/login/", { username, password });
    setTokens(data.tokens);
    // The login response now includes the profile, so we can skip the extra
    // /api/me/ round-trip and show the dashboard immediately.
    if (data.user) {
      setUser(data.user);
      setLoading(false);
      return data.user;
    }
    return loadMe();
  }

  async function register(payload) {
    return client.post("/auth/register/", payload);
  }

  async function verifyOtp(email, code) {
    const { data } = await client.post("/auth/verify-otp/", { email, code });
    setTokens(data.tokens);
    await loadMe();
  }

  async function logout() {
    const { refresh } = getTokens();
    try {
      await client.post("/auth/logout/", { refresh });
    } catch {
      // ignore — we clear local tokens regardless
    }
    clearTokens();
    setUser(null);
  }

  const isAdmin = user?.role === "ADMIN";

  return (
    <AuthContext.Provider value={{ user, loading, isAdmin, login, register, verifyOtp, logout, refreshMe: loadMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
