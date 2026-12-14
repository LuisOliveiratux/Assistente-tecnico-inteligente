import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import axios from "axios";
import { api } from "../lib/api";

export type AppUser = { id: number; email: string; name: string; role: "admin" | "technician" };
type AuthState = {
    user: AppUser | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    logout: () => void;
};
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AppUser | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!localStorage.getItem("tuxnet-access-token")) { setLoading(false); return; }
        api.get<AppUser>("/auth/me").then(({ data }) => {
            setUser(data); localStorage.setItem("tuxnet-user", JSON.stringify(data));
        }).catch((error: unknown) => {
            if (axios.isAxiosError(error) && error.response?.status === 401) {
                localStorage.removeItem("tuxnet-access-token"); localStorage.removeItem("tuxnet-user");
            } else {
                try { setUser(JSON.parse(localStorage.getItem("tuxnet-user") ?? "null") as AppUser | null); } catch { setUser(null); }
            }
        }).finally(() => setLoading(false));
    }, []);

    const login = useCallback(async (email: string, password: string) => {
        const { data } = await api.post<{ access_token: string; user: AppUser }>("/auth/login", { email, password });
        localStorage.setItem("tuxnet-access-token", data.access_token);
        localStorage.setItem("tuxnet-user", JSON.stringify(data.user));
        setUser(data.user);
    }, []);
    const logout = useCallback(() => {
        localStorage.removeItem("tuxnet-access-token");
        localStorage.removeItem("tuxnet-user");
        setUser(null);
    }, []);
    const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const value = useContext(AuthContext);
    if (!value) throw new Error("useAuth precisa estar dentro de AuthProvider");
    return value;
}
