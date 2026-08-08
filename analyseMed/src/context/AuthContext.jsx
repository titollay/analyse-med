import { createContext, useContext, useState, useEffect, useCallback } from "react";
import axios from "axios";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      setUser({ email: "user@example.com" }); // Simple mock user
    }
    setLoading(false);
  }, []);

  const login = useCallback(async (email, password, remember = false) => {
    // Mock login - just set token and user
    localStorage.setItem("token", "mock_token");
    setUser({ email });
    return { access_token: "mock_token", user: { email } };
  }, []);

  const register = useCallback(async (email, password, name) => {
    // Mock register - just set token and user
    localStorage.setItem("token", "mock_token");
    setUser({ email, name });
    return { access_token: "mock_token", user: { email, name } };
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}