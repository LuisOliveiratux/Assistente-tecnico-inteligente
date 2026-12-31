import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import { Activity, ArrowLeft, BookOpenText, MessageSquare, Mic, Search } from "lucide-react";
import { api } from "../lib/api";
import type { Fonte } from "../hooks/types";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./AdminUsuarioConversas.css";

type TeamUser = {
  id: number;
  email: string;
  name: string;
  role: "admin" | "technician";
  active: boolean;
};

type AdminConversation = {
  id: string;
  title: string;
  user_id: number;
  user_name?: string;
  user_email?: string;
  message_count: number;
  origin?: "voice" | "text" | string | null;
  created_at: string;
  updated_at: string;
};

type ConversationMessage = {
  id?: string;
  role: "user" | "assistant" | string;
  content: string;
  origin?: "voice" | "text" | string | null;
  sources?: Fonte[] | null;
  created_at: string;
};

type ConversationDetail = {
  id: string;
  title: string;
  origin?: "voice" | "text" | string | null;
  created_at?: string;
  updated_at?: string;
  messages: ConversationMessage[];
};

type OriginFilter = "Todas" | "Por voz" | "Por texto";
const originFilters: OriginFilter[] = ["Todas", "Por voz", "Por texto"];

const isVoice = (origin?: string | null) =>
  typeof origin === "string" && /voz|voice|audio/i.test(origin);

const formatDateTime = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const errorText = (error: unknown) =>
  axios.isAxiosError(error) && typeof error.response?.data?.detail === "string"
    ? error.response.data.detail
    : "Não foi possível carregar as conversas do usuário.";

