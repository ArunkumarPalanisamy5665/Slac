"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { User } from "../lib/types";
import { apiClient } from "../lib/api-client";
import { useRouter } from "next/navigation";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const router = useRouter();

  const refreshProfile = useCallback(async () => {
    try {
      const data = await apiClient.getMe();
      if (data) {
        setUser(data);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const getRedirectTarget = () => {
    if (typeof window === "undefined") return "/";
    const params = new URLSearchParams(window.location.search);
    const target = params.get("redirect") || "/";
    // Only allow safe relative in-app paths
    if (!target.startsWith("/") || target.startsWith("//")) return "/";
    return target;
  };

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const loggedInUser = await apiClient.login({ email, password });
      setUser(loggedInUser);
      router.push(getRedirectTarget());
    } finally {
      setLoading(false);
    }
  };

  const register = async (email: string, password: string, displayName: string) => {
    setLoading(true);
    try {
      const newUser = await apiClient.register({ email, password, displayName });
      setUser(newUser);
      router.push(getRedirectTarget());
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await apiClient.logout();
    } catch {
      // ignore
    } finally {
      setUser(null);
      setLoading(false);
      router.push("/login");
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
