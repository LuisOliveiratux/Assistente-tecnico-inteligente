import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Eye, EyeOff } from "lucide-react";
import Logo from "../componentes/Logo";
import Mascote from "../assets/MascoteHome.jpg";
import { useAuth } from "../auth/AuthContext";
import "./Login.css";

const heroPhotos = [
    { src: "/images/campo-1.jpg", alt: "Técnico inspecionando CTO em campo" },
    { src: "/images/campo-2.jpg", alt: "Distribuidor óptico com fibras organizadas" },
    { src: "/images/campo-3.jpg", alt: "Operação de rede FTTH" },
];

export default function Login() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [missingPhotos, setMissingPhotos] = useState<Record<number, boolean>>({});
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

    const visiblePhotos = heroPhotos.filter((_, idx) => !missingPhotos[idx]);

    return <main className="tux-login">
        <section className="tux-login-brand">
            <Logo size={54} />
            <div className="tux-login-brand-copy">
                <span className="tux-login-hero-eyebrow">ASSISTENTE DE CAMPO</span>
                <h1>Seu assistente técnico de redes FTTH</h1>
                <p>Manuais, orientações e informações da rede em um só lugar.</p>
            </div>
            <div className="tux-login-gallery" aria-label="Cenas da operação FTTH">
                {visiblePhotos.length > 0 ? (
                    visiblePhotos.map((photo, idx) => (
                        <img
                            key={photo.src}
                            src={photo.src}
                            alt={photo.alt}
                            onError={() => setMissingPhotos(prev => ({ ...prev, [idx]: true }))}
                        />
                    ))
                ) : (
                    <img className="tux-login-fallback" src={Mascote} alt="Mascote Tuxnet" />
                )}
            </div>
            <div className="tux-login-hero-foot">
                <span>01—03</span> DO CAMPO À REDE
            </div>
         </section>
        <section className="tux-login-panel">
            <form className="tux-login-form" onSubmit={submit}>
                <span className="tux-login-eyebrow">ÁREA DA EQUIPE</span>
                <h2>Bem-vindo de volta</h2>
                <p>Entre com a conta criada pelo administrador.</p>
                <label htmlFor="login-email">E-mail</label>
                <input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    placeholder="Seu e-mail corporativo"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                />
                <label htmlFor="login-password">Senha</label>
                <div className="tux-login-password">
                    <input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="Digite sua senha"
                        required
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                    />
                    <button
                        type="button"
                        className="tux-login-eye"
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                        onClick={() => setShowPassword(value => !value)}
                    >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>
                {error && <p className="tux-error" role="alert">{error}</p>}
                <button className="tux-primary" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
                <small>O acesso é individual. Solicite a criação da sua conta ao administrador.</small>
            </form>
        </section>
    </main>;
}