export default function AdminUsuarioConversas() {
  const { id } = useParams<{ id: string }>();
  const userId = Number(id);
  const [usuario, setUsuario] = useState<TeamUser | null>(null);
  const [conversas, setConversas] = useState<AdminConversation[]>([]);
  const [busca, setBusca] = useState("");
  const [filtroOrigem, setFiltroOrigem] = useState<OriginFilter>("Todas");
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<ConversationDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let active = true;
    if (!Number.isFinite(userId) || userId <= 0) {
      setErro("Identificador de usuário inválido.");
      setLoadingList(false);
      return;
    }
    api
      .get<{ items: TeamUser[] }>("/admin/users")
      .then(({ data }) => {
        if (!active) return;
        const found = (data.items ?? []).find((item) => item.id === userId) ?? null;
        setUsuario(found);
      })
      .catch(() => {
        if (active) setUsuario(null);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!Number.isFinite(userId) || userId <= 0) return;
    let active = true;
    setLoadingList(true);
    setErro("");
    const timer = window.setTimeout(() => {
      api
        .get<{ items: AdminConversation[] }>("/admin/conversations", {
          params: {
            user_id: userId,
            ...(busca.trim() ? { search: busca.trim() } : {}),
          },
        })
        .then(({ data }) => {
          if (!active) return;
          const items = data.items ?? [];
          setConversas(items);
          setSelecionadaId((current) =>
            current && items.some((item) => item.id === current)
              ? current
              : items[0]?.id ?? null,
          );
        })
        .catch((error) => {
          if (active) setErro(errorText(error));
        })
        .finally(() => {
          if (active) setLoadingList(false);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [userId, busca]);

  useEffect(() => {
    if (!selecionadaId) {
      setDetalhe(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    api
      .get<ConversationDetail>(`/conversations/${selecionadaId}`)
      .then(({ data }) => {
        if (active) setDetalhe(data);
      })
      .catch((error) => {
        if (active) {
          setDetalhe(null);
          setErro(errorText(error));
        }
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selecionadaId]);

  const filtradas = useMemo(() => {
    if (filtroOrigem === "Todas") return conversas;
    return conversas.filter((item) =>
      filtroOrigem === "Por voz" ? isVoice(item.origin) : !isVoice(item.origin),
    );
  }, [conversas, filtroOrigem]);

  const nome = usuario?.name ?? (conversas[0]?.user_name || `Usuário #${id}`);

  const fontesConsultadas = useMemo(() => {
    if (!detalhe?.messages) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const msg of detalhe.messages) {
      for (const source of msg.sources ?? []) {
        const raw = source.metadados?.source?.split(/[\\/]/).pop() ?? "";
        const page = source.metadados?.page != null ? ` · p. ${source.metadados.page + 1}` : "";
        const label = `${raw || "Manual técnico"}${page}`;
        if (!seen.has(label)) {
          seen.add(label);
          list.push(label);
        }
      }
    }
    return list;
  }, [detalhe]);

  const conversaAtivaResumo = conversas.find((item) => item.id === selecionadaId) ?? null;

  return (
    <div className="home">
      <Aside />
      <main className="content-home tux-home tux-uconv-page">
        <Header mobileTitle={`Conversas · ${nome}`} />
        <div className="tux-uconv-mobile-bar">
          <Link className="tux-uconv-mobile-back" to="/admin" aria-label="Voltar para usuários">
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <strong className="tux-uconv-mobile-title">Conversas · {nome}</strong>
          <Link
            className="tux-uconv-mobile-act-btn"
            to={`/administracao/usuarios/${id}/atividade`}
          >
            Atividade
          </Link>
        </div>

        <nav className="tux-uconv-breadcrumb" aria-label="Navegação">
          <Link className="tux-uconv-back" to="/admin">
            <ArrowLeft size={15} aria-hidden="true" />
            Usuários
          </Link>
          <span className="tux-uconv-sep">/</span>
          <span className="tux-uconv-current">Histórico de conversas · {nome}</span>
        </nav>

        <section className="tux-uconv-header">
          <div>
            <h1>Conversas de {nome}</h1>
            <p>Consulte as perguntas, respostas e fontes usadas pelo assistente.</p>
          </div>
          <Link
            className="tux-uconv-activity-btn"
            to={`/administracao/usuarios/${id}/atividade`}
          >
            <Activity size={16} aria-hidden="true" />
            Ver atividade
          </Link>
        </section>

        <section className="tux-uconv-controls">
          <label className="tux-uconv-search">
            <Search size={18} aria-hidden="true" />
            <input
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Buscar por assunto ou CTO..."
            />
          </label>
          <div className="tux-uconv-pills" role="tablist" aria-label="Filtrar por origem">
            {originFilters.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={filtroOrigem === item}
                className={filtroOrigem === item ? "is-active" : ""}
                onClick={() => setFiltroOrigem(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {erro && (
          <p className="tux-error" role="alert">
            {erro}
          </p>
        )}

        <section className="tux-uconv-layout">
          <aside className="tux-card tux-uconv-list-card" aria-label="Lista de conversas">
            <div className="tux-uconv-list-head">
              <h2>
                <span className="tux-uconv-label-desktop">Conversas</span>
                <span className="tux-uconv-label-mobile">Conversas anteriores</span>
              </h2>
              <span>{filtradas.length}</span>
            </div>
            {loadingList ? (
              <p className="tux-uconv-empty">Carregando conversas…</p>
            ) : filtradas.length === 0 ? (
              <p className="tux-uconv-empty">Nenhuma conversa encontrada.</p>
            ) : (
              <ul className="tux-uconv-list">
                {filtradas.map((item) => {
                  const voice = isVoice(item.origin);
                  const active = selecionadaId === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`tux-uconv-item ${active ? "is-active" : ""}`}
                        onClick={() => setSelecionadaId(item.id)}
                      >
                        <span className="tux-uconv-item-icon">
                          {voice ? <Mic size={16} aria-hidden="true" /> : <MessageSquare size={16} aria-hidden="true" />}
                        </span>
                        <span className="tux-uconv-item-body">
                          <strong>{item.title || "Sem título"}</strong>
                          <small>{formatDateTime(item.updated_at || item.created_at)}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <article className="tux-card tux-uconv-detail-card">
            {loadingDetail ? (
              <p className="tux-uconv-empty">Carregando mensagens…</p>
            ) : !detalhe ? (
              <div className="tux-uconv-empty-detail">
                <BookOpenText size={28} aria-hidden="true" />
                <p>Selecione uma conversa à esquerda para visualizar o histórico.</p>
              </div>
            ) : (
              <>
                <header className="tux-uconv-detail-head">
                  <span className={`tux-uconv-origin-badge ${isVoice(detalhe.origin ?? conversaAtivaResumo?.origin) ? "is-voice" : ""}`}>
                    {isVoice(detalhe.origin ?? conversaAtivaResumo?.origin) ? (
                      <>
                        <Mic size={13} aria-hidden="true" />
                        Por voz
                      </>
                    ) : (
                      <>
                        <MessageSquare size={13} aria-hidden="true" />
                        Por texto
                      </>
                    )}
                  </span>
                  <h2>{detalhe.title || conversaAtivaResumo?.title || "Conversa"}</h2>
                  <span className="tux-uconv-detail-meta">
                    <small>{formatDateTime(detalhe.updated_at || detalhe.created_at || conversaAtivaResumo?.updated_at)}</small>
                  </span>
                </header>

                <div className="tux-uconv-messages">
                  {(detalhe.messages ?? []).map((msg, index) => (
                    <div
                      key={msg.id ?? index}
                      className={`tux-uconv-bubble ${msg.role === "user" ? "is-user" : "is-assistant"}`}
                    >
                      <strong>
                        {msg.role === "user" ? (
                          nome
                        ) : (
                          <>
                            <span className="tux-uconv-label-desktop">Assistente Tuxnet</span>
                            <span className="tux-uconv-label-mobile">Orientação do Tuxnet</span>
                          </>
                        )}
                      </strong>
                      <p>{msg.content}</p>
                    </div>
                  ))}
                </div>

                <footer className="tux-uconv-sources">
                  <span className="tux-uconv-sources-label">Fontes consultadas</span>
                  {fontesConsultadas.length > 0 ? (
                    <div className="tux-uconv-sources-list">
                      {fontesConsultadas.map((fonte) => (
                        <span key={fonte} className="tux-uconv-source-pill">
                          {fonte}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <small>Nenhuma fonte registrada nesta conversa.</small>
                  )}
                </footer>
              </>
            )}
          </article>
        </section>
      </main>
    </div>
  );
}