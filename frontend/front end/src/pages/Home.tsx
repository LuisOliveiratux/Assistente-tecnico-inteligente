import { useEffect, useRef, useState } from "react";
import type { SubmitEventHandler } from "react";
import axios from "axios";
import { GrMicrophone } from "react-icons/gr";
import { PiBookOpen } from "react-icons/pi";
import { FiMessageSquare, FiPaperclip, FiSearch, FiSend, FiStar, FiX, FiZap } from "react-icons/fi";
import { LuNotebookTabs, LuNetwork } from "react-icons/lu";
import Aside from "../componentes/Aside";
import "./Home.css";
import Header from "../componentes/Header";
import { useAuth } from "../auth/AuthContext";
import type { Consulta, Fonte } from "../hooks/types";
import { api } from "../lib/api";
import { Link } from "react-router-dom";
const maxConsultas = 30;

type Resposta = { resposta: string; fontes?: Fonte[]; transcricao?: string; conversation_id?: string };
type ConversationSummary = {
    id: string;
    title: string;
    created_at: string;
    updated_at: string;
    message_count: number;
    last_message_preview?: string | null;
};
 
function lerHistorico(storageKey: string): Consulta[] {
    try {
        const dados: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
        return Array.isArray(dados) ? dados : [];
    } catch {
        return [];
    }
}

function nomeFonte(fonte: Fonte, indice: number) {
    const { source, page } = fonte.metadados;
    const nome = source?.split(/[\\/]/).pop() || `Documento ${indice + 1}`;
    return typeof page === "number" ? `${nome} · p. ${page + 1}` : nome;
}

