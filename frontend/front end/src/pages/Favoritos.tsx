import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, FileText, Mic, Search, Star, Trash2, Download } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../auth/AuthContext";
import type { Consulta } from "../hooks/types";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./Favoritos.css";

type DocumentItem = {id:string;original_filename:string;status:string;created_at:string};

export default function Favoritos() {
    const { user } = useAuth();
    const key = `tuxnet-consultas-v1:${user?.id ?? "local"}`;
    const [items, setItems] = useState<Consulta[]>(() => { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(value) ? value as Consulta[] : []; } catch { return []; } });
    const [query, setQuery] = useState("");
    const [showAll, setShowAll] = useState(true);
    const [docs,setDocs]=useState<DocumentItem[]>([]);
    const [docFavorites,setDocFavorites]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem(`tuxnet-manual-favs:${user?.id}`)??"[]")}catch{return []}});
    useEffect(()=>{void api.get<{items:DocumentItem[]}>("/documents").then(({data})=>setDocs(data.items)).catch(()=>undefined)},[]);
    const favorites = useMemo(() => items.filter(item => item.favorita && (!query.trim() || item.pergunta.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")))), [items, query]);
    function remove(id: string) {
        setItems(current => { const next = current.map(item => item.id === id ? {...item,favorita:false} : item); localStorage.setItem(key,JSON.stringify(next)); return next; });
    }
    function removeDoc(id:string){const next=docFavorites.filter(value=>value!==id);setDocFavorites(next);localStorage.setItem(`tuxnet-manual-favs:${user?.id}`,JSON.stringify(next))}
    async function openDoc(doc:DocumentItem){try{const {data}=await api.get(`/documents/${doc.id}/download`,{responseType:"blob"});const url=URL.createObjectURL(data);window.open(url,"_blank","noopener,noreferrer");window.setTimeout(()=>URL.revokeObjectURL(url),60000)}catch{/* Manual remains visible; the manuals page reports access errors. */}}
    const list = showAll ? favorites : favorites.slice(0,4);
    const favoriteDocs=docs.filter(doc=>docFavorites.includes(doc.id)&&(!query.trim()||doc.original_filename.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))));
    return <div className="home"><Aside/><main className="content-home tux-home">
        <Header/><div className="tux-page-heading"><span className="tux-breadcrumb">Início / Favoritos</span><h1>Favoritos</h1><p>Suas orientações salvas ficam disponíveis neste dispositivo.</p></div>
        <label className="tux-search"><Search/><input placeholder="Buscar nos seus favoritos" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <div className="tux-favorite-filter"><span>{favorites.length+favoriteDocs.length} {favorites.length+favoriteDocs.length===1?"item salvo":"itens salvos"}</span><button className="active"><Star/> Todos ({favorites.length+favoriteDocs.length})</button></div>
        {!favorites.length&&!favoriteDocs.length ? <section className="tux-card tux-history-empty"><Star/><h2>{query?"Nenhum resultado":"Nenhum favorito salvo ainda"}</h2><p>Use a estrela em uma resposta ou manual para guardar um conteúdo importante.</p><Link className="tux-primary" to="/home">Fazer uma consulta</Link></section> : <>
            {favoriteDocs.length>0&&<><div className="tux-favorites-title"><h2>Manuais técnicos ({favoriteDocs.length})</h2><span>Sua biblioteca FTTH</span></div><div className="tux-favorite-grid">{favoriteDocs.map(doc=><article className="tux-favorite-card" key={doc.id}><div className="tux-row"><span className="tux-favorite-kind"><FileText/>Manual técnico</span><button className="tux-favorite-star" aria-label="Remover dos favoritos" onClick={()=>removeDoc(doc.id)}><Star fill="currentColor"/></button></div><h3>{doc.original_filename}</h3><p>{doc.status==="ready"?"Documento disponível para abrir e consultar.":`Status: ${doc.status}`}</p><small>Adicionado em {new Date(doc.created_at).toLocaleDateString("pt-BR")}</small><div className="tux-row tux-fav-actions"><button onClick={()=>void openDoc(doc)} disabled={doc.status!=="ready"}>Abrir manual</button><Download/></div></article>)}</div></>}
            {favorites.length>0&&<><div className="tux-favorites-title"><h2>Consultas salvas ({favorites.length})</h2><span>Mais recentes primeiro</span></div><div className="tux-favorite-grid">{list.map(item=><article className="tux-favorite-card" key={item.id}>
                <div className="tux-row"><span className="tux-favorite-kind">{item.origem==="voz"?<Mic/>:<BookOpen/>}{item.origem==="voz"?"Consulta por voz":"Orientação técnica"}</span><button className="tux-favorite-star" aria-label="Remover dos favoritos" onClick={()=>remove(item.id)}><Star fill="currentColor"/></button></div>
                <h3>{item.pergunta}</h3><p>{item.resposta.slice(0,180)}{item.resposta.length>180?"…":""}</p><small>Salvo em {new Date(item.data).toLocaleString("pt-BR")}</small>
                <div className="tux-row tux-fav-actions"><Link to="/historico">Ver consulta</Link><button onClick={()=>remove(item.id)}><Trash2/> Remover</button></div>
            </article>)}</div></>}
            {favorites.length>4&&<button className="tux-secondary tux-more-favs" onClick={()=>setShowAll(v=>!v)}>{showAll?"Mostrar menos":"Ver mais favoritos"}</button>}
        </>}
    </main></div>;
}
