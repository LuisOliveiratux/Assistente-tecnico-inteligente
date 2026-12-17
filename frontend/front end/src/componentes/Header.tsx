import { FiWifi, FiWifiOff } from "react-icons/fi";
import { GoPerson } from "react-icons/go";
import './Header.css'
import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
export default function Header() {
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
            <span className="tux-pill" data-status={status} role="status">
                {status === "disponivel" ? <FiWifi /> : <FiWifiOff />}
                {{ verificando: "Verificando API", disponivel: "Assistente disponível", indisponivel: "Assistente indisponível" }[status]}
            </span>
            <button className="tux-pill tux-profile" type="button" title="Sair da conta" onClick={() => { logout(); navigate('/login'); }}>
                <GoPerson /> {user?.name?.split(" ")[0] || "Técnico"} · {user?.role === "admin" ? "Admin" : "Técnico"} <span>Sair</span>
            </button>
        </header>
    )
}
