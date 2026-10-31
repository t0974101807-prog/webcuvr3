import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { AUTH_SESSION_EXPIRED_EVENT, clearStoredAuthentication, fetchApi } from "../utils/api";
import { io } from "../utils/socket-client";

export interface CompanySettings {
  companyName: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  slogan: string;
}

export interface AppContextType {
  currentUser: any;
  setCurrentUser: (user: any) => void;
  companySettings: CompanySettings;
  setCompanySettings: (settings: CompanySettings) => void;
  isLoading: boolean;
  refreshUser: () => Promise<void>;
  refreshCompanySettings: () => Promise<void>;
  logout: () => Promise<void>;
}

const defaultCompanySettings: CompanySettings = {
  companyName: "CONG TY LUAT TNHH ANH DUONG LEGAL",
  address: "Tòa nhà Bitexco, 2 Hải Triều, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
  email: "contact@anhduonglaw.vn",
  phone: "1900 6000",
  website: "https://anhduonglaw.vn",
  slogan: "Ánh sáng pháp lý - Niềm tin vững bền"
};

const AppContext = createContext<AppContextType | undefined>(undefined);

const readStoredUser = (): any => {
  try {
    const raw = localStorage.getItem("current_user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const writeStoredUser = (user: any) => {
  try {
    if (user) {
      localStorage.setItem("current_user", JSON.stringify(user));
    } else {
      localStorage.removeItem("current_user");
    }
  } catch (e) {
    console.warn("Failed to persist current user to localStorage", e);
  }
};

const fallbackContextValue: AppContextType = {
  currentUser: null,
  setCurrentUser: () => {},
  companySettings: defaultCompanySettings,
  setCompanySettings: () => {},
  isLoading: false,
  refreshUser: async () => {},
  refreshCompanySettings: async () => {},
  logout: async () => {},
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUserState] = useState<any>(() => readStoredUser());
  const [companySettings, setCompanySettingsState] = useState<CompanySettings>(() => {
    try {
      const saved = localStorage.getItem("company_settings");
      return saved ? JSON.parse(saved) : defaultCompanySettings;
    } catch {
      return defaultCompanySettings;
    }
  });
  const [isLoading, setIsLoading] = useState(true);

  const setCurrentUser = (user: any) => {
    setCurrentUserState(user);
    writeStoredUser(user);
  };

  const setCompanySettings = (settings: CompanySettings) => {
    setCompanySettingsState(settings);
    try {
      localStorage.setItem("company_settings", JSON.stringify(settings));
    } catch (e) {
      console.warn("Failed to persist company settings to localStorage", e);
    }
  };

  const refreshUser = async () => {
    try {
      let token: string | null = null;
      try {
        token = localStorage.getItem("token");
      } catch {
        token = null;
      }

      const cachedUser = readStoredUser();

      if (!token || token === "undefined" || token === "null") {
        clearStoredAuthentication();
        setCurrentUser(null);
        setIsLoading(false);
        return;
      }

      const res = await fetchApi("/api/auth/me");
      if (res?.status === 401) {
        setCurrentUser(null);
        setIsLoading(false);
        return;
      }
      if (res && res.ok) {
        const data = await res.json();
        if (data && data.user) {
          setCurrentUser(data.user);
          setIsLoading(false);
          return;
        }
      }

      const resFallback = await fetchApi("/api/me");
      if (resFallback?.status === 401) {
        setCurrentUser(null);
        setIsLoading(false);
        return;
      }
      if (resFallback && resFallback.ok) {
        const dataFallback = await resFallback.json();
        if (dataFallback && dataFallback.user) {
          setCurrentUser(dataFallback.user);
          setIsLoading(false);
          return;
        }
      }

      if (cachedUser) {
        setCurrentUser(cachedUser);
      } else {
        setCurrentUser(null);
      }
    } catch (err) {
      console.warn("Failed to fetch user:", err);
      const cachedUser = readStoredUser();
      if (cachedUser) {
        setCurrentUser(cachedUser);
      } else {
        setCurrentUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const refreshCompanySettings = async () => {
    // Optionally fetch from database endpoint if ever implemented on server.
    // Otherwise keep using local state.
  };

  const logout = async () => {
    try {
      await fetchApi("/api/auth/logout", { method: "POST" });
    } catch (e) {
      console.warn("Logout request failed:", e);
    }
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("current_user");
    } catch (e) {}
    setCurrentUser(null);
    window.location.href = "/";
  };

  useEffect(() => {
    const handleExpiredSession = () => setCurrentUser(null);
    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, handleExpiredSession);
    return () => window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, handleExpiredSession);
  }, []);

  useEffect(() => {
    refreshUser();
  }, []);

  useEffect(() => {
    const socket = io();
    const handleFirestoreUpdate = (update: { table?: string; action?: string }) => {
      if (update?.table) {
        window.dispatchEvent(new CustomEvent("firestore-data-updated", { detail: update }));
      }
    };
    socket.on("firestore_data_updated", handleFirestoreUpdate);

    return () => {
      socket.off("firestore_data_updated", handleFirestoreUpdate);
      socket.disconnect();
    };
  }, []);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        companySettings,
        setCompanySettings,
        isLoading,
        refreshUser,
        refreshCompanySettings,
        logout
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  return context ?? fallbackContextValue;
}
