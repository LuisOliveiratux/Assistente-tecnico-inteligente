import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import Logo from "../componentes/Logo";
import Mascote from "../assets/MascoteHome.jpg";
import { useAuth } from "../auth/AuthContext";
import "./Login.css";

export default function Login() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setBusy(true); setError("");
        try { await login(email, password); navigate("/home", { replace: true }); }
        catch (err) {
            const detail = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
            setError(typeof detail === "string" ? detail : "Não foi possível entrar. Confira a API e suas credenciais.");
        } finally { setBusy(false); }
    }
    return <main className="tux-login">
        <section className="tux-login-brand"><Logo size={62}/><h1>Seu assistente técnico de redes FTTH</h1>
            <p>Manuais, orientações e informações da rede em um só lugar.</p>
            <img src={Mascote} alt="Mascote Tuxnet" />
        </section>
        <form className="tux-login-form" onSubmit={submit}>
            <span className="tux-login-eyebrow">ÁREA DA EQUIPE</span><h2>Bem-vindo de volta</h2>
            <p>Entre com a conta criada pelo administrador.</p>
            <label htmlFor="login-email">E-mail</label><input id="login-email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
            <label htmlFor="login-password">Senha</label><input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
            {error && <p className="tux-error" role="alert">{error}</p>}
            <button className="tux-primary" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
            <small>O acesso é individual. Solicite a criação da sua conta ao administrador.</small>
        </form>
    </main>;
}
