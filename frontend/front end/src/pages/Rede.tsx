import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { ArrowLeft, ChevronRight, Folder, Search, X } from "lucide-react";
import { api } from "../lib/api";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./Rede.css";
import { useAuth } from "../auth/AuthContext";

type Geometry = { type: string; coordinates: unknown };
type Cto = {
  name: string;
  city_code: string;
  feeder_cable: string | null;
  feeder_fiber_number: number | null;
  feeder_fiber_color: string | null;
  splitter_type: string | null;
  customer_count: number | null;
  signal_dbm: number | null;
  signal_updated_at: string | null;
  zabbix_item_id: string | null;
  geometry: Geometry;
};
type Box = {
  id: number;
  city_code: string;
  name: string;
  fusion_description: string | null;
  geometry: Geometry;
};
type Fusion = {
  id: number;
  incoming_cable: string;
  incoming_fiber_number: number;
  incoming_color: string | null;
  outgoing_cable: string;
  outgoing_fiber_number: number;
  outgoing_color: string | null;
  loss_db: number | null;
  via_splitter: string | null;
  description: string | null;
};
type FiberPath = {
  hop: number;
  cable_name: string;
  fiber_number: number;
  color: string | null;
  via_box: string | null;
  via_splitter: string | null;
  loss_db: number | null;
  description: string | null;
  cable_length_m: number | null;
};
type CtoPort = {
  splitter: string;
  port: number;
  customer_code: string;
  customer_label: string | null;
};
type CitySummary = { city_code: string; ctos: number; boxes: number };

type SchematicImportItem = {
  id: number;
  filename: string;
  asset_type: string | null;
  asset_name: string | null;
  status: "ok" | "warning" | "error";
  details: {
    counts?: Record<string, number>;
    warnings?: string[];
    error?: string | null;
    city_code?: string | null;
  };
};

type SchematicImportJob = {
  id: string;
  status: "queued" | "processing" | "completed" | "failed";
  total_files: number;
  processed_files: number;
  ok_count: number;
  warning_count: number;
  error_count: number;
  items: SchematicImportItem[];
};

const pageSize = 100;

function coords(geometry: Geometry | undefined) {
  if (!geometry) return "—";
  let value: unknown = geometry.coordinates;
  while (Array.isArray(value) && value.length && Array.isArray(value[0]))
    value = value[0];
  if (
    !Array.isArray(value) ||
    value.length < 2 ||
    typeof value[0] !== "number" ||
    typeof value[1] !== "number"
  )
    return geometry.type;
  return `${value[1].toFixed(6)}, ${value[0].toFixed(6)}`;
}

function descreverFusao(fusion: Fusion) {
  const ponta = (cabo: string, fibra: number, cor: string | null) =>
    `${cabo} · fibra ${fibra} (${cor ?? "cor pendente"})`;
  return [
    `${ponta(fusion.incoming_cable, fusion.incoming_fiber_number, fusion.incoming_color)} → ${ponta(fusion.outgoing_cable, fusion.outgoing_fiber_number, fusion.outgoing_color)}`,
    fusion.via_splitter,
    fusion.loss_db == null ? null : `${fusion.loss_db} dB`,
    fusion.description,
  ]
    .filter(Boolean)
    .join(" · ");
}

function detalheErro(error: unknown) {
  const detail = axios.isAxiosError(error)
    ? error.response?.data?.detail
    : undefined;
  return typeof detail === "string"
    ? detail
    : "Não foi possível acessar a rede no backend.";
}