export default function Home() {
    const { user } = useAuth();
    const storageKey = `tuxnet-consultas-v1:${user?.id ?? "local"}`;
    const [texto, setTexto] = useState("");
    const [fase, setFase] = useState<"livre" | "permissao" | "gravando" | "audio" | "texto">("livre");
    const [,setStatus] = useState<"verificando" | "disponivel" | "indisponivel">("verificando");
    const [erro, setErro] = useState("");
    const [historico, setHistorico] = useState<Consulta[]>(() => lerHistorico(storageKey));
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [selecionada, setSelecionada] = useState<string>();
    const [buscaConversa, setBuscaConversa] = useState("");
    const [soFavoritas, setSoFavoritas] = useState(false);
    const [falhaHistorico, setFalhaHistorico] = useState(false);
    const [railOpen, setRailOpen] = useState(false);
    const entrada = useRef<HTMLTextAreaElement>(null);
    const lista = useRef<HTMLElement>(null);
    const microfone = useRef<{ gravador: MediaRecorder; stream: MediaStream; timer?: number } | null>(null);
    const sessao = useRef<AbortController | null>(null);
    const ocupado = useRef(false);

    useEffect(() => {
        let ativo = true;
        api.get<{ items: ConversationSummary[] }>("/conversations")
            .then(({ data }) => {
                if (!ativo) return;
                const mapped: Consulta[] = data.items.map(item => ({
                    id: item.id,
                    pergunta: item.title,
                    resposta: item.last_message_preview ?? "",
                    fontes: [],
                    data: item.updated_at || item.created_at,
                    origem: "texto",
                    favorita: false,
                }));
                setHistorico(mapped);
            })
            .catch(() => {
                if (ativo) setHistorico(lerHistorico(storageKey));
            });
        return () => { ativo = false; };
    }, [storageKey]);

    useEffect(() => {
        const controller = new AbortController();
        sessao.current = controller;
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
        const intervalo = window.setInterval(verificar, 15_000);

        return () => {
            controller.abort();
            window.clearInterval(intervalo);
            const atual = microfone.current;
            if (atual) {
                window.clearTimeout(atual.timer);
                atual.gravador.onstop = null;
                atual.gravador.onerror = null;
                if (atual.gravador.state !== "inactive") atual.gravador.stop();
                atual.stream.getTracks().forEach(track => track.stop());
                microfone.current = null;
            }
        };
    }, []);

    useEffect(() => {
        try {
            const preferenceKey = `tuxnet-preferences:${user?.id}`;
            const preference = JSON.parse(localStorage.getItem(preferenceKey) ?? "{}");
            if (preference.saveHistory === false) localStorage.removeItem(storageKey);
            else localStorage.setItem(storageKey, JSON.stringify(historico));
            setFalhaHistorico(false);
        } catch {
            setFalhaHistorico(true);
        }
    }, [historico, storageKey, user?.id]);

    async function consultar(origem: Consulta["origem"], pergunta: string, audio?: Blob) {
        const signal = sessao.current?.signal;
        const viaAudio = origem === "voz";
        setFase(viaAudio ? "audio" : "texto");
        setErro("");

        try {
            const formulario = new FormData();
            if (audio) {
                const extensao = audio.type.includes("mp4") ? "mp4" : audio.type.includes("ogg") ? "ogg" : "webm";
                formulario.append("audio", audio, `gravacao.${extensao}`);
            }
            if (viaAudio && conversationId) {
                formulario.append("conversation_id", conversationId);
            }
            const { data } = await api.post<Resposta>(
                viaAudio ? "/assistente/audio" : "/assistente/perguntar",
                viaAudio
                    ? formulario
                    : { pergunta, ...(conversationId ? { conversation_id: conversationId } : {}) },
                { signal },
            );
            if (signal?.aborted) return;
            const nextConversationId = data.conversation_id ?? conversationId ?? crypto.randomUUID();
            if (data.conversation_id) setConversationId(data.conversation_id);
            const consulta: Consulta = {
                id: nextConversationId,
                pergunta: viaAudio ? data.transcricao ?? "" : pergunta,
                resposta: data.resposta,
                fontes: data.fontes ?? [],
                data: new Date().toISOString(),
                origem,
                favorita: false,
            };
            setHistorico(itens => {
                const others = itens.filter(item => item.id !== nextConversationId);
                return [consulta, ...others].slice(0, maxConsultas);
            });
            setSelecionada(consulta.id);
            setStatus("disponivel");
            if (!viaAudio) setTexto("");
        } catch (error) {
            if (signal?.aborted) return;
            const detalhe = axios.isAxiosError(error) ? error.response?.data?.detail : undefined;
            setErro(typeof detalhe === "string" ? detalhe : "Não foi possível concluir a consulta. Verifique se a API está disponível.");
        } finally {
            ocupado.current = false;
            if (!signal?.aborted) setFase("livre");
        }
    }

    const enviarTexto: SubmitEventHandler<HTMLFormElement> = (evento) => {
        evento.preventDefault();
        if (ocupado.current || !texto.trim()) return;
        ocupado.current = true;
        void consultar("texto", texto.trim());
    }

    async function alternarGravacao() {
        const atual = microfone.current;
        if (atual?.gravador.state === "recording") {
            setFase("audio");
            atual.gravador.stop();
            return;
        }
        if (ocupado.current) return;
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
            setErro("O microfone precisa de um navegador compatível e de acesso via HTTPS ou localhost.");
            return;
        }

        ocupado.current = true;
        setFase("permissao");
        setErro("");
        const signal = sessao.current?.signal;
        let stream: MediaStream | undefined;
        try {
            const capturado = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream = capturado;
            if (signal?.aborted) {
                capturado.getTracks().forEach(track => track.stop());
                return;
            }

            const gravador = new MediaRecorder(capturado);
            const partes: Blob[] = [];
            const gravacao: NonNullable<typeof microfone.current> = { gravador, stream: capturado };
            microfone.current = gravacao;

            function liberar() {
                window.clearTimeout(gravacao.timer);
                capturado.getTracks().forEach(track => track.stop());
                microfone.current = null;
            }

            gravador.ondataavailable = ({ data }) => {
                if (data.size) partes.push(data);
            };
            gravador.onerror = () => {
                gravador.onstop = null;
                liberar();
                ocupado.current = false;
                setFase("livre");
                setErro("A gravação foi interrompida. Tente novamente.");
            };
            gravador.onstop = () => {
                liberar();
                if (signal?.aborted) return;
                const audio = new Blob(partes, { type: gravador.mimeType || partes[0]?.type });
                if (audio.size) {
                    void consultar("voz", "", audio);
                } else {
                    ocupado.current = false;
                    setFase("livre");
                    setErro("Nenhum áudio foi capturado. Tente novamente.");
                }
            };

            gravador.start();
            setFase("gravando");
            gravacao.timer = window.setTimeout(() => {
                if (gravador.state === "recording") {
                    setFase("audio");
                    gravador.stop();
                }
            }, 60_000);
        } catch (error) {
            stream?.getTracks().forEach(track => track.stop());
            microfone.current = null;
            ocupado.current = false;
            if (signal?.aborted) return;
            setFase("livre");
            setErro(error instanceof DOMException && error.name === "NotAllowedError"
                ? "Permita o acesso ao microfone ou envie a pergunta por texto."
                : "Não foi possível iniciar a gravação.");
        }
    }

    function sugerir(pergunta: string) {
        setTexto(pergunta);
        entrada.current?.focus();
    }

    function alternarFavorita(id: string) {
        setHistorico(itens => itens.map(item => item.id === id ? { ...item, favorita: !item.favorita } : item));
    }

    const consulta = historico.find(item => item.id === selecionada);
    const termo = buscaConversa.trim().toLocaleLowerCase("pt-BR");
    const consultasFiltradas = historico.filter(item =>
        (!soFavoritas || item.favorita) &&
        (!termo || item.pergunta.toLocaleLowerCase("pt-BR").includes(termo))
    );
    const inicioHoje = new Date();
    inicioHoje.setHours(0, 0, 0, 0);
    const inicioOntem = new Date(inicioHoje);
    inicioOntem.setDate(inicioOntem.getDate() - 1);
    const conversasHoje = consultasFiltradas.filter(item => new Date(item.data).getTime() >= inicioHoje.getTime());
    const conversasOntem = consultasFiltradas.filter(item => {
        const t = new Date(item.data).getTime();
        return t >= inicioOntem.getTime() && t < inicioHoje.getTime();
    });
    const conversasAnteriores = consultasFiltradas.filter(item => new Date(item.data).getTime() < inicioOntem.getTime());
    const mensagemMicrofone = {
        livre: "Toque para iniciar a gravação",
        permissao: "Aguardando permissão do microfone…",
        gravando: "Gravando… toque para parar e enviar",
        audio: "Transcrevendo e consultando os manuais…",
        texto: "Consultando os manuais…",
    }[fase];

    function novaConversa() {
        setConversationId(null);
        setSelecionada(undefined);
        setTexto("");
        setErro("");
        setRailOpen(false);
        entrada.current?.focus();
    }

    function renderItemConversa(item: Consulta) {
        const dt = new Date(item.data);
        const hoje = dt.getTime() >= inicioHoje.getTime();
        const horario = hoje
            ? dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
            : dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
        const ativa = item.id === selecionada;
        return (
            <li key={item.id}>
                <button
                    type="button"
                    className={`tux-rail-item ${ativa ? "is-active" : ""}`}
                    onClick={() => {
                        setSelecionada(item.id);
                        setConversationId(item.id);
                        setRailOpen(false);
                        window.requestAnimationFrame(() => document.getElementById("tux-resposta")?.focus());
                    }}
                >
                    <span className="tux-rail-icon">
                        {item.origem === "voz" ? <GrMicrophone aria-hidden="true" /> : <FiMessageSquare aria-hidden="true" />}
                    </span>
                    <span className="tux-rail-copy">
                        <strong>{item.pergunta}</strong>
                        <small>{horario} · {item.origem === "voz" ? "Voz" : "Texto"}</small>
                    </span>
                </button>
            </li>
        );
    }

    return (
        <div className="home">
            <Aside />
            <main className="content-home tux-home tux-home-shell">
                <Header 
                    mobileAction={
                        <button
                        type="button" className="tux-home-mobile-new" onClick={novaConversa} 
                        >
                        + Nova
                        </button>
                    }
                />
                <div className="tux-home-layout">
                    {railOpen && (
                        <div className="tux-rail-backdrop" aria-hidden="true" onClick={() => setRailOpen(false)} />
                    )}
                    <aside className={`tux-home-rail${railOpen ? " is-open" : ""}`} ref={lista} tabIndex={-1} aria-label="Conversas recentes">
                        <div className="tux-rail-mobile-head">
                            <strong>Tuxnet</strong>
                            <button type="button" className="tux-rail-close" aria-label="Fechar conversas" onClick={() => setRailOpen(false)}>
                                <FiX aria-hidden="true" />
                            </button>
                        </div>
                        <button type="button" className="tux-rail-new" onClick={novaConversa}>
                             Nova conversa
                        </button>
                        <label className="tux-rail-search">
                            <FiSearch aria-hidden="true" />
                            <input
                                value={buscaConversa}
                                onChange={e => setBuscaConversa(e.target.value)}
                                placeholder="Buscar conversas..."
                            />
                        </label>
                        {soFavoritas && (
                            <button type="button" className="tux-link tux-rail-filter-reset" onClick={() => setSoFavoritas(false)}>
                                Mostrando favoritas · limpar
                            </button>
                        )}
                        {falhaHistorico && <p role="status" className="tux-rail-empty">O navegador não conseguiu salvar o histórico.</p>}
                        {consultasFiltradas.length === 0 ? (
                            <p className="tux-rail-empty">
                                {soFavoritas ? "Você ainda não salvou favoritas." : "Suas conversas aparecerão aqui."}
                            </p>
                        ) : (
                            <div className="tux-rail-groups">
                                {conversasHoje.length > 0 && (
                                    <section>
                                        <span className="tux-rail-heading">HOJE</span>
                                        <ul className="tux-rail-list">{conversasHoje.map(renderItemConversa)}</ul>
                                    </section>
                                )}
                                {conversasOntem.length > 0 && (
                                    <section>
                                        <span className="tux-rail-heading">ONTEM</span>
                                        <ul className="tux-rail-list">{conversasOntem.map(renderItemConversa)}</ul>
                                    </section>
                                )}
                                {conversasAnteriores.length > 0 && (
                                    <section>
                                        <span className="tux-rail-heading">ÚLTIMOS 7 DIAS</span>
                                        <ul className="tux-rail-list">{conversasAnteriores.map(renderItemConversa)}</ul>
                                    </section>
                                )}
                            </div>
                            )}
                    </aside>

                    <section className="tux-home-main">
                        <div className="tux-home-hero">
                            <span className="tux-home-badge tux-badge-desktop">
                                <FiZap aria-hidden="true" /> Internet sem dor de cabeça
                            </span>
                            <span className="tux-home-badge tux-badge-mobile">
                                <FiZap aria-hidden="true" /> Assistente disponível
                            </span>
                            <h1 id="tux-titulo" className="tux-hero-title-desktop">
                                Olá, {user?.name || "Técnico"}. Como posso ajudar na rede FTTH hoje?
                            </h1>
                            <h1 className="tux-hero-title-mobile">
                                Olá, {user?.name || "Técnico"}. Como posso ajudar hoje?
                            </h1>
                            <p>
                                Consulte manuais técnicos, diagnostique atenuações ou acesse rapidamente as ferramentas de campo.
                            </p>
                        </div>

                        <form className="tux-home-composer" onSubmit={enviarTexto}>
                            <textarea
                                id="tux-pergunta"
                                ref={entrada}
                                value={texto}
                                onChange={evento => setTexto(evento.target.value)}
                                rows={3}
                                maxLength={4000}
                                placeholder="Pergunte ao Tuxnet..."
                            />
                            <div className="tux-home-composer-bar">
                                <div className="tux-home-composer-actions">
                                    <button
                                        type="button"
                                        className={`tux-composer-pill ${fase === "gravando" ? "is-recording" : ""}`}
                                        onClick={alternarGravacao}
                                        disabled={fase !== "livre" && fase !== "gravando"}
                                        aria-label={fase === "gravando" ? "Parar gravação e enviar" : "Falar por voz"}
                                    >
                                        <GrMicrophone aria-hidden="true" />
                                        {fase === "gravando" ? "Parar gravação" : "Falar por voz"}
                                    </button>
                                    <button
                                        type="button"
                                        className="tux-composer-pill is-muted"
                                        disabled
                                        title="Em breve"
                                    >
                                        <FiPaperclip aria-hidden="true" /> Anexar OS
                                    </button>
                                </div>
                                <button className="tux-primary tux-composer-send" disabled={fase !== "livre" || !texto.trim()}>
                                    <span className="tux-send-label">Enviar</span> <FiSend aria-hidden="true" />
                                </button>
                                
                            </div>

                            </form>

                        {fase !== "livre" && (
                            <p className="tux-home-status" role="status">{mensagemMicrofone}</p>
                        )}
                        {erro && <p className="tux-error" role="alert">{erro}</p>}

                        <div aria-live="polite">
                            {consulta && (
                                <article className="tux-answer" id="tux-resposta" tabIndex={-1}>
                                    <h3>{consulta.origem === "voz" ? "Transcrição" : "Pergunta"}</h3>
                                    <p>{consulta.pergunta}</p>
                                    <h3>Resposta do assistente</h3>
                                    <p>{consulta.resposta}</p>
                                    {consulta.fontes.length > 0 && (
                                        <details key={consulta.id}>
                                            <summary>Fontes consultadas ({consulta.fontes.length})</summary>
                                            <ul>{consulta.fontes.map((fonte, i) => (
                                                <li key={i}><strong>{nomeFonte(fonte, i)}</strong><p>{fonte.conteudo}</p></li>
                                            ))}</ul>
                                        </details>
                                    )}
                                    <button type="button" className="tux-link" onClick={() => alternarFavorita(consulta.id)}>
                                        <FiStar /> {consulta.favorita ? "Remover dos favoritos" : "Salvar nos favoritos"}
                                    </button>
                                </article>
                            )}
                        </div>

                        <section className="tux-home-quick" aria-labelledby="tux-acesso">
                            <div className="tux-row">
                                <h2 id="tux-acesso">Acesso rápido</h2>
                                <span className="tux-home-quick-sub">Atalhos da operação FTTH</span>
                            </div>
                        <div className="tux-quick-grid">
                                <Link className="tux-quick-card" to="/manuais">
                                    <span className="tux-quick-icon"><PiBookOpen /></span>
                                    <strong>Manuais técnicos</strong>
                                    <small>Documentos da rede FTTH</small>
                                </Link>
                                <Link className="tux-quick-card" to="/rede">
                                    <span className="tux-quick-icon"><LuNetwork /></span>
                                    <strong>Rede FTTH</strong>
                                    <small>Subpastas e CTOs por cidade</small>
                                </Link>
                                <button
                                    type="button"
                                    className="tux-quick-card"
                                    onClick={() => sugerir("Qual é o procedimento para registrar um rompimento de fibra na OS?")}
                                >
                                    <span className="tux-quick-icon"><LuNotebookTabs /></span>
                                    <strong>Procedimentos</strong>
                                    <small>Consulta sobre rompimentos</small>
                                </button>
                                <button
                                    type="button"
                                    className="tux-quick-card"
                                    onClick={() => {
                                        setSoFavoritas(true);
                                        setRailOpen(true);
                                        lista.current?.focus();
                                    }}
                                >
                                    <span className="tux-quick-icon"><FiStar /></span>
                                    <strong>Favoritos</strong>
                                    <small>Reabra consultas salvas</small>
                                </button>
                            </div>
                        </section>
                        <section className="tux-home-mobile-recent" aria-label="Conversas recentes">
                                <div className="tux-row">
                                    <h2>Conversas recentes</h2>
                                    <div className="tux-mobile-recent-actions">
                                        <button type="button" className="tux-link" onClick={() => setRailOpen(true)}>
                                            Abrir lista
                                        </button>
                                        <Link className="tux-link" to="/historico">
                                            Ver todas
                                        </Link>
                                    </div>
                                </div>
                                {consultasFiltradas.length === 0 ? (
                                    <p className="tux-rail-empty">Suas conversas aparecerão aqui.</p>
                                ) : (
                                    <ul className="tux-rail-list">
                                        {consultasFiltradas.slice(0, 4).map(renderItemConversa)}
                                    </ul>
                                )}
                            </section>
                    </section>
                </div>
            </main>
        </div>
    );
}