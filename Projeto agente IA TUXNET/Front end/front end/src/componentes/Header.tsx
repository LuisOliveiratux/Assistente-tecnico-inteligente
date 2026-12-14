import { FiWifi, FiWifiOff } from "react-icons/fi";
import { GoPerson } from "react-icons/go";
import './Header.css'
import { useRef, useState } from "react";
import axios from "axios";

const api = axios.create({
    baseURL: (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "") + "/api/assistente",
    timeout: 180_000,
});
export default function Header() {
    const [status, setStatus] = useState<"verificando" | "disponivel" | "indisponivel">("verificando");
    const controller = new AbortController();
    const sessao = useRef<AbortController | null>(null);
    sessao.current = controller;
    async function verificar() {
        try {
            const { data } = await api.get<{ pronto: boolean }>("/status", {
                signal: controller.signal, timeout: 4000,
            });
            if (!controller.signal.aborted) setStatus(data.pronto ? "disponivel" : "indisponivel");
        } catch {
            if (!controller.signal.aborted) setStatus("indisponivel");
        }
    }
    void verificar();
    return (
        <header className="header-home">
            <span className="tux-pill" data-status={status} role="status">
                {status === "disponivel" ? <FiWifi /> : <FiWifiOff />}
                {{ verificando: "Verificando API", disponivel: "Assistente disponível", indisponivel: "Assistente indisponível" }[status]}
            </span>
            <span className="tux-pill tux-profile"><GoPerson /> Técnico FTTH</span>
        </header>
    )
}