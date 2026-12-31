import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { Activity, BookOpen, MessageSquare } from "lucide-react";
import { api } from "../lib/api";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./Administracao.css";

type TeamUser = {
  id: number;
  email: string;
  name: string;
  role: "admin" | "technician";
  active: boolean;
};
type EventRow = {
  id: number;
  message_text: string;
  event_type: string;
  asset_name: string | null;
  signal_dbm: number | null;
  received_at: string;
  parse_status: string;
};
type NetworkPoint = {
  city_code: string;
  name: string;
  longitude: number;
  latitude: number;
  kind: "cto" | "box";
};

type BoxOption = {
  id: number;
  city_code: string;
  name: string;
  fusion_description?: string | null;
};
type AdminConversation = {
  id: string;
  title: string;
  user_id: number;
  user_name: string;
  user_email: string;
  message_count: number;
  created_at: string;
  updated_at: string;
  first_question_preview?: string | null;
};
type ConversationMessage = {
  id?: string;
  role: string;
  content: string;
  created_at: string;
};
type ConversationDetail = {
  id: string;
  title: string;
  messages: ConversationMessage[];
};
const initialPoint: NetworkPoint = {
  city_code: "FSA",
  name: "",
  longitude: -38.966,
  latitude: -12.246,
  kind: "box",
};
const errorText = (error: unknown) =>
  axios.isAxiosError(error) && typeof error.response?.data?.detail === "string"
    ? error.response.data.detail
    : "Não foi possível concluir a operação.";

