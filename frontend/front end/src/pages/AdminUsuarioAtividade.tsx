import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Info, MessageSquare, User } from "lucide-react";
import { api } from "../lib/api";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./AdminUsuarioAtividade.css";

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
  message_count: number;
  created_at: string;
  updated_at: string;
};

type FilterTab = "Todas" | "Rede FTTH" | "Manuais" | "Sessões";

type ActivityRow = {
  id: string;
  category: Exclude<FilterTab, "Todas">;
  at: string;
  action: string;
  target: string;
  device: string;
};

const filterTabs: FilterTab[] = ["Todas", "Rede FTTH", "Manuais", "Sessões"];

const errorText = (error: unknown) =>
  axios.isAxiosError(error) && typeof error.response?.data?.detail === "string"
    ? error.response.data.detail
    : "Não foi possível carregar os dados de atividade do usuário.";

export default function AdminUsuarioAtividade() {
  const { id } = useParams<{ id: string }>();
  const userId = Number(id);
  const [usuario, setUsuario] = useState<TeamUser | null>(null);
  const [conversas, setConversas] = useState<AdminConversation[]>([]);
  const [filtro, setFiltro] = useState<FilterTab>("Todas");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setErro("");
      try {
        const [usersRes, convsRes] = await Promise.all([
          api.get<{ items: TeamUser[] }>("/admin/users"),
          api.get<{ items: AdminConversation[] }>("/admin/conversations", {
            params: { user_id: userId },
          }),
        ]);
        if (!active) return;
        const found = (usersRes.data.items ?? []).find((item) => item.id === userId) ?? null;
        setUsuario(found);
        setConversas(convsRes.data.items ?? []);
      } catch (error) {
        if (active) setErro(errorText(error));
      } finally {
        if (active) setLoading(false);
      }
    }
    if (Number.isFinite(userId) && userId > 0) {
      void load();
    } else {
      setErro("Identificador de usuário inválido.");
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [userId]);

  const ultimoAcesso = useMemo(() => {
    if (!conversas.length) return "—";
    const latest = conversas
      .map((item) => item.updated_at || item.created_at)
      .filter(Boolean)
      .sort()
      .pop();
    return latest
      ? new Date(latest).toLocaleString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";
  }, [conversas]);

  const rows = useMemo<ActivityRow[]>(() => {
    // Enquanto o backend não expõe log de auditoria completo, exibimos somente eventos reais de conversa.
    return [];
  }, []);

  const filteredRows = useMemo(
    () => (filtro === "Todas" ? rows : rows.filter((row) => row.category === filtro)),
    [rows, filtro],
  );
  const groupedMobileRows = useMemo(() => {
    const groups = new Map<string, ActivityRow[]>();
    for (const row of filteredRows) {
      const day = row.at.split(/[\s,]+/)[0] || "Eventos";
      const list = groups.get(day) ?? [];
      list.push(row);
      groups.set(day, list);
    }
    return Array.from(groups.entries());
  }, [filteredRows]);
  return (
    <div className="home">
      <Aside />
      <main className="content-home tux-home tux-activity-page">
        <Header mobileTitle="Atividade" />
        <div className="tux-admin-sub-mobile-bar">
          <Link className="tux-admin-sub-mobile-back" to="/admin" aria-label="Voltar para usuários">
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <strong className="tux-admin-sub-mobile-title">Atividade</strong>
          {usuario && (
            <span className={usuario.active ? "tux-activity-badge is-active" : "tux-activity-badge is-inactive"}>
              {usuario.active ? "Ativo" : "Inativo"}
            </span>
          )}
        </div>

        <nav className="tux-activity-breadcrumb" aria-label="Navegação">
          <Link className="tux-activity-back" to="/admin">
            <ArrowLeft size={15} aria-hidden="true" />
            Usuários
          </Link>
          <span className="tux-activity-sep">/</span>
          <span className="tux-activity-current">Atividade do usuário</span>
        </nav>

        {erro && (
          <p className="tux-error" role="alert">
            {erro}
          </p>
        )}

        <section className="tux-card tux-activity-user-card">
          <div className="tux-activity-user-info">
            <span className="tux-activity-avatar">
              <User size={22} aria-hidden="true" />
            </span>
            <div className="tux-activity-user-meta">
              <div className="tux-activity-user-title">
                <h1>{usuario?.name ?? (loading ? "Carregando…" : `Usuário #${id}`)}</h1>
                {usuario && (
                  <span className={usuario.active ? "tux-activity-badge is-active" : "tux-activity-badge is-inactive"}>
                    {usuario.active ? "Ativo" : "Inativo"}
                  </span>
                )}
              </div>
              <p>
                {usuario
                  ? `${usuario.email} · Perfil: ${usuario.role === "admin" ? "Administrador" : "Técnico · consulta"}`
                  : "Dados da conta indisponíveis"}
              </p>
            </div>
          </div>
          <Link
            className="tux-activity-primary-btn"
            to={`/administracao/usuarios/${id}/conversas`}
          >
            <MessageSquare size={16} aria-hidden="true" />
            <span className="tux-act-label-desktop">Ver histórico de conversas</span>
            <span className="tux-act-label-mobile">Conversas</span>
          </Link>
        </section>

        <section className="tux-activity-kpi-grid" aria-label="Indicadores de uso">
          <article className="tux-card tux-activity-kpi">
            <span>Consultas no assistente</span>
            <strong>{loading ? "…" : conversas.length}</strong>
          </article>
          <article className="tux-card tux-activity-kpi">
            <span>Elementos FTTH consultados</span>
            <strong>—</strong>
          </article>
          <article className="tux-card tux-activity-kpi">
            <span>Manuais acessados</span>
            <strong>—</strong>
          </article>
          <article className="tux-card tux-activity-kpi">
            <span>Último acesso</span>
            <strong className="is-date">{loading ? "…" : ultimoAcesso}</strong>
          </article>
        </section>

        <section className="tux-card tux-activity-table-card">
          <div className="tux-activity-toolbar">
            <div className="tux-activity-pills" role="tablist" aria-label="Filtrar eventos">
              {filterTabs.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={filtro === tab}
                  className={filtro === tab ? "is-active" : ""}
                  onClick={() => setFiltro(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>
            <span className="tux-activity-period">Últimos 7 dias</span>
          </div>

          <div className="tux-activity-notice" role="note">
            <Info size={16} aria-hidden="true" />
            <span>
              Os eventos detalhados de Rede FTTH, Manuais e Sessões ainda não estão rastreados no backend. A contagem de consultas no assistente é carregada em tempo real.
            </span>
          </div>

          <div className="tux-table-scroll">
            <table className="tux-activity-table">
              <thead>
                <tr>
                  <th>Data e hora</th>
                  <th>Ação</th>
                  <th>Alvo / Detalhe</th>
                  <th>Dispositivo</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.at}</td>
                    <td><strong>{row.action}</strong></td>
                    <td>{row.target}</td>
                    <td>{row.device}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="tux-activity-mobile-list">
              {groupedMobileRows.map(([day, items]) => (
                <div key={day} className="tux-activity-mobile-group">
                  <span className="tux-activity-mobile-date">{day}</span>
                  {items.map((row) => (
                    <article key={row.id} className="tux-activity-mobile-item">
                      <div className="tux-activity-mobile-item-head">
                        <strong>{row.action}</strong>
                        <small>{row.at}</small>
                      </div>
                      <p>{row.target}</p>
                      <span className="tux-activity-mobile-device">{row.device}</span>
                    </article>
                  ))}
                </div>
              ))}
            </div>
            {!filteredRows.length && (
              <p className="tux-activity-empty">
                Nenhum evento de auditoria registrado ainda para o filtro selecionado.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}