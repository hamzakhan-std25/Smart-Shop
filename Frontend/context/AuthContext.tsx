"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { apiFetch } from "@/lib/api";
import { useCart } from "./CartContext";

export interface User {
  id: string;
  full_name: string;
  email: string;
  role: "customer" | "admin";
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (full_name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const { syncCartWithUser, clearCart } = useCart();

  useEffect(() => {
    const loadUser = async () => {
      try {
        const me = await apiFetch<User>("/api/v1/auth/me");
        setUser(me);
        await syncCartWithUser(true);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, [syncCartWithUser]);

  const login = async (email: string, password: string) => {
    const loggedInUser = await apiFetch<User>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setUser(loggedInUser);
    await syncCartWithUser(true);
  };

  const register = async (full_name: string, email: string, password: string) => {
    const createdUser = await apiFetch<User>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ full_name, email, password }),
    });
    setUser(createdUser);
    await syncCartWithUser(true);
  };

  const logout = async () => {
    await apiFetch("/api/v1/auth/logout", { method: "POST" });
    setUser(null);
    clearCart();
    await syncCartWithUser(false);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}