export default function Administracao() {
  const [aba, setAba] = useState<"rede" | "usuarios" | "telegram" | "pesquisas">("rede");
  const [usuarios, setUsuarios] = useState<TeamUser[]>([]);
  const [eventos, setEventos] = useState<EventRow[]>([]);
  const [ponto, setPonto] = useState(initialPoint);
  const [cto, setCto] = useState("");
  const [feeder, setFeeder] = useState("");
  const [fibra, setFibra] = useState("");
  const [splitter, setSplitter] = useState("");
  const [clientes, setClientes] = useState("");
  const [zabbixItem, setZabbixItem] = useState("");
  const [descricaoCaixa, setDescricaoCaixa] = useState("");
  const [boxId, setBoxId] = useState("");
  const [boxSearch, setBoxSearch] = useState("");
  const [boxOptions, setBoxOptions] = useState<BoxOption[]>([]);
  const [fusion, setFusion] = useState({
    incoming_cable: "",
    incoming_fiber_number: "",
    outgoing_cable: "",
    outgoing_fiber_number: "",
    loss_db: "",
    description: "",
  });
  const [novoUsuario, setNovoUsuario] = useState({
    name: "",
    email: "",
    password: "",
    role: "technician" as TeamUser["role"],
  });
  const [alert, setAlert] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [conversas, setConversas] = useState<AdminConversation[]>([]);
  const [filtroUsuario, setFiltroUsuario] = useState("");
  const [buscaConversa, setBuscaConversa] = useState("");
  const [conversaSelecionada, setConversaSelecionada] = useState<ConversationDetail | null>(null);

  const load = useCallback(async () => {
    try {
      const [users, telegram] = await Promise.all([
        api.get<{ items: TeamUser[] }>("/admin/users"),
        api
          .get<{ items: EventRow[] }>("/integrations/telegram/events")
          .catch(() => ({ data: { items: [] } })),
      ]);
      setUsuarios(users.data.items);
      setEventos(telegram.data.items);
    } catch (error) {
      setFailure(errorText(error));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (aba !== "rede") return;
    let active = true;
    const handle = window.setTimeout(() => {
      api
        .get<{ items: BoxOption[] }>("/network/boxes", {
          params: boxSearch.trim() ? { search: boxSearch.trim() } : undefined,
        })
        .then(({ data }) => {
          if (active) setBoxOptions(data.items ?? []);
        })
        .catch(() => {
          if (active) setBoxOptions([]);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [aba, boxSearch]);

  useEffect(() => {
    if (aba !== "pesquisas") return;
    let active = true;
    const handle = window.setTimeout(() => {
      api
        .get<{ items: AdminConversation[] }>("/admin/conversations", {
          params: {
            ...(filtroUsuario ? { user_id: Number(filtroUsuario) } : {}),
            ...(buscaConversa.trim() ? { search: buscaConversa.trim() } : {}),
          },
        })
        .then(({ data }) => {
          if (active) setConversas(data.items ?? []);
        })
        .catch((error) => {
          if (active) setFailure(errorText(error));
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [aba, filtroUsuario, buscaConversa]);

  async function run(operation: () => Promise<unknown>, done: string) {
    setBusy(true);
    setFailure("");
    setAlert("");
    try {
      await operation();
      setAlert(done);
      await load();
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function openConversation(id: string) {
    setFailure("");
    try {
      const { data } = await api.get<ConversationDetail>(`/conversations/${id}`);
      setConversaSelecionada(data);
    } catch (error) {
      setFailure(errorText(error));
    }
  }
  
  async function addPoint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(
      () =>
        api.post("/network/assets/manual", ponto, {
          params: { kind: ponto.kind },
        }),
      `${ponto.kind === "cto" ? "CTO" : "Caixa"} ${ponto.name} salva no mapa.`,
    );
    setPonto((current) => ({ ...current, name: "" }));
  }
  async function saveCto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(
      () =>
        api.put(`/network/ctos/${encodeURIComponent(cto)}`, {
          feeder_cable: feeder || null,
          feeder_fiber_number: fibra ? Number(fibra) : null,
          splitter_type: splitter || null,
          customer_count: clientes === "" ? null : Number(clientes),
          zabbix_item_id: zabbixItem || null,
        }),
      `Dados de ${cto} atualizados.`,
    );
  }
  async function saveBox(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(
      () =>
        api.put(`/network/boxes/${Number(boxId)}`, {
          fusion_description: descricaoCaixa,
        }),
      "Descrição das fusões atualizada.",
    );
  }
  async function addFusion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(
      () =>
        api.post(`/network/boxes/${Number(boxId)}/fusions`, {
          incoming_cable: fusion.incoming_cable,
          incoming_fiber_number: Number(fusion.incoming_fiber_number),
          outgoing_cable: fusion.outgoing_cable,
          outgoing_fiber_number: Number(fusion.outgoing_fiber_number),
          loss_db: fusion.loss_db ? Number(fusion.loss_db) : null,
          description: fusion.description || null,
        }),
      "Fusão estruturada salva para rastrear a rota da fibra.",
    );
    setFusion({
      incoming_cable: "",
      incoming_fiber_number: "",
      outgoing_cable: "",
      outgoing_fiber_number: "",
      loss_db: "",
      description: "",
    });
  }
  async function addUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(
      () => api.post("/admin/users", novoUsuario),
      "Conta criada. Compartilhe as credenciais com o usuário por um canal seguro.",
    );
    setNovoUsuario({ name: "", email: "", password: "", role: "technician" });
  }

  return (
    <div className="home">
      <Aside />
      <main className="content-home tux-home">
        <Header mobileTitle="Administração" />
        <section className="tux-admin-heading">
          <div>
            <span className="tux-admin-kicker">ÁREA RESTRITA · ADMIN</span>
            <h1>Administração</h1>
            <p>Gerencie acessos, documentos e atualizações da rede FTTH.</p>
          </div>
          <Link className="tux-admin-accent-btn" to="/manuais">
            <BookOpen size={17} aria-hidden="true" />
            Gerenciar documentação
          </Link>
        </section>
        <div
          className="tux-admin-tabs"
          role="tablist"
          aria-label="Seções administrativas"
        >
          <button
            role="tab"
            aria-selected={aba === "rede"}
            onClick={() => setAba("rede")}
          >
            <span className="tux-tab-label-desktop">Rede e localizações</span>
            <span className="tux-tab-label-mobile">Rede</span>
          </button>
          <button
            role="tab"
            aria-selected={aba === "usuarios"}
            onClick={() => setAba("usuarios")}
          >
            Usuários
          </button>
          <button
            role="tab"
            aria-selected={aba === "telegram"}
            onClick={() => setAba("telegram")}
          >
            Alertas Telegram
          </button>
          <button
            role="tab"
            aria-selected={aba === "pesquisas"}
            onClick={() => setAba("pesquisas")}
          >
            Pesquisas dos usuários
          </button>
        </div>
        {alert && (
          <p className="tux-success" role="status">
            {alert}
          </p>
        )}
        {failure && (
          <p className="tux-error" role="alert">
            {failure}
          </p>
        )}
        {aba === "rede" && (
          <div className="tux-admin-grid">
            <section className="tux-card">
              <h2>Adicionar CTO ou caixa</h2>
              <p>
                Informe coordenadas em longitude e latitude (EPSG:4326). Nomes
                podem seguir FSA_R01_CT01, FSA_EM01 ou identificações
                excepcionais.
              </p>
              <form className="tux-admin-form" onSubmit={addPoint}>
                <label>
                  Tipo
                  <select
                    value={ponto.kind}
                    onChange={(e) =>
                      setPonto({
                        ...ponto,
                        kind: e.target.value as NetworkPoint["kind"],
                      })
                    }
                  >
                    <option value="box">Caixa / CEO / emenda</option>
                    <option value="cto">CTO</option>
                  </select>
                </label>
                <label>
                  Código da cidade
                  <input
                    required
                    value={ponto.city_code}
                    onChange={(e) =>
                      setPonto({
                        ...ponto,
                        city_code: e.target.value.toUpperCase(),
                      })
                    }
                  />
                </label>
                <label>
                  Identificação
                  <input
                    required
                    value={ponto.name}
                    placeholder="FSA_R01_CT01"
                    onChange={(e) =>
                      setPonto({ ...ponto, name: e.target.value })
                    }
                  />
                </label>
                <label>
                  Longitude
                  <input
                    required
                    type="number"
                    step="any"
                    value={ponto.longitude}
                    onChange={(e) =>
                      setPonto({ ...ponto, longitude: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Latitude
                  <input
                    required
                    type="number"
                    step="any"
                    value={ponto.latitude}
                    onChange={(e) =>
                      setPonto({ ...ponto, latitude: Number(e.target.value) })
                    }
                  />
                </label>
                <button className="tux-primary" disabled={busy}>
                  Salvar ponto no PostGIS
                </button>
              </form>
            </section>
            <section className="tux-card">
              <h2>Dados da CTO</h2>
              <p>
                Cadastre a fibra alimentadora, splitter e quantidade de
                clientes. O sinal é atualizado pelo alerta Zabbix recebido via
                Telegram.
              </p>
              <form className="tux-admin-form" onSubmit={saveCto}>
                <label>
                  Nome exato da CTO
                  <input
                    required
                    value={cto}
                    placeholder="FSA_R01_CT01"
                    onChange={(e) => setCto(e.target.value)}
                  />
                </label>
                <label>
                  Cabo alimentador
                  <input
                    value={feeder}
                    placeholder="Nome do cabo no inventário"
                    onChange={(e) => setFeeder(e.target.value)}
                  />
                </label>
                <label>
                  Número da fibra
                  <input
                    type="number"
                    min="1"
                    value={fibra}
                    onChange={(e) => setFibra(e.target.value)}
                  />
                </label>
                <label>
                  Splitter
                  <select
                    value={splitter}
                    onChange={(e) => setSplitter(e.target.value)}
                  >
                    <option value="">Selecione</option>
                    <option>1x4</option>
                    <option>1x8</option>
                    <option>1x16</option>
                    <option>1x32</option>
                    <option>Outro</option>
                  </select>
                </label>
                <label>
                  Clientes
                  <input
                    type="number"
                    min="0"
                    value={clientes}
                    onChange={(e) => setClientes(e.target.value)}
                  />
                </label>
                <label>
                  Identificador do item Zabbix
                  <input
                    value={zabbixItem}
                    onChange={(e) => setZabbixItem(e.target.value)}
                    placeholder="Opcional"
                  />
                </label>
                <button className="tux-primary" disabled={!cto || busy}>
                  Salvar configuração da CTO
                </button>
              </form>
            </section>
            <section className="tux-card">
              <h2>Descrição das fusões da caixa</h2>
              <p>
                Registre quais cabos entram e saem, as fibras correspondentes e
                o destino. Isso mantém o caminho rastreável em rompimentos e
                OTDR.
              </p>
              <form className="tux-admin-form" onSubmit={saveBox}>
                <label>
                  Buscar caixa (ID ou nome)
                  <input
                    value={boxSearch}
                    placeholder="Digite o nome ou ID da caixa"
                    onChange={(e) => setBoxSearch(e.target.value)}
                  />
                </label>
                <label>
                  Caixa selecionada
                  <select
                    required
                    value={boxId}
                    onChange={(e) => setBoxId(e.target.value)}
                  >
                    <option value="">Selecione uma caixa</option>
                    {boxOptions.map((item) => (
                      <option key={item.id} value={String(item.id)}>
                        {item.id} - {item.name} ({item.city_code})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Descrição da rota e das fusões
                  <textarea
                    rows={5}
                    required
                    value={descricaoCaixa}
                    placeholder="Cabo de entrada → fibra 2 amarela; fusão na fibra 2 do cabo ...; saída para ..."
                    onChange={(e) => setDescricaoCaixa(e.target.value)}
                  />
                </label>
                <button className="tux-primary" disabled={busy}>
                  Salvar rastreabilidade
                </button>
              </form>
            </section>
            <section className="tux-card">
              <h2>Adicionar fusão estruturada</h2>
              <p>
                Use o ID da caixa mostrado na tela Rede FTTH. Cabos e números de
                fibra precisam existir na planilha de inventário.
              </p>
              <form className="tux-admin-form" onSubmit={addFusion}>
                <label>
                  Buscar caixa (ID ou nome)
                  <input
                    value={boxSearch}
                    placeholder="Digite o nome ou ID da caixa"
                    onChange={(e) => setBoxSearch(e.target.value)}
                  />
                </label>
                <label>
                  Caixa selecionada
                  <select
                    required
                    value={boxId}
                    onChange={(e) => setBoxId(e.target.value)}
                  >
                    <option value="">Selecione uma caixa</option>
                    {boxOptions.map((item) => (
                      <option key={item.id} value={String(item.id)}>
                        {item.id} - {item.name} ({item.city_code})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Cabo de entrada
                  <input
                    required
                    value={fusion.incoming_cable}
                    onChange={(e) =>
                      setFusion({ ...fusion, incoming_cable: e.target.value })
                    }
                  />
                </label>
                <label>
                  Fibra de entrada
                  <input
                    required
                    type="number"
                    min="1"
                    value={fusion.incoming_fiber_number}
                    onChange={(e) =>
                      setFusion({
                        ...fusion,
                        incoming_fiber_number: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Cabo de saída
                  <input
                    required
                    value={fusion.outgoing_cable}
                    onChange={(e) =>
                      setFusion({ ...fusion, outgoing_cable: e.target.value })
                    }
                  />
                </label>
                <label>
                  Fibra de saída
                  <input
                    required
                    type="number"
                    min="1"
                    value={fusion.outgoing_fiber_number}
                    onChange={(e) =>
                      setFusion({
                        ...fusion,
                        outgoing_fiber_number: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Perda medida (dB)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={fusion.loss_db}
                    onChange={(e) =>
                      setFusion({ ...fusion, loss_db: e.target.value })
                    }
                  />
                </label>
                <label>
                  Observação
                  <input
                    value={fusion.description}
                    onChange={(e) =>
                      setFusion({ ...fusion, description: e.target.value })
                    }
                  />
                </label>
                <button className="tux-primary" disabled={busy}>
                  Salvar fusão
                </button>
              </form>
            </section>
            <section className="tux-card">
              <h2>Importação em lote</h2>
              <p>
                Importe o KML da rede e a planilha de cabos, fibras, fusões e
                vínculos de CTO. O arquivo é processado e guardado localmente.
              </p>
              <div className="tux-admin-actions">
                <a className="tux-primary" href="/rede">
                  Abrir inventário da rede
                </a>
                <small>
                  A atualização de duas caixas após um rompimento pode ser feita
                  pela importação ou pelo formulário acima.
                </small>
              </div>
            </section>
          </div>
        )}
        {aba === "usuarios" && (
          <div className="tux-admin-grid tux-admin-users">
            <section className="tux-card tux-admin-user-form-card">
              <h2>Criar acesso</h2>
              <p>
                As contas são individuais. A senha inicial deve ter pelo menos
                12 caracteres.
              </p>
              <form className="tux-admin-form tux-admin-user-form" onSubmit={addUser}>
                <label>
                  Nome
                  <input
                    required
                    value={novoUsuario.name}
                    onChange={(e) =>
                      setNovoUsuario({ ...novoUsuario, name: e.target.value })
                    }
                  />
                </label>
                <label>
                  E-mail
                  <input
                    required
                    type="email"
                    value={novoUsuario.email}
                    onChange={(e) =>
                      setNovoUsuario({ ...novoUsuario, email: e.target.value })
                    }
                  />
                </label>
                <label>
                  Senha temporária
                  <input
                    required
                    minLength={12}
                    type="password"
                    value={novoUsuario.password}
                    onChange={(e) =>
                      setNovoUsuario({
                        ...novoUsuario,
                        password: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Perfil
                  <select
                    value={novoUsuario.role}
                    onChange={(e) =>
                      setNovoUsuario({
                        ...novoUsuario,
                        role: e.target.value as TeamUser["role"],
                      })
                    }
                  >
                    <option value="technician">Técnico · consulta</option>
                    <option value="admin">Administrador · edição</option>
                  </select>
                </label>
                <button className="tux-admin-accent-btn tux-admin-submit-full" disabled={busy}>
                  Criar conta
                </button>
              </form>
            </section>
            <section className="tux-card tux-admin-accounts-card">
              <div className="tux-row tux-admin-accounts-head">
                <h2>Contas cadastradas</h2>
                <span className="tux-admin-count-badge">
                  {usuarios.length} {usuarios.length === 1 ? "conta" : "contas"}
                </span>
              </div>
              <div className="tux-team-list">
                {usuarios.map((item) => (
                  <article key={item.id} className="tux-team-row">
                    <div className="tux-team-identity">
                      <strong>{item.name}</strong>
                      <small>
                        {item.email} ·{" "}
                        {item.role === "admin" ? "Administrador" : "Técnico"}
                      </small>
                    </div>
                    <span
                      className={item.active ? "tux-active" : "tux-inactive"}
                    >
                      {item.active ? "Ativo" : "Inativo"}
                    </span>
                    <div className="tux-team-actions">
                      <Link
                        className="tux-team-action-btn"
                        to={`/administracao/usuarios/${item.id}/atividade`}
                      >
                        <Activity size={14} aria-hidden="true" />
                        <span className="tux-tab-label-desktop">Ver atividade</span>
                        <span className="tux-tab-label-mobile">Atividade</span>
                      </Link>
                      <Link
                        className="tux-team-action-btn"
                        to={`/administracao/usuarios/${item.id}/conversas`}
                      >
                        <MessageSquare size={14} aria-hidden="true" />
                        <span className="tux-tab-label-desktop">Ver conversas</span>
                        <span className="tux-tab-label-mobile">Conversas</span>
                      </Link>
                      <button
                        type="button"
                        className="tux-team-action-btn"
                        onClick={() =>
                          void run(
                            () =>
                              api.patch(`/admin/users/${item.id}/active`, null, {
                                params: { active: !item.active },
                              }),
                            item.active
                              ? "Conta desativada."
                              : "Conta reativada.",
                          )
                        }
                      >
                        {item.active ? "Desativar" : "Reativar"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}
        {aba === "telegram" && (
          <section className="tux-card tux-telegram-panel">
            <div className="tux-row">
              <div>
                <h2>Mensagens recebidas do grupo</h2>
                <p>
                  Eventos reconhecidos, sinal associado a CTOs e alertas ainda
                  sem vínculo.
                </p>
              </div>
              <button className="tux-secondary" onClick={() => void load()}>
                Atualizar
              </button>
            </div>
            <div className="tux-telegram-note">
              <strong>Próximo passo da integração</strong>
              <p>
                Adicione um bot ao grupo e configure token, ID do grupo e
                segredo no ambiente do backend. Para mensagens comuns, o bot
                precisa ser administrador ou estar com o modo de privacidade
                desligado. Se o Zabbix envia alertas por outro bot, habilite
                também a comunicação entre bots no BotFather. As palavras de
                filtro ficam no .env; o parser guarda alertas desconhecidos para
                revisão e não inventa relações.
              </p>
            </div>
            {eventos.length ? (
              <div className="tux-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Recebido</th>
                      <th>Tipo</th>
                      <th>CTO</th>
                      <th>Sinal</th>
                      <th>Mensagem</th>
                      <th>Leitura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eventos.map((event) => (
                      <tr key={event.id}>
                        <td>
                          {new Date(event.received_at).toLocaleString("pt-BR")}
                        </td>
                        <td>{event.event_type}</td>
                        <td>{event.asset_name || "—"}</td>
                        <td>
                          {event.signal_dbm == null
                            ? "—"
                            : `${event.signal_dbm} dBm`}
                        </td>
                        <td>{event.message_text}</td>
                        <td>
                          {event.parse_status === "matched"
                            ? "Associado"
                            : "Revisar"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="tux-empty">
                Ainda não chegaram mensagens. Os alertas passam a aparecer
                depois de configurar o bot no grupo.
              </p>
            )}
          </section>
        )}
        {aba === "pesquisas" && (
          <section className="tux-card tux-telegram-panel">
            <div className="tux-row">
              <div>
                <h2>Pesquisas dos usuários</h2>
                <p>Consulte as conversas registradas pelos técnicos no assistente.</p>
              </div>
            </div>
            <div className="tux-admin-form">
              <label>
                Usuário
                <select
                  value={filtroUsuario}
                  onChange={(e) => setFiltroUsuario(e.target.value)}
                >
                  <option value="">Todos os usuários</option>
                  {usuarios.map((u) => (
                    <option key={u.id} value={String(u.id)}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Buscar por título ou pergunta
                <input
                  value={buscaConversa}
                  placeholder="Filtrar conversas..."
                  onChange={(e) => setBuscaConversa(e.target.value)}
                />
              </label>
            </div>
            {conversas.length ? (
              <div className="tux-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Usuário</th>
                      <th>Título/Pergunta</th>
                      <th>Mensagens</th>
                      <th>Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conversas.map((conv) => (
                      <tr
                        key={conv.id}
                        style={{ cursor: "pointer" }}
                        onClick={() => void openConversation(conv.id)}
                      >
                        <td>{conv.user_name} ({conv.user_email})</td>
                        <td>{conv.first_question_preview || conv.title}</td>
                        <td>{conv.message_count}</td>
                        <td>{new Date(conv.updated_at || conv.created_at).toLocaleString("pt-BR")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="tux-empty">Nenhuma pesquisa encontrada.</p>
            )}
            {conversaSelecionada && (
              <div className="tux-card" style={{ marginTop: "1rem" }}>
                <div className="tux-row">
                  <h3>{conversaSelecionada.title}</h3>
                  <button
                    type="button"
                    className="tux-secondary"
                    onClick={() => setConversaSelecionada(null)}
                  >
                    Fechar
                  </button>
                </div>
                {conversaSelecionada.messages.map((msg, idx) => (
                  <article key={msg.id ?? idx} style={{ marginTop: "0.75rem" }}>
                    <strong>
                      {msg.role === "user" ? "Usuário" : "Assistente"} ·{" "}
                      {new Date(msg.created_at).toLocaleString("pt-BR")}
                    </strong>
                    <p>{msg.content}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
