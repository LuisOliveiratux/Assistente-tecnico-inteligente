import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  BookOpen,
  Download,
  FileText,
  Search,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { api } from "../lib/api";
import { getOffline, listOffline, saveOffline } from "../lib/offline";
import { useAuth } from "../auth/AuthContext";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./Manuais.css";

type StatusDoc = "queued" | "processing" | "ready" | "failed";
type Documento = {
  id: string;
  original_filename: string;
  status: StatusDoc;
  error_message?: string | null;
  created_at: string;
};
const statusLabel: Record<StatusDoc, string> = {
  queued: "Na fila",
  processing: "Processando",
  ready: "Disponível",
  failed: "Falha na extração",
};
const tipoDoc = (name: string) => {
  const n = name.toLocaleLowerCase("pt-BR");
  if (n.includes("cto")) return "CTO";
  if (n.includes("onu") || n.includes("ont")) return "ONU / ONT";
  if (n.includes("otdr") || n.includes("medição") || n.includes("medicao"))
    return "Instrumentos";
  if (n.includes("fus") || n.includes("cabo") || n.includes("fibra"))
    return "Rede óptica";
  return "Procedimentos";
};
const categorias = [
  "Todos",
  "ONU / ONT",
  "Rede óptica",
  "Diagnóstico",
  "Instrumentos",
  "Procedimentos",
];

