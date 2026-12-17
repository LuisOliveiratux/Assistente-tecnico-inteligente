import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronRight, MessageSquareText, Mic, Search, Star } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import type { Consulta } from "../hooks/types";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./Historico.css";

function loadHistory(key: string): Consulta[] {
    try { const data: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(data) ? data as Consulta[] : []; }
    catch { return []; }
}

export default function Historico() {
    const { user } = useAuth();
    const [items, setItems] = useState(() => loadHistory(`tuxnet-consultas-v1:${user?.id ?? "local"}`));
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<"todas" | "voz" | "texto">("todas");
    const [week, setWeek] = useState(false);
    const [selected, setSelected] = useState<string | null>(items[0]?.id ?? null);
    const selectedItem = items.find(item => item.id === selected);
    const visible = useMemo(() => items.filter(item =>
        (filter === "todas" || item.origem === filter) &&
        (!query.trim() || item.pergunta.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))) &&
        (!week || Date.now() - new Date(item.data).getTime() <= 7 * 86400000)
    ).sort((a,b) => new Date(b.data).getTime() - new Date(a.data).getTime()), [items, filter, query, week]);

    function toggleFavorite(id: string) {
        setItems(current => {
            const next = current.map(item => item.id === id ? { ...item, favorita: !item.favorita } : item);
            localStorage.setItem(`tuxnet-consultas-v1:${user?.id ?? "local"}`, JSON.stringify(next));
            return next;
        });
    }
    const byDay = visible.reduce<Record<string, Consulta[]>>((result, item) => {
        const date = new Date(item.data).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
        (result[date] ??= []).push(item); return result;
    }, {});

    return <div className="home"><Aside/><main className="content-home tux-home tux-history-page"><Header/>
        <div className="tux-page-heading"><div><span className="tux-breadcrumb">Início / Histórico</span><h1>Histórico</h1><p>Retome suas consultas e orientações dos atendimentos.</p></div></div>
        <label className="tux-search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar no histórico de consultas"/></label>
        <div className="tux-history-controls"><div className="tux-pills" role="group" aria-label="Filtrar consultas">{([["todas","Todas"],["voz","Por voz"],["texto","Por texto"]] as const).map(([key,label])=><button key={key} className={filter===key?"active":""} onClick={()=>setFilter(key)}>{label}</button>)}</div>
            <button className={`tux-date-filter ${week?"active":""}`} onClick={()=>setWeek(!week)}><CalendarDays/> {week?"Últimos 7 dias · ativo":"Últimos 7 dias"}</button></div>
        {visible.length===0 ? <section className="tux-card tux-history-empty"><MessageSquareText/><h2>{items.length ? "Nenhuma consulta encontrada" : "Seu histórico começa aqui"}</h2><p>{items.length ? "Tente mudar o filtro ou buscar por outro termo." : "Suas conversas com o assistente serão salvas neste dispositivo."}</p><Link className="tux-primary" to="/home">Fazer uma consulta</Link></section> :
        <div className="tux-history-layout"><section className="tux-history-groups">{Object.entries(byDay).map(([date, dayItems])=><section key={date}><div className="tux-history-day"><strong>{date}</strong><span>{dayItems.length} {dayItems.length===1?"consulta":"consultas"}</span></div>{dayItems.map(item=><button key={item.id} className={`tux-history-item ${selected===item.id?"selected":""}`} onClick={()=>setSelected(item.id)}>
            <span className="tux-history-icon">{item.origem==="voz"?<Mic/>:<MessageSquareText/>}</span><span className="tux-history-item-copy"><strong>{item.pergunta}</strong><small>{new Date(item.data).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})} · {item.origem==="voz"?"Voz":"Texto"} · Resposta disponível</small></span><ChevronRight/>
        </button>)}</section>)}</section>
        {selectedItem&&<aside className="tux-history-detail"><div className="tux-row"><span className="tux-tag">{selectedItem.origem==="voz"?"Consulta por voz":"Consulta por texto"}</span><button className="tux-star" aria-label={selectedItem.favorita?"Remover dos favoritos":"Salvar nos favoritos"} onClick={()=>toggleFavorite(selectedItem.id)}><Star fill={selectedItem.favorita?"currentColor":"none"}/></button></div><h2>{selectedItem.pergunta}</h2><small>{new Date(selectedItem.data).toLocaleString("pt-BR")}</small><hr/><h3>Orientação do Tuxnet</h3><p className="tux-answer-copy">{selectedItem.resposta}</p>{selectedItem.fontes.length>0&&<div className="tux-history-source"><strong>Fontes consultadas</strong>{selectedItem.fontes.map((source,index)=><small key={index}>{source.metadados.source||`Documento ${index+1}`}{source.metadados.page!=null?` · p. ${source.metadados.page+1}`:""}</small>)}</div>}<Link className="tux-primary" to="/home">Continuar consulta</Link></aside>}</div>}
    </main></div>;
}
