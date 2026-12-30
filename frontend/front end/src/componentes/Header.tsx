import { FiWifi, FiWifiOff } from "react-icons/fi";
import { GoPerson } from "react-icons/go";
import { Menu } from "lucide-react";
import type { ReactNode } from "react";
import './Header.css'
import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";


type HeaderProps = {
    mobileTitle?: string;
    mobileAction?: ReactNode;
};

export default function Header({ mobileTitle = "Tuxnet", mobileAction }: HeaderProps = {}) {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [status, setStatus] = useState<"verificando" | "disponivel" | "indisponivel">("verificando");
    
    useEffect(() => {
        const controller = new AbortController();
        async function verificar() {
            try {
                const { data } = await api.get<{ pronto: boolean }>("/assistente/status", {
                    signal: controller.signal, timeout: 4000,
                });
                if (!controller.signal.aborted) setStatus(data.pronto ? "disponivel" : "indisponivel");
            } catch {
                if (!controller.signal.aborted) setStatus("indisponivel");
            }
        }
        void verificar();
        const timer = window.setInterval(verificar, 15_000);
        return () => {
            controller.abort();
            window.clearInterval(timer);
        };
    }, []);
    
    return (
        <header className="header-home">
            <div className="tux-mobile-topbar-left">
                <button
                    type="button"
                    className="tux-mobile-menu-btn"
                    aria-label="Abrir menu"
                    onClick={() => window.dispatchEvent(new CustomEvent("tux:toggle-drawer"))}
                >
                    <Menu size={22} aria-hidden="true" />
                </button>
                <span className="tux-mobile-brand">{mobileTitle}</span>
            </div>
            <span className="tux-pill tux-header-status" data-status={status} role="status">
                {status === "disponivel" ? <FiWifi /> : <FiWifiOff />}
                {{ verificando: "Verificando API", disponivel: "Assistente disponível", indisponivel: "Assistente indisponível" }[status]}
            </span>
            <button className="tux-pill tux-profile" type="button" title="Sair da conta" onClick={() => { logout(); navigate('/login'); }}>
                <GoPerson /> {user?.name?.split(" ")[0] || "Técnico"} · {user?.role === "admin" ? "Admin" : "Técnico"} <span className="tux-profile-logout">Sair</span>
            </button>
            <div className="tux-mobile-topbar-right">
                {mobileAction ?? (
                    <button
                        type="button"
                        className="tux-mobile-avatar-btn"
                        aria-label="Sair da conta"
                        title="Sair da conta"
                        onClick={() => { logout(); navigate('/login'); }}
                    >
                        <GoPerson size={18} aria-hidden="true" />
                    </button>
                )}
            </div>
        </header>
    )
}