export default function Manuais() {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<Documento[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Todos");
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem(`tuxnet-manual-favs:${user?.id}`) ?? "[]",
      );
    } catch {
      return [];
    }
  });
  const [offlineIds, setOfflineIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [docToDelete, setDocToDelete] = useState<Documento | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try {
      const { data } = await api.get<{ items: Documento[] }>("/documents");
      setDocuments(data.items);
    } catch (err) {
      if (!axios.isCancel(err))
        setError("Não foi possível carregar a biblioteca de documentos.");
    }
  }, []);
  useEffect(() => {
    void load();
    void listOffline().then((docs) => setOfflineIds(docs.map((doc) => doc.id)));
    const interval = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(interval);
  }, [load]);
  const shown = useMemo(
    () =>
      documents.filter(
        (doc) =>
          (!search.trim() ||
            doc.original_filename
              .toLocaleLowerCase("pt-BR")
              .includes(search.toLocaleLowerCase("pt-BR"))) &&
          (category === "Todos" ||
            tipoDoc(doc.original_filename) === category ||
            (category === "Diagnóstico" &&
              /diagn[oó]st|falha|perda/i.test(doc.original_filename))),
      ),
    [documents, search, category],
  );
  async function upload() {
    if (!files.length || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    let sent = 0;
    try {
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        await api.post("/documents", form);
        sent;
      }
      setFiles([]);
      setNotice(`${sent} arquivo(s) enviado(s) para extração e indexação.`);
      await load();
    } catch (err) {
      setError(
        axios.isAxiosError(err) &&
          typeof err.response?.data?.detail === "string"
          ? err.response.data.detail
          : `Falha no envio após ${sent} arquivo(s).`,
      );
    } finally {
      setBusy(false);
    }
  }
  function openBlob(blob: Blob) {
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function open(doc: Documento) {
    try {
      const { data } = await api.get(`/documents/${doc.id}/download`, {
        responseType: "blob",
      });
      openBlob(data);
    } catch {
      const cached = await getOffline(doc.id).catch(() => undefined);
      if (cached) openBlob(cached.blob);
      else setError("Não foi possível abrir este arquivo online nem offline.");
    }
  }
  async function downloadOffline(doc: Documento) {
    try {
      const { data } = await api.get(`/documents/${doc.id}/download`, {
        responseType: "blob",
      });
      await saveOffline({
        id: doc.id,
        filename: doc.original_filename,
        blob: data,
        savedAt: Date.now(),
      });
      setOfflineIds((current) =>
        current.includes(doc.id) ? current : [...current, doc.id],
      );
      setNotice(
        `${doc.original_filename} salvo neste dispositivo para uso offline.`,
      );
    } catch {
      setError("Não foi possível salvar o arquivo para uso offline.");
    }
  }
  async function confirmRemoveDocument() {
    if (!docToDelete || deleting) return;
    setDeleting(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/documents/${docToDelete.id}`);
      setDocuments((current) => current.filter((item) => item.id !== docToDelete.id));
      setNotice(`Documento "${docToDelete.original_filename}" excluído com sucesso.`);
      setDocToDelete(null);
    } catch (err) {
      setError(
        axios.isAxiosError(err) &&
          typeof err.response?.data?.detail === "string"
          ? err.response.data.detail
          : "Não foi possível excluir o documento.",
      );
      } finally {
      setDeleting(false);
     }
   }
  function toggleFavorite(id: string) {
    setFavorites((current) => {
      const next = current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id];
      localStorage.setItem(
        `tuxnet-manual-favs:${user?.id}`,
        JSON.stringify(next),
      );
      return next;
    });
  }
  const ready = documents.filter((doc) => doc.status === "ready").length;
  return (
    <div className="home">
      <Aside />
      <main className="content-home tux-home tux-manuals-page">
        <Header mobileTitle="Manuais técnicos" />
        <div className="tux-page-heading tux-manuals-heading">
          <h1>Manuais técnicos</h1>
          <p>Encontre a orientação certa para cada etapa da sua rede FTTH.</p>
        </div>
        <label className="tux-search tux-manuals-search">
          <Search size={18} aria-hidden="true" />
          <input
            placeholder="Buscar manual..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="tux-pills tux-manual-filters">
          {categorias.map((item) => (
            <button
              key={item}
              className={category === item ? "active" : ""}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <section className="tux-download tux-manual-banner">
          <div>
            <h2>Conteúdo técnico da equipe</h2>
            <p>
              {ready} documento(s) disponíveis · {offlineIds.length} salvo(s)
              neste dispositivo para uso offline.
            </p>
          </div>
          <BookOpen />
        </section>
        {user?.role === "admin" && (
          <section className="tux-card tux-manual-upload">
            <div className="tux-manual-upload-info">
              <h2>Adicionar documentação</h2>
              <p>
                Envie PDFs, digitalizações, imagens, DOCX, XLSX, PPTX, TXT,
                Markdown, HTML ou CSV.
              </p>
              <small>
                {files.length
                  ? files.map((f) => f.name).join(", ")
                  : "Até 200 MB por arquivo"}
              </small>
              </div>
            <div className="tux-manual-upload-actions">
              <label className="tux-file-select">
                <UploadCloud size={17} aria-hidden="true" />
                <span>Selecionar arquivos</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,.webp,.docx,.xlsx,.pptx,.txt,.md,.html,.htm,.csv"
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                />
              </label>
              <button
                type="button"
                className="tux-manual-upload-btn"
                disabled={!files.length || busy}
                onClick={() => void upload()}
              >
                {busy ? "Enviando…" : "Enviar e indexar"}
              </button>
            </div>
          </section>
        )}
        {notice && (
          <p className="tux-success" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="tux-error" role="alert">
            {error}
          </p>
        )}
        <div className="tux-row tux-manual-list-heading">
          <h2>Biblioteca FTTH</h2>
          <span>{shown.length} documento(s)</span>
        </div>
        {!shown.length ? (
          <section className="tux-card tux-history-empty">
            <FileText />
            <h2>
              {documents.length
                ? "Nenhum documento corresponde à busca"
                : "A biblioteca ainda está vazia"}
            </h2>
            <p>
              {documents.length
                ? "Tente outro nome ou categoria."
                : "Um administrador pode adicionar os manuais e documentos usados pela equipe."}
            </p>
          </section>
        ) : (
          <div className="tux-manual-grid">
            {shown.map((doc) => (
              <article className="tux-manual-card" key={doc.id}>
                <div className="tux-manual-card-head">
                  <div className="tux-manual-card-meta">
                    <span className="tux-doc-icon">
                      <FileText size={18} aria-hidden="true" />
                    </span>
                    <span className="tux-doc-category">
                      {tipoDoc(doc.original_filename)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`tux-manual-star ${favorites.includes(doc.id) ? "is-active" : ""}`}
                    aria-label={
                      favorites.includes(doc.id)
                        ? "Remover dos favoritos"
                        : "Salvar manual nos favoritos"
                    }
                    onClick={() => toggleFavorite(doc.id)}
                  >
                    <Star
                      size={18}
                      fill={
                        favorites.includes(doc.id) ? "currentColor" : "none"
                      }
                    />
                  </button>
                </div>
                <h3>{doc.original_filename}</h3>
                <small>
                  Adicionado em{" "}
                  {new Date(doc.created_at).toLocaleDateString("pt-BR")}
                </small>
                <span className={`tux-doc-status ${doc.status}`}>
                  <i />{" "}
                  {offlineIds.includes(doc.id)
                    ? "Disponível offline"
                    : statusLabel[doc.status]}
                </span>
                {doc.status === "failed" && doc.error_message && (
                  <small className="tux-manual-error-detail">{doc.error_message}</small>
                )}
                <div className="tux-row tux-manual-card-actions">
                  <button
                    type="button"
                    className="tux-manual-open-btn"
                    disabled={doc.status !== "ready"}
                    onClick={() => void open(doc)}
                  >
                    Abrir manual
                  </button>
                  <div className="tux-manual-card-tools">
                    <button
                      type="button"
                      className="tux-manual-download-btn"
                      disabled={
                        doc.status !== "ready" || offlineIds.includes(doc.id)
                      }
                      aria-label="Salvar manual para uso offline"
                      title={
                        offlineIds.includes(doc.id)
                          ? "Já salvo neste dispositivo"
                          : "Salvar para uso offline"
                      }
                      onClick={() => void downloadOffline(doc)}
                    >
                     <Download size={17} aria-hidden="true" /> 
                    </button>
                    {user?.role === "admin" && (
                      <button
                        type="button"
                        className="tux-manual-delete-btn"
                        aria-label="Excluir documento"
                        title="Excluir"
                        onClick={() => setDocToDelete(doc)}
                      >
                        <Trash2 size={16} aria-hidden="true" /> Excluir
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
      {docToDelete && (
        <div
          className="tux-modal-backdrop"
          role="presentation"
          onClick={() => {
            if (!deleting) setDocToDelete(null);
          }}
        >
          <div
            className="tux-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tux-delete-manual-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="tux-delete-manual-title">Excluir manual?</h2>
            <p className="tux-modal-filename">{docToDelete.original_filename}</p>
            <p className="tux-modal-warning">
              O documento será removido da biblioteca. Esta ação não pode ser desfeita.
            </p>
            <div className="tux-modal-actions">
              <button
                type="button"
                className="tux-modal-cancel-btn"
                disabled={deleting}
                onClick={() => setDocToDelete(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="tux-modal-confirm-delete-btn"
                disabled={deleting}
                onClick={() => void confirmRemoveDocument()}
              >
                {deleting ? "Excluindo…" : "Excluir manual"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
