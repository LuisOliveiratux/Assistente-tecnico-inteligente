import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { api } from "../lib/api";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./Rede.css";
import { useAuth } from "../auth/AuthContext";

type Geometry = { type: string; coordinates: unknown };
type Cto = {
    name: string; city_code: string; feeder_cable: string | null; feeder_fiber_number: number | null; feeder_fiber_color:string|null;
    splitter_type: string | null; customer_count: number | null; signal_dbm: number | null;
    signal_updated_at: string | null; zabbix_item_id: string | null; geometry: Geometry;
};
type Box = { id: number; city_code: string; name: string; fusion_description: string | null; geometry: Geometry };
type Fusion = {
    id: number;
    incoming_cable: string; incoming_fiber_number: number; incoming_color: string | null;
    outgoing_cable: string; outgoing_fiber_number: number; outgoing_color: string | null;
    loss_db: number | null; description: string | null;
};
type FiberPath = { hop:number; cable_name:string; fiber_number:number; color:string|null; via_box:string|null; loss_db:number|null; description:string|null; cable_length_m:number|null };

const pageSize = 100;

function coords(geometry: Geometry | undefined) {
    if (!geometry) return "—";
    let value: unknown = geometry.coordinates;
    while (Array.isArray(value) && value.length && Array.isArray(value[0])) value = value[0];
    if (!Array.isArray(value) || value.length < 2 || typeof value[0] !== "number" || typeof value[1] !== "number") return geometry.type;
    return `${value[1].toFixed(6)}, ${value[0].toFixed(6)}`;
}

function detalheErro(error: unknown) {
    const detail = axios.isAxiosError(error) ? error.response?.data?.detail : undefined;
    return typeof detail === "string" ? detail : "Não foi possível acessar a rede no backend.";
}

