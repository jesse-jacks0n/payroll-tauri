import { create } from "zustand";
import { initializeDatabase, query, execute } from "@/lib/db";

export interface AppUser {
  id: number;
  email: string;
  full_name: string;
  role: string;
}

interface AuthState {
  user: AppUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<string | null>;
  signOut: () => Promise<void>;
  initialize: () => Promise<void>;
}

const SESSION_KEY = "payroll-session";

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,

  initialize: async () => {
    try {
      await initializeDatabase();
    } catch (err) {
      console.error("Failed to initialize database:", err);
    }

    // Restore session from localStorage
    const stored = localStorage.getItem(SESSION_KEY);
    if (stored) {
      try {
        const parsed: AppUser = JSON.parse(stored);
        // Verify user still exists and is active
        const rows = await query<AppUser>(
          "SELECT id, email, full_name, role FROM users WHERE id = $1 AND is_active = 1",
          [parsed.id]
        );
        if (rows.length > 0) {
          set({ user: rows[0], loading: false });
          return;
        }
      } catch {
        localStorage.removeItem(SESSION_KEY);
      }
    }
    set({ user: null, loading: false });
  },

  signIn: async (email: string, password: string) => {
    try {
      const rows = await query<AppUser & { password: string }>(
        "SELECT id, email, full_name, role, password FROM users WHERE email = $1 AND is_active = 1",
        [email.toLowerCase().trim()]
      );

      if (rows.length === 0) {
        return "Invalid email or password";
      }

      const found = rows[0];
      if (found.password !== password) {
        return "Invalid email or password";
      }

      const user: AppUser = {
        id: found.id,
        email: found.email,
        full_name: found.full_name,
        role: found.role,
      };

      localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      set({ user, loading: false });
      return null;
    } catch (err) {
      console.error("Sign-in error:", err);
      return "An unexpected error occurred";
    }
  },

  signUp: async (email: string, password: string, fullName: string) => {
    try {
      const existing = await query<{ cnt: number }>(
        "SELECT COUNT(*) as cnt FROM users WHERE email = $1",
        [email.toLowerCase().trim()]
      );
      if (existing[0].cnt > 0) {
        return "An account with this email already exists";
      }

      const result = await execute(
        "INSERT INTO users (email, password, full_name, role) VALUES ($1, $2, $3, $4)",
        [email.toLowerCase().trim(), password, fullName, "operator"]
      );

      const user: AppUser = {
        id: result.lastInsertId,
        email: email.toLowerCase().trim(),
        full_name: fullName,
        role: "operator",
      };

      localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      set({ user, loading: false });
      return null;
    } catch (err) {
      console.error("Sign-up error:", err);
      return "An unexpected error occurred";
    }
  },

  signOut: async () => {
    localStorage.removeItem(SESSION_KEY);
    set({ user: null });
  },
}));
