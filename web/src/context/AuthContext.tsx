import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { LoginRequest, RegisterRequest, UserProfileDto } from "@clearnquest/shared-contracts";
import { api, clearStoredTokens, getStoredTokens, saveStoredTokens } from "../api/client";

interface AuthContextValue {
  user: UserProfileDto | null;
  loading: boolean;
  login: (input: LoginRequest) => Promise<UserProfileDto>;
  register: (input: RegisterRequest) => Promise<UserProfileDto>;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfileDto | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredTokens().accessToken));

  const refreshUser = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.me();
      setUser(res.user);
    } catch {
      clearStoredTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (input: LoginRequest) => {
    const res = await api.login(input);
    saveStoredTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (input: RegisterRequest) => {
    const res = await api.register(input);
    saveStoredTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    clearStoredTokens();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