export default function Rede() {
    const { user } = useAuth();
    const [cidade, setCidade] = useState("FSA");
    const [cidadeAtiva, setCidadeAtiva] = useState("FSA");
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
    const [pathCto,setPathCto]=useState<string|null>(null);
    const [fiberPath,setFiberPath]=useState<FiberPath[]>([]);
    const [pathNote,setPathNote]=useState("");

    const carregar = useCallback(async () => {
        setErro("");
        try {
            if (aba === "ctos") {
                const { data } = await api.get<{ items: Cto[] }>("/network/ctos", {
                    params: { city_code: cidadeAtiva, limit: pageSize, offset },
                });
                setCtos(data.items);
            } else {
                const { data } = await api.get<{ items: Box[] }>("/network/boxes", {
                    params: { city_code: cidadeAtiva, limit: pageSize, offset },
                });
                setCaixas(data.items);
            }
        } catch (error) {
            setErro(detalheErro(error));
        }
    }, [aba, cidadeAtiva, offset]);

    useEffect(() => { void carregar(); }, [carregar, refreshKey]);

    async function filtrar(event: FormEvent) {
        event.preventDefault();
        setOffset(0);
        setCidadeAtiva(cidade.trim().toUpperCase());
    }

    async function importar(endpoint: "/network/import-kml" | "/network/import-fibers", file: File | null) {
        if (!file || busy) return;
        setBusy(true);
        setErro("");
        setMensagem("");
        const form = new FormData();
        form.append("file", file);
        try {
            const { data } = await api.post(endpoint, form);
            setMensagem(endpoint.endsWith("kml")
                ? `KML importado: ${data.summary.imported} elementos (${data.city_codes.join(", ")}).`
                : `Planilha aplicada: ${JSON.stringify(data.updated_rows)}.`);
            setRefreshKey(value => value + 1);
            setKml(null);
            setPlanilha(null);
        } catch (error) {
            setErro(detalheErro(error));
        } finally {
            setBusy(false);
        }
    }

    async function abrirFusoes(box: Box) {
        if (caixaAberta === box.id) {
            setCaixaAberta(null);
            return;
        }
        setCaixaAberta(box.id);
        if (fusions[box.id]) return;
        try {
            const { data } = await api.get<{ fusions: Fusion[] }>(`/network/boxes/${box.id}/fusions`);
            setFusions(current => ({ ...current, [box.id]: data.fusions }));
        } catch (error) {
            setErro(detalheErro(error));
        }
    }

    async function rastrear(cto:Cto){
        setPathCto(cto.name);setFiberPath([]);setPathNote("Consultando fusões registradas…");
        try{const {data}=await api.get<{path_from_cto?:FiberPath[];traceable:boolean;reason?:string;note?:string}>(`/network/ctos/${encodeURIComponent(cto.name)}/fiber-path`);setFiberPath(data.path_from_cto??[]);setPathNote(data.traceable?data.note??"":data.reason??"Caminho não cadastrado.")}
        catch(error){setPathNote(detalheErro(error))}
    }

    async function removerFusao(boxId:number,fusionId:number){
        try{await api.delete(`/network/boxes/${boxId}/fusions/${fusionId}`);setFusions(current=>({...current,[boxId]:(current[boxId]??[]).filter(item=>item.id!==fusionId)}));setMensagem("Fusão removida.")}
        catch(error){setErro(detalheErro(error))}
    }

    return (
        <div className="home">
            <Aside />
            <main className="content-home tux-home">
                <Header />
                <section className="tux-card tux-network-intro">
                    <h1>Rede FTTH</h1>
                    <p>Consulte CTOs, caixas, geometrias importadas do KML e o mapa de fusões informado na planilha.</p>
                    <form className="tux-network-imports" onSubmit={filtrar}>
                        <label htmlFor="tux-city">Código da cidade</label>
                        <input id="tux-city" value={cidade} maxLength={12} onChange={event => setCidade(event.target.value)} />
                        <button className="tux-primary" type="submit">Consultar cidade</button>
                    </form>
                    {user?.role === "admin" && <><div className="tux-network-imports">
                        <label htmlFor="tux-kml">Importar ou atualizar KML</label>
                        <input id="tux-kml" type="file" accept=".kml" onChange={event => setKml(event.target.files?.[0] ?? null)} />
                        <button className="tux-primary" type="button" disabled={!kml || busy} onClick={() => void importar("/network/import-kml", kml)}>
                            {busy ? "Importando…" : "Importar KML"}
                        </button>
                    </div>
                    <div className="tux-network-imports">
                        <label htmlFor="tux-fiber-sheet">Importar cabos, fibras e fusões</label>
                        <input id="tux-fiber-sheet" type="file" accept=".xlsx" onChange={event => setPlanilha(event.target.files?.[0] ?? null)} />
                        <button className="tux-primary" type="button" disabled={!planilha || busy} onClick={() => void importar("/network/import-fibers", planilha)}>
                            Aplicar planilha
                        </button>
                        <a className="tux-link" href={`${api.defaults.baseURL}/network/fiber-template`}>Baixar modelo</a>
                    </div></>}
                    {mensagem && <p className="tux-success" role="status">{mensagem}</p>}
                    {erro && <p className="tux-error" role="alert">{erro}</p>}
                </section>

                <section className="tux-card tux-network-table">
                    <div className="tux-row">
                        <div className="tux-network-tabs" role="tablist" aria-label="Elementos da rede">
                            <button type="button" role="tab" aria-selected={aba === "ctos"} onClick={() => { setAba("ctos"); setOffset(0); }}>CTOs</button>
                            <button type="button" role="tab" aria-selected={aba === "caixas"} onClick={() => { setAba("caixas"); setOffset(0); }}>Caixas</button>
                        </div>
                        <span>Cidade {cidadeAtiva} · página {Math.floor(offset / pageSize) + 1}</span>
                    </div>
                    {aba === "ctos" ? (
                        <div className="tux-table-scroll">
                            <table>
                                <thead><tr><th>CTO</th><th>Fibra alimentadora</th><th>Splitter</th><th>Sinal</th><th>Clientes</th><th>Coordenadas</th></tr></thead>
                                <tbody>{ctos.map(cto => (
                                    <tr key={cto.name}>
                                        <td><button type="button" className="tux-network-link" onClick={()=>void rastrear(cto)} title="Rastrear fibra alimentadora"><strong>{cto.name}</strong></button></td>
                                        <td>{cto.feeder_cable ? `${cto.feeder_cable} · fibra ${cto.feeder_fiber_number ?? "?"}${cto.feeder_fiber_color?` (${cto.feeder_fiber_color})`:""}` : "Pendente de planilha"}</td>
                                        <td>{cto.splitter_type ?? "—"}</td>
                                        <td>{cto.signal_dbm == null ? "Aguardando Zabbix" : `${cto.signal_dbm} dBm`}</td>
                                        <td>{cto.customer_count ?? "—"}</td>
                                        <td>{coords(cto.geometry)}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                            {ctos.length === 0 && <p>Nenhuma CTO nessa página. Importe o KML ou avance/reduza o código da cidade.</p>}
                            {pathCto&&<aside className="tux-fiber-trace"><div className="tux-row"><div><h3>Caminho registrado · {pathCto}</h3><p>{pathNote}</p></div><button type="button" onClick={()=>setPathCto(null)}>Fechar</button></div>{fiberPath.length>0?<ol>{fiberPath.map((step,index)=><li key={`${step.cable_name}-${step.fiber_number}-${index}`}><strong>{step.cable_name}</strong> · fibra {step.fiber_number}{step.color?` (${step.color})`:""}{step.via_box?` · emenda em ${step.via_box}`:" · ponto da CTO"}{step.cable_length_m==null?"":` · traçado KML ${step.cable_length_m} m`}{step.loss_db==null?"":` · ${step.loss_db} dB`}{step.description?` · ${step.description}`:""}</li>)}</ol>:pathCto&&<small>Nenhuma sequência de fusões estruturadas foi encontrada para a fibra alimentadora.</small>}</aside>}
                        </div>
                    ) : (
                        <div className="tux-box-list">
                            {caixas.map(box => (
                                <article key={box.id}>
                                    <button type="button" className="tux-box-toggle" aria-expanded={caixaAberta === box.id} onClick={() => void abrirFusoes(box)}>
                                        <span><strong>{box.name}</strong><small>ID {box.id} · {box.city_code} · {coords(box.geometry)}</small></span>
                                        <span>{caixaAberta === box.id ? "Fechar fusões" : "Ver fusões"}</span>
                                    </button>
                                    {caixaAberta === box.id && (
                                        <div className="tux-fusions">
                                            {box.fusion_description && <p>{box.fusion_description}</p>}
                                            {!fusions[box.id]?.length ? <p>Fusões ainda não cadastradas na planilha.</p> : fusions[box.id].map((fusion) => (
                                                <p key={fusion.id}>
                                                    {fusion.incoming_cable} · fibra {fusion.incoming_fiber_number} ({fusion.incoming_color ?? "cor pendente"})
                                                    {" → "}{fusion.outgoing_cable} · fibra {fusion.outgoing_fiber_number} ({fusion.outgoing_color ?? "cor pendente"})
                                                    {fusion.loss_db == null ? "" : ` · ${fusion.loss_db} dB`}
                                                    {fusion.description ? ` · ${fusion.description}` : ""}
                                                    {user?.role === "admin" && <button className="tux-fusion-remove" type="button" onClick={()=>void removerFusao(box.id,fusion.id)}>Remover</button>}
                                                </p>
                                            ))}
                                        </div>
                                    )}
                                </article>
                            ))}
                            {caixas.length === 0 && <p>Nenhuma caixa encontrada nessa página.</p>}
                        </div>
                    )}
                    <div className="tux-network-pagination">
                        <button type="button" disabled={offset === 0} onClick={() => setOffset(value => Math.max(0, value - pageSize))}>Anterior</button>
                        <button type="button" disabled={(aba === "ctos" ? ctos : caixas).length < pageSize} onClick={() => setOffset(value => value + pageSize)}>Próxima</button>
                    </div>
                </section>
            </main>
        </div>
    );
}