export default function Rede() {
  const { user } = useAuth();
  const [cidadeAtiva, setCidadeAtiva] = useState("");
  const [buscaGlobal, setBuscaGlobal] = useState("");
  const [nivel, setNivel] = useState<1 | 2>(1);
  const [subpastas, setSubpastas] = useState<CitySummary[]>([]);
  const [termo, setTermo] = useState("");
  const [total, setTotal] = useState(0);
  const [aba, setAba] = useState<"ctos" | "caixas">("ctos");
  const [ctos, setCtos] = useState<Cto[]>([]);
  const [caixas, setCaixas] = useState<Box[]>([]);
  const [fusions, setFusions] = useState<Record<number, Fusion[]>>({});
  const [caixaAberta, setCaixaAberta] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [kml, setKml] = useState<File | null>(null);
  const [planilha, setPlanilha] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [pathCto, setPathCto] = useState<string | null>(null);
  const [fiberPath, setFiberPath] = useState<FiberPath[]>([]);
  const [pathNote, setPathNote] = useState("");
  const [ctoFusions, setCtoFusions] = useState<Fusion[]>([]);
  const [ctoPorts, setCtoPorts] = useState<CtoPort[]>([]);
  const [schemFiles, setSchemFiles] = useState<File[]>([]);
  const [schemCity, setSchemCity] = useState("");
  const [schemBusy, setSchemBusy] = useState(false);
  const [schemJob, setSchemJob] = useState<SchematicImportJob | null>(null);
  const [schemFilter, setSchemFilter] = useState<"all" | "warning" | "error">(
    "all",
  );
  const [mobileImportOpen, setMobileImportOpen] = useState(false);

  const carregarResumo = useCallback(async () => {
    try {
      const { data } = await api.get<{ items: CitySummary[] }>(
        "/network/summary",
      );
      setSubpastas(data.items ?? []);
    } catch (error) {
      setErro(detalheErro(error));
    }
  }, []);

  // A busca é feita no banco, então espera a pessoa parar de digitar.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTermo(buscaGlobal.trim());
      setOffset(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [buscaGlobal]);

  useEffect(() => {
    if (nivel !== 2) return;
    // Descarta a resposta de uma busca antiga que chegue depois da atual.
    let active = true;
    const params = {
      city_code: cidadeAtiva || undefined,
      search: termo || undefined,
      limit: pageSize,
      offset,
    };
    const request =
      aba === "ctos"
        ? api
            .get<{ items: Cto[]; total: number }>("/network/ctos", { params })
            .then(({ data }) => {
              if (!active) return;
              setCtos(data.items);
              setTotal(data.total);
            })
        : api
            .get<{ items: Box[]; total: number }>("/network/boxes", { params })
            .then(({ data }) => {
              if (!active) return;
              setCaixas(data.items);
              setTotal(data.total);
            });
    request
      .then(() => {
        if (active) setErro("");
      })
      .catch((error) => {
        if (active) setErro(detalheErro(error));
      });
    return () => {
      active = false;
    };
  }, [nivel, aba, cidadeAtiva, termo, offset, refreshKey]);

  useEffect(() => {
    void carregarResumo();
  }, [carregarResumo, refreshKey]);

  useEffect(() => {
    if (
      !schemJob ||
      (schemJob.status !== "queued" && schemJob.status !== "processing")
    ) {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const { data } = await api.get<SchematicImportJob>(
          `/network/import/schematics/${schemJob.id}`,
        );
        setSchemJob(data);
        if (data.status === "completed" || data.status === "failed") {
          setRefreshKey((value) => value + 1);
        }
      } catch (error) {
        setErro(detalheErro(error));
        window.clearInterval(timer);
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [schemJob?.id, schemJob?.status]);

  const resumoCidadeAtiva = subpastas
    .filter((item) => !cidadeAtiva || item.city_code === cidadeAtiva)
    .reduce(
      (soma, item) => ({
        ctos: soma.ctos + item.ctos,
        boxes: soma.boxes + item.boxes,
      }),
      { ctos: 0, boxes: 0 },
    );

  function abrirCidade(code: string) {
    setCidadeAtiva(code);
    setBuscaGlobal("");
    setTermo("");
    setOffset(0);
    setNivel(2);
  }

  async function consultarElemento(event: FormEvent) {
    event.preventDefault();
    const busca = buscaGlobal.trim();
    setOffset(0);
    setTermo(busca);
    if (nivel === 2 && cidadeAtiva) {
      return;
    }
    if (!busca) {
      setNivel(1);
      return;
    }
    const upper = busca.toUpperCase();
    const matchCidade = subpastas.find((item) => item.city_code === upper);
    if (matchCidade) {
      abrirCidade(matchCidade.city_code);
      return;
    }
    setCidadeAtiva("");
    setNivel(2);
  }

  async function importar(
    endpoint: "/network/import-kml" | "/network/import-fibers",
    file: File | null,
  ) {
    if (!file || busy) return;
    setBusy(true);
    setErro("");
    setMensagem("");
    const form = new FormData();
    form.append("file", file);
    try {
      const { data } = await api.post(endpoint, form);
      setMensagem(
        endpoint.endsWith("kml")
          ? `KML importado: ${data.summary.imported} elementos (${data.city_codes.join(", ")}).`
          : `Planilha aplicada: ${JSON.stringify(data.updated_rows)}.`,
      );
      setRefreshKey((value) => value + 1);
      setKml(null);
      setPlanilha(null);
    } catch (error) {
      setErro(detalheErro(error));
    } finally {
      setBusy(false);
    }
  }
  async function enviarEsquematicos() {
    if (!schemFiles.length || schemBusy) return;
    setSchemBusy(true);
    setErro("");
    setMensagem("");
    setSchemFilter("all");
    const form = new FormData();
    for (const file of schemFiles) {
      form.append("files", file);
    }
    const city = schemCity.trim().toUpperCase();
    if (city) {
      form.append("city_code", city);
    }
    try {
      const { data } = await api.post<{
        job_id: string;
        total_files: number;
        status: "queued";
      }>("/network/import/schematics", form);
      setSchemJob({
        id: data.job_id,
        status: data.status,
        total_files: data.total_files,
        processed_files: 0,
        ok_count: 0,
        warning_count: 0,
        error_count: 0,
        items: [],
      });
      setSchemFiles([]);
      setMensagem(
        `Lote enviado (${data.total_files} arquivo(s)). Processando em segundo plano…`,
      );
    } catch (error) {
      setErro(detalheErro(error));
    } finally {
      setSchemBusy(false);
    }
  }

  const schemPercent =
    schemJob && schemJob.total_files > 0
      ? Math.min(
          100,
          Math.round((schemJob.processed_files / schemJob.total_files) * 100),
        )
      : 0;
  const schemFilteredItems = (schemJob?.items ?? []).filter((item) =>
    schemFilter === "all" ? true : item.status === schemFilter,
  );

  async function abrirFusoes(box: Box) {
    if (caixaAberta === box.id) {
      setCaixaAberta(null);
      return;
    }
    setCaixaAberta(box.id);
    if (fusions[box.id]) return;
    try {
      const { data } = await api.get<{ fusions: Fusion[] }>(
        `/network/boxes/${box.id}/fusions`,
      );
      setFusions((current) => ({ ...current, [box.id]: data.fusions }));
    } catch (error) {
      setErro(detalheErro(error));
    }
  }

  async function rastrear(cto: Cto) {
    setPathCto(cto.name);
    setFiberPath([]);
    setCtoFusions([]);
    setCtoPorts([]);
    setPathNote("Consultando fusões registradas…");
    try {
      const documentation = await api.get<{
        fusions: Fusion[];
        ports: CtoPort[];
      }>(`/network/ctos/${encodeURIComponent(cto.name)}/documentation`);
      setCtoFusions(documentation.data.fusions);
      setCtoPorts(documentation.data.ports);
      const { data } = await api.get<{
        path_from_cto?: FiberPath[];
        traceable: boolean;
        reason?: string;
        note?: string;
      }>(`/network/ctos/${encodeURIComponent(cto.name)}/fiber-path`);
      setFiberPath(data.path_from_cto ?? []);
      setPathNote(
        data.traceable
          ? (data.note ?? "")
          : (data.reason ?? "Caminho não cadastrado."),
      );
    } catch (error) {
      setPathNote(detalheErro(error));
    }
  }

  async function removerFusao(boxId: number, fusionId: number) {
    try {
      await api.delete(`/network/boxes/${boxId}/fusions/${fusionId}`);
      setFusions((current) => ({
        ...current,
        [boxId]: (current[boxId] ?? []).filter((item) => item.id !== fusionId),
      }));
      setMensagem("Fusão removida.");
    } catch (error) {
      setErro(detalheErro(error));
    }
  }

  return (
    <div className="home">
      <Aside />
      <main className="content-home tux-home">
        <Header
          mobileTitle="Rede FTTH"
          mobileAction={
            user?.role === "admin" ? (
              <button
                type="button"
                className="tux-network-mobile-kml-btn"
                onClick={() => setMobileImportOpen(true)}
              >
                KML
              </button>
            ) : undefined
          }
        />
        <section className="tux-card tux-network-intro">
          <h1>Rede FTTH</h1>
          <p>
            Consulte CTOs, caixas, geometrias importadas do KML e o mapa de
            fusões informado na planilha.
          </p>
          <form
            className="tux-network-global-search"
            onSubmit={consultarElemento}
          >
            <label
              className="tux-network-search-field"
              htmlFor="tux-network-query"
            >
              <Search size={18} aria-hidden="true" />
              <input
                id="tux-network-query"
                value={buscaGlobal}
                placeholder="CTO, caixa ou cabo..."
                onChange={(event) => setBuscaGlobal(event.target.value)}
              />
            </label>
            <button className="tux-network-accent-btn" type="submit">
              <span className="tux-search-label-desktop">
                Consultar elemento
              </span>
              <span className="tux-search-label-mobile">Buscar</span>
            </button>
          </form>
          {user?.role === "admin" && (
            <>
              {mobileImportOpen && (
                <div
                  className="tux-network-import-backdrop"
                  aria-hidden="true"
                  onClick={() => setMobileImportOpen(false)}
                />
              )}
              <div
                className={`tux-network-import-grid${mobileImportOpen ? " is-mobile-open" : ""}`}
              >
                <div className="tux-network-import-mobile-head">
                  <strong>Importar arquivos de rede</strong>
                  <button
                    type="button"
                    className="tux-network-import-close"
                    aria-label="Fechar importação"
                    onClick={() => setMobileImportOpen(false)}
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>
                <div className="tux-network-import-box">
                  <label htmlFor="tux-kml">Importar ou atualizar KML</label>
                  <div className="tux-network-import-controls">
                    <input
                      id="tux-kml"
                      type="file"
                      accept=".kml"
                      onChange={(event) =>
                        setKml(event.target.files?.[0] ?? null)
                      }
                    />
                    <button
                      className="tux-network-accent-btn"
                      type="button"
                      disabled={!kml || busy}
                      onClick={() => void importar("/network/import-kml", kml)}
                    >
                      {busy ? "Importando…" : "Importar KML"}
                    </button>
                  </div>
                </div>
                <div className="tux-network-import-box">
                  <div className="tux-network-import-head">
                    <label htmlFor="tux-fiber-sheet">
                      Importar cabos, fibras e fusões
                    </label>
                    <a
                      className="tux-link"
                      href={`${api.defaults.baseURL}/network/fiber-template`}
                    >
                      Baixar modelo
                    </a>
                  </div>
                  <div className="tux-network-import-controls">
                    <input
                      id="tux-fiber-sheet"
                      type="file"
                      accept=".xlsx"
                      onChange={(event) =>
                        setPlanilha(event.target.files?.[0] ?? null)
                      }
                    />
                    <button
                      className="tux-network-accent-btn"
                      type="button"
                      disabled={!planilha || busy}
                      onClick={() =>
                        void importar("/network/import-fibers", planilha)
                      }
                    >
                      Aplicar planilha
                    </button>
                  </div>
                </div>
                <div className="tux-network-import-box tux-schematic-import-box">
                  <div className="tux-network-import-head">
                    <label htmlFor="tux-schematics">
                      Importar esquemáticos em massa (PDF / ZIP)
                    </label>
                    <span className="tux-schematic-hint">
                      {schemFiles.length > 0
                        ? `${schemFiles.length} selecionado(s)`
                        : "Múltiplos .pdf ou 1 .zip"}
                    </span>
                  </div>
                  <div className="tux-schematic-controls">
                    <input
                      id="tux-schematics"
                      type="file"
                      multiple
                      accept=".pdf,.zip"
                      onChange={(event) =>
                        setSchemFiles(Array.from(event.target.files ?? []))
                      }
                    />
                    <input
                      type="text"
                      className="tux-schematic-city"
                      value={schemCity}
                      maxLength={12}
                      placeholder="city_code (ex.: TQN)"
                      aria-label="Código da cidade padrão (opcional)"
                      onChange={(event) => setSchemCity(event.target.value)}
                    />
                    <button
                      className="tux-network-accent-btn"
                      type="button"
                      disabled={
                        schemFiles.length === 0 ||
                        schemBusy ||
                        schemJob?.status === "queued" ||
                        schemJob?.status === "processing"
                      }
                      onClick={() => void enviarEsquematicos()}
                    >
                      {schemBusy ? "Enviando…" : "Enviar esquemáticos"}
                    </button>
                  </div>
                  {schemJob && (
                    <div className="tux-schematic-progress-wrap">
                      <div className="tux-schematic-status-row">
                        <span>
                          Status: <strong>{schemJob.status}</strong> ·{" "}
                          {schemJob.processed_files} / {schemJob.total_files} (
                          {schemPercent}%)
                        </span>
                        <div className="tux-schematic-counts">
                          <span className="tux-signal-badge is-ok">
                            OK: {schemJob.ok_count}
                          </span>
                          <span className="tux-signal-badge is-warn">
                            Avisos: {schemJob.warning_count}
                          </span>
                          <span className="tux-signal-badge is-low">
                            Erros: {schemJob.error_count}
                          </span>
                        </div>
                      </div>
                      <div
                        className="tux-schematic-bar"
                        role="progressbar"
                        aria-valuenow={schemPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="tux-schematic-bar-fill"
                          style={{ width: `${schemPercent}%` }}
                        />
                      </div>
                      {(schemJob.status === "completed" ||
                        schemJob.status === "failed") &&
                        schemJob.items.length > 0 && (
                          <div className="tux-schematic-results">
                            <div
                              className="tux-network-tabs"
                              role="tablist"
                              aria-label="Filtrar resultados da importação"
                            >
                              <button
                                type="button"
                                role="tab"
                                aria-selected={schemFilter === "all"}
                                onClick={() => setSchemFilter("all")}
                              >
                                Todos ({schemJob.items.length})
                              </button>
                              <button
                                type="button"
                                role="tab"
                                aria-selected={schemFilter === "warning"}
                                onClick={() => setSchemFilter("warning")}
                              >
                                Avisos ({schemJob.warning_count})
                              </button>
                              <button
                                type="button"
                                role="tab"
                                aria-selected={schemFilter === "error"}
                                onClick={() => setSchemFilter("error")}
                              >
                                Erros ({schemJob.error_count})
                              </button>
                            </div>
                            {schemFilteredItems.length > 0 ? (
                              <ul className="tux-schematic-items">
                                {schemFilteredItems.map((item) => {
                                  const reason =
                                    item.details?.error ||
                                    (item.details?.warnings?.length
                                      ? item.details.warnings.join(" · ")
                                      : "") ||
                                    "Importado com sucesso.";
                                  return (
                                    <li
                                      key={item.id}
                                      className={`is-${item.status}`}
                                    >
                                      <strong>{item.filename}</strong>
                                      {item.asset_name
                                        ? ` (${item.asset_name})`
                                        : ""}
                                      <span>{reason}</span>
                                    </li>
                                  );
                                })}
                              </ul>
                            ) : (
                              <small className="tux-schematic-hint">
                                Nenhum arquivo neste filtro.
                              </small>
                            )}
                          </div>
                        )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {mensagem && (
            <p className="tux-success" role="status">
              {mensagem}
            </p>
          )}
          {erro && (
            <p className="tux-error" role="alert">
              {erro}
            </p>
          )}
        </section>

        {nivel === 1 ? (
          <section className="tux-network-subfolders-section">
            <div className="tux-row tux-network-section-head">
              <h2>Subpastas da Rede</h2>
              <span>{subpastas.length} cidade(s)</span>
            </div>
            {subpastas.length === 0 ? (
              <div className="tux-card tux-network-empty-folders">
                <Folder size={28} aria-hidden="true" />
                <p>
                  Nenhuma rede importada ainda. Envie um arquivo KML para criar
                  as subpastas por cidade.
                </p>
              </div>
            ) : (
              <div className="tux-network-folders-grid">
                {subpastas.map((item) => (
                  <button
                    key={item.city_code}
                    type="button"
                    className="tux-network-folder-card"
                    onClick={() => abrirCidade(item.city_code)}
                  >
                    <span className="tux-network-folder-icon">
                      <Folder size={22} aria-hidden="true" />
                    </span>
                    <div className="tux-network-folder-body">
                      <div className="tux-network-folder-title">
                        <strong>Rede {item.city_code}</strong>
                        <span className="tux-network-city-badge">
                          {item.city_code}
                        </span>
                      </div>
                      <small>
                        {item.ctos} CTOs · {item.boxes} Caixas
                      </small>
                    </div>
                    <ChevronRight
                      className="tux-network-folder-chevron"
                      size={18}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="tux-card tux-network-table tux-network-level2">
            <div className="tux-level2-mobile-bar">
              <button
                type="button"
                className="tux-level2-mobile-back"
                aria-label="Voltar para subpastas"
                onClick={() => {
                  setNivel(1);
                  setBuscaGlobal("");
                  setCidadeAtiva("");
                }}
              >
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
              <strong className="tux-level2-mobile-title">
                {cidadeAtiva ? `Rede ${cidadeAtiva}` : "Busca global"}
              </strong>
              <span className="tux-level2-mobile-count">
                {resumoCidadeAtiva.ctos} CTOs · {resumoCidadeAtiva.boxes} Caixas
              </span>
            </div>
            <div className="tux-network-breadcrumb">
              <button
                type="button"
                className="tux-network-back-btn"
                onClick={() => {
                  setNivel(1);
                  setBuscaGlobal("");
                  setCidadeAtiva("");
                }}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                Subpastas
              </button>
              <span className="tux-network-crumb-sep">/</span>
              <span className="tux-network-crumb-current">
                {cidadeAtiva ? `Rede ${cidadeAtiva}` : "Busca global"}
              </span>
            </div>
            <div className="tux-network-level2-title">
              <h2>
                {cidadeAtiva
                  ? `Rede ${cidadeAtiva}`
                  : `Resultados para "${buscaGlobal.trim()}"`}
              </h2>
              <p>
                {resumoCidadeAtiva.ctos} CTOs · {resumoCidadeAtiva.boxes} caixas
              </p>
            </div>

            <form
              className="tux-network-sub-search"
              onSubmit={consultarElemento}
            >
              <label
                className="tux-network-search-field"
                htmlFor="tux-network-subquery"
              >
                <Search size={18} aria-hidden="true" />
                <input
                  id="tux-network-subquery"
                  value={buscaGlobal}
                  placeholder={
                    cidadeAtiva
                      ? `Buscar na rede ${cidadeAtiva}...`
                      : "Consultar elemento..."
                  }
                  onChange={(event) => setBuscaGlobal(event.target.value)}
                />
              </label>
              <button className="tux-network-accent-btn" type="submit">
                <span className="tux-search-label-desktop">
                  Consultar elemento
                </span>
                <span className="tux-search-label-mobile">Filtrar</span>
              </button>
            </form>

            <div className="tux-row tux-network-level2-head">
              <div
                className="tux-network-tabs"
                role="tablist"
                aria-label="Elementos da rede"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={aba === "ctos"}
                  onClick={() => {
                    setAba("ctos");
                    setOffset(0);
                  }}
                >
                  CTOs{aba === "ctos" ? ` (${total})` : ""}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={aba === "caixas"}
                  onClick={() => {
                    setAba("caixas");
                    setOffset(0);
                  }}
                >
                  Caixas{aba === "caixas" ? ` (${total})` : ""}
                </button>
              </div>
              <span className="tux-network-page-meta">
                {cidadeAtiva ? `Cidade ${cidadeAtiva}` : "Todas as redes"} ·
                página {Math.floor(offset / pageSize) + 1}
              </span>
            </div>
            {aba === "ctos" ? (
              <div className="tux-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>CTO</th>
                      <th>Fibra alimentadora</th>
                      <th>Splitter</th>
                      <th>Sinal</th>
                      <th>Clientes</th>
                      <th>Coordenadas</th>
                      <th>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ctos.map((cto) => {
                      const signalClass =
                        cto.signal_dbm == null
                          ? "is-pending"
                          : cto.signal_dbm >= -24
                            ? "is-ok"
                            : "is-low";
                      return (
                        <tr key={cto.name}>
                          <td>
                            <button
                              type="button"
                              className="tux-network-link"
                              onClick={() => void rastrear(cto)}
                              title="Rastrear fibra alimentadora"
                            >
                              <strong>{cto.name}</strong>
                            </button>
                          </td>
                          <td>
                            {cto.feeder_cable
                              ? `${cto.feeder_cable} · fibra ${cto.feeder_fiber_number ?? "?"}${cto.feeder_fiber_color ? ` (${cto.feeder_fiber_color})` : ""}`
                              : "Pendente de planilha"}
                          </td>
                          <td>{cto.splitter_type ?? "—"}</td>
                          <td>
                            <span className={`tux-signal-badge ${signalClass}`}>
                              {cto.signal_dbm == null
                                ? "Aguardando Zabbix"
                                : `${cto.signal_dbm} dBm`}
                            </span>
                          </td>
                          <td>{cto.customer_count ?? "—"}</td>
                          <td>{coords(cto.geometry)}</td>
                          <td>
                            <button
                              type="button"
                              className="tux-network-action-btn"
                              onClick={() => void rastrear(cto)}
                            >
                              Ver fusões
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="tux-cto-mobile-list">
                  {ctos.map((cto) => {
                    const signalClass =
                      cto.signal_dbm == null
                        ? "is-pending"
                        : cto.signal_dbm >= -24
                          ? "is-ok"
                          : "is-low";
                    const meta = cto.feeder_cable
                      ? [
                          cto.feeder_cable,
                          `Fibra ${cto.feeder_fiber_number ?? "?"}`,
                          cto.splitter_type ?? "Splitter —",
                          cto.customer_count != null
                            ? `${cto.customer_count} clientes`
                            : "Clientes —",
                        ].join(" · ")
                      : "Pendente de planilha";
                    return (
                      <article key={cto.name} className="tux-cto-mobile-card">
                        <div className="tux-cto-mobile-head">
                          <strong className="tux-cto-mobile-name">
                            {cto.name}
                          </strong>
                          <span className={`tux-signal-badge ${signalClass}`}>
                            {cto.signal_dbm == null
                              ? "Aguardando Zabbix"
                              : `${cto.signal_dbm} dBm`}
                          </span>
                        </div>
                        <p className="tux-cto-mobile-meta">{meta}</p>
                        <div className="tux-cto-mobile-foot">
                          <code>{coords(cto.geometry)}</code>
                          <button
                            type="button"
                            className="tux-network-link"
                            onClick={() => void rastrear(cto)}
                          >
                            Ver fusões
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {ctos.length === 0 && (
                  <p>
                    Nenhuma CTO encontrada. Confira o nome ou importe o KML.
                  </p>
                )}
                {pathCto && (
                  <aside className="tux-fiber-trace">
                    <div className="tux-row">
                      <div>
                        <h3>Caminho registrado · {pathCto}</h3>
                        <p>{pathNote}</p>
                      </div>
                      <button type="button" onClick={() => setPathCto(null)}>
                        Fechar
                      </button>
                    </div>
                    {fiberPath.length > 0 ? (
                      <ol>
                        {fiberPath.map((step, index) => (
                          <li
                            key={`${step.cable_name}-${step.fiber_number}-${index}`}
                          >
                            <strong>{step.cable_name}</strong> · fibra{" "}
                            {step.fiber_number}
                            {step.color ? ` (${step.color})` : ""}
                            {step.via_box
                              ? ` · emenda em ${step.via_box}`
                              : " · ponto da CTO"}
                            {step.via_splitter ? ` · ${step.via_splitter}` : ""}
                            {step.cable_length_m == null
                              ? ""
                              : ` · traçado KML ${step.cable_length_m} m`}
                            {step.loss_db == null
                              ? ""
                              : ` · ${step.loss_db} dB`}
                            {step.description ? ` · ${step.description}` : ""}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      pathCto && (
                        <small>
                          Nenhuma sequência de fusões estruturadas foi
                          encontrada para a fibra alimentadora.
                        </small>
                      )
                    )}
                    {ctoFusions.length > 0 && (
                      <>
                        <h3>Fusões dentro da CTO</h3>
                        <ol>
                          {ctoFusions.map((fusion) => (
                            <li key={fusion.id}>{descreverFusao(fusion)}</li>
                          ))}
                        </ol>
                      </>
                    )}
                    {ctoPorts.length > 0 && (
                      <>
                        <h3>Portas ocupadas</h3>
                        <ol>
                          {ctoPorts.map((port) => (
                            <li key={`${port.splitter}-${port.port}`}>
                              Porta {port.port}: {port.customer_code}
                              {port.customer_label
                                ? ` · ${port.customer_label}`
                                : ""}
                            </li>
                          ))}
                        </ol>
                      </>
                    )}
                  </aside>
                )}
              </div>
            ) : (
              <div className="tux-box-list">
                {caixas.map((box) => (
                  <article key={box.id}>
                    <button
                      type="button"
                      className="tux-box-toggle"
                      aria-expanded={caixaAberta === box.id}
                      onClick={() => void abrirFusoes(box)}
                    >
                      <span>
                        <strong>{box.name}</strong>
                        <small>
                          ID {box.id} · {box.city_code} · {coords(box.geometry)}
                        </small>
                      </span>
                      <span>
                        {caixaAberta === box.id
                          ? "Fechar fusões"
                          : "Ver fusões"}
                      </span>
                    </button>
                    {caixaAberta === box.id && (
                      <div className="tux-fusions">
                        {box.fusion_description && (
                          <p>{box.fusion_description}</p>
                        )}
                        {!fusions[box.id]?.length ? (
                          <p>Fusões ainda não cadastradas na planilha.</p>
                        ) : (
                          fusions[box.id].map((fusion) => (
                            <p key={fusion.id}>
                              {descreverFusao(fusion)}
                              {user?.role === "admin" && (
                                <button
                                  className="tux-fusion-remove"
                                  type="button"
                                  onClick={() =>
                                    void removerFusao(box.id, fusion.id)
                                  }
                                >
                                  Remover
                                </button>
                              )}
                            </p>
                          ))
                        )}
                      </div>
                    )}
                  </article>
                ))}
                {caixas.length === 0 && (
                  <p>Nenhuma caixa encontrada nessa página.</p>
                )}
              </div>
            )}
            {total > pageSize && (
              <div className="tux-network-pagination">
                <button
                  type="button"
                  disabled={offset === 0}
                  onClick={() =>
                    setOffset((value) => Math.max(0, value - pageSize))
                  }
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={offset + pageSize >= total}
                  onClick={() => setOffset((value) => value + pageSize)}
                >
                  Próxima
                </button>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
