import { useEffect, useRef, useState } from "react";
import type { SubmitEventHandler } from "react";
import axios from "axios";
import { GrMicrophone } from "react-icons/gr";
import { PiBookOpen } from "react-icons/pi";
import { FiChevronRight, FiDownload, FiStar } from "react-icons/fi";
import { LuNotebookTabs, LuNetwork } from "react-icons/lu";
import Aside from "../componentes/Aside";
import Logo from "../componentes/Logo";
import MascoteHome from "../assets/MascoteHome.jpg";
import imageoffline from "../assets/imageoffline.jpg";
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
    const [mostrarTodas, setMostrarTodas] = useState(false);
    const [soFavoritas, setSoFavoritas] = useState(false);
    const [falhaHistorico, setFalhaHistorico] = useState(false);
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
    const consultasVisiveis = soFavoritas ? historico.filter(item => item.favorita) : historico;
    const mensagemMicrofone = {
        livre: "Toque para iniciar a gravação",
        permissao: "Aguardando permissão do microfone…",
        gravando: "Gravando… toque para parar e enviar",
        audio: "Transcrevendo e consultando os manuais…",
        texto: "Consultando os manuais…",
    }[fase];

    return (
        <div className="home">
            <Aside />
            <main className="content-home tux-home">
                <Header />
                <section className="tux-hero" aria-labelledby="tux-titulo">
                    <div className="tux-hero-copy">
                        <Logo size={62} />
                        <h1 id="tux-titulo">Internet sem dor de <strong>cabeça</strong></h1>
                        <p>Tire dúvidas e consulte orientações para a rede FTTH em um só lugar.</p>
                    </div>
                    <img src={MascoteHome} alt="" />
                </section>

                <div className="tux-grid">
                    <div className="tux-column">
                        <section className="tux-card" aria-labelledby="tux-assistente">
                            <div className="tux-row">
                                <h2 id="tux-assistente">Assistente técnico</h2>
                                {conversationId && (
                                    <button type="button" className="tux-link" onClick={() => { setConversationId(null); setSelecionada(undefined); setTexto(""); }}>
                                        Nova conversa +
                                    </button>
                                )}
                            </div>
                            <p>Faça uma pergunta por voz ou texto.</p>
                            <div className="tux-mic-area">
                                <button type="button" className="tux-mic" onClick={alternarGravacao}
                                    disabled={fase !== "livre" && fase !== "gravando"}
                                    aria-label={fase === "gravando" ? "Parar gravação e enviar" : "Iniciar gravação"}
                                    data-recording={fase === "gravando"}>
                                    <GrMicrophone size={36} aria-hidden="true" />
                                </button>
                                <p role="status">{mensagemMicrofone}</p>
                            </div>

                            <form className="tux-form" onSubmit={enviarTexto}>
                                <label htmlFor="tux-pergunta">Sua pergunta</label>
                                <textarea id="tux-pergunta" ref={entrada} value={texto}
                                    onChange={evento => setTexto(evento.target.value)} rows={3} maxLength={4000}
                                    placeholder="Ex.: Como registrar um rompimento em uma OS?" />
                                <button className="tux-primary" disabled={fase !== "livre" || !texto.trim()}>Enviar pergunta</button>
                            </form>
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
                        </section>

                        <section className="tux-card" ref={lista} tabIndex={-1} aria-labelledby="tux-historico">
                            <div className="tux-row">
                                <h2 id="tux-historico">{soFavoritas ? "Consultas favoritas" : "Últimas consultas"}</h2>
                                {soFavoritas ? (
                                    <button className="tux-link" onClick={() => setSoFavoritas(false)}>Voltar ao histórico</button>
                                ) : consultasVisiveis.length > 3 && (
                                    <button className="tux-link" onClick={() => setMostrarTodas(!mostrarTodas)}>
                                        {mostrarTodas ? "Mostrar menos" : "Ver todas"}
                                    </button>
                                )}
                            </div>
                            {falhaHistorico && <p role="status">O navegador não conseguiu salvar o histórico.</p>}
                            {consultasVisiveis.length === 0 ? (
                                <p>{soFavoritas ? "Você ainda não salvou consultas favoritas." : "Suas consultas aparecerão aqui."}</p>
                            ) : (
                                <ul className="tux-history">
                                    {consultasVisiveis.slice(0, mostrarTodas || soFavoritas ? maxConsultas : 3).map(item => (
                                        <li key={item.id}>
                                            <button onClick={() => {
                                                setSelecionada(item.id);
                                                window.requestAnimationFrame(() => document.getElementById("tux-resposta")?.focus());
                                            }}>
                                                <span>{item.pergunta}<small>{new Date(item.data).toLocaleString("pt-BR")}</small></span>
                                                <FiChevronRight aria-hidden="true" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </div>

                    <div className="tux-column">
                        <section className="tux-card" aria-labelledby="tux-acesso">
                            <h2 id="tux-acesso">Acesso rápido</h2>
                            <div className="tux-shortcuts">
                                <Link to="/manuais">
                                    <PiBookOpen /><span>Manuais técnicos<small>Documentos da rede FTTH</small></span><FiChevronRight />
                                </Link>
                                <button onClick={() => sugerir("Qual é o procedimento para registrar um rompimento de fibra na OS?")}>
                                    <LuNotebookTabs /><span>Procedimentos<small>Prepare uma consulta sobre rompimentos</small></span><FiChevronRight />
                                </button>
                                <button onClick={() => sugerir("Quais verificações devo fazer quando uma ONU não sincroniza?")}>
                                    <LuNetwork /><span>Equipamentos<small>Prepare uma consulta sobre ONUs</small></span><FiChevronRight />
                                </button>
                                <button onClick={() => {
                                    setSoFavoritas(true);
                                    lista.current?.focus();
                                }}>
                                    <FiStar /><span>Favoritos<small>Reabra suas consultas salvas</small></span><FiChevronRight />
                                </button>
                            </div>
                        </section>

                        <section className="tux-download" id="tux-manuais">
                            <div>
                                <h2>Manuais técnicos</h2>
                                <p>Acesse seus manuais e salve-os para consultar em campo.</p>
                                <Link className="tux-primary" to="/manuais"><FiDownload /> Abrir biblioteca</Link>
                            </div>
                            <img src={imageoffline} alt="" loading="lazy" />
                        </section>
                    </div>
                </div>
            </main>
        </div>
    );
}

// import Aside from "../componetes/Aside";
// import "./Home.css";
// import { RiWifiOffLine } from "react-icons/ri";
// import { GoPerson } from "react-icons/go";
// import { IoIosArrowForward } from "react-icons/io";
// import Logo from'../componetes/Logo'
// import MascoteHome from "../assets/MascoteHome.jpg";
// import imageoffline from "../assets/imageoffline.jpg";
// import { LuNotebookTabs, LuNotebookText } from "react-icons/lu";
// import { GrMicrophone } from "react-icons/gr";
// import { PiBookOpen } from "react-icons/pi";
// import { FaRegStar } from "react-icons/fa6";
// import { AiOutlineCluster } from "react-icons/ai";
// import { FiDownload } from "react-icons/fi";
// import { useEffect, useRef, useState } from "react";
// import axios from "axios";

// interface Pergunta {
//     pergunta: string;
// }

// function Home() {
//     const [gravando, setGravando] = useState(false);
// const [processando, setProcessando] = useState(false);
// const [transcricao, setTranscricao] = useState("");
// const [resposta, setResposta] = useState<string | null>(null);
// const [erro, setErro] = useState("");

// const gravadorRef = useRef<MediaRecorder | null>(null);
// const partesAudioRef = useRef<Blob[]>([]);
// const streamRef = useRef<MediaStream | null>(null);

// // Envia o áudio para o FastAPI
// const enviarAudio = async (audio: Blob) => {
//     setProcessando(true);
//     setErro("");

//     try {
//         const formData = new FormData();

//         formData.append(
//             "audio",
//             audio,
//             "gravacao.webm"
//         );

//         const respostaAPI = await axios.post(
//             "http://127.0.0.1:8000/api/assistente/audio",
//             formData
//         );

//         setTranscricao(respostaAPI.data.transcricao);

//         if (respostaAPI.data.resposta) {
//             setResposta(respostaAPI.data.resposta);
//         }

//     } catch (error) {
//         console.error("Erro no envio:", error);
//         setErro("Não foi possível processar o áudio.");
//     } finally {
//         setProcessando(false);
//     }
// };

// // Inicia a gravação
// const iniciarGravacao = async () => {
//     try {
//         setErro("");
//         setTranscricao("");
//         setResposta(null);

//         const stream = await navigator.mediaDevices.getUserMedia({
//             audio: true
//         });

//         streamRef.current = stream;

//         const tipoAudio = MediaRecorder.isTypeSupported(
//             "audio/webm"
//         ) ? "audio/webm" : "";

//         const gravador = new MediaRecorder(
//             stream,
//             tipoAudio ? { mimeType: tipoAudio } : undefined
//         );

//         gravadorRef.current = gravador;
//         partesAudioRef.current = [];

//         gravador.ondataavailable = (evento) => {
//             if (evento.data.size > 0) {
//                 partesAudioRef.current.push(evento.data);
//             }
//         };

//         gravador.onstop = async () => {
//             const audio = new Blob(
//                 partesAudioRef.current,
//                 { type: gravador.mimeType }
//             );

//             stream.getTracks().forEach(track => track.stop());
//             streamRef.current = null;

//             if (audio.size > 0) {
//                 await enviarAudio(audio);
//             }
//         };

//         gravador.start();
//         setGravando(true);

//     } catch (error) {
//         console.error("Erro ao acessar microfone:", error);
//         streamRef.current?.getTracks().forEach(
//             track => track.stop()
//         );
//         streamRef.current = null;
//         setErro("Não foi possível acessar o microfone.");
//         }
//     };

//     // Finaliza a gravação
//     const pararGravacao = () => {
//         const gravador = gravadorRef.current;

//         if (gravador?.state === "recording") {
//             gravador.stop();
//         }

//         setGravando(false);
//     };

//     // Controla o clique no botão
//     const controlarMicrofone = () => {
//         if (processando) return;

//         if (gravando) {
//             pararGravacao();
//         } else {
//             iniciarGravacao();
//         }
//     };

//     // Libera o microfone ao desmontar a página
//     useEffect(() => {
//         return () => {
//             streamRef.current?.getTracks().forEach(
//                 track => track.stop()
//             );
//         };
//     }, []);

//     return (
//         <main className="home">
//             <Aside />
//             <div className="content-home">
//                 <header className="header-home">
//                     <button
//                         style={{
//                             backgroundColor: "#EEE7FE",
//                             gap: "10px",
//                             width: "20%",
//                             height: "35px",
//                             borderRadius: "20px",
//                             border: "none",
//                             display: "flex",
//                             alignItems: "center",
//                             justifyContent: "space-evenly",
//                             fontFamily: "sans-serif",
//                             fontSize: "16px",
//                         }}
//                     >

//                         <RiWifiOffLine style={{ color: "red" }} /> Modo offline
//                     </button>
//                     <button
//                         style={{
//                             backgroundColor: "#fff",
//                             gap: "10px",
//                             width: "20%",
//                             height: "35px",
//                             borderRadius: "20px",
//                             border: "1px solid #ccc",
//                             display: "flex",
//                             alignItems: "center",
//                             justifyContent: "space-evenly",
//                             fontFamily: "sans-serif",
//                             fontSize: "16px",
//                             margin: "6px",
//                         }}
//                     >

//                         <GoPerson style={{ fontSize: "20px" }} /> Técnico FTTH
//                         <IoIosArrowForward />
//                     </button>
//                 </header>
//                 <div className="painel-home">
//                     <div className="painel-home-textos">
//                         <section>
//                             <Logo size={70}/>
//                         </section>
//                         <section>
//                             <h2
//                                 style={{
//                                     fontSize: "30px",
//                                     display: "flex",
//                                     alignItems: "left",
//                                     fontFamily: "Arial",
                                    
//                                 }}
//                             >

//                                 Internet <br></br>sem dor de
//                             </h2>
//                             <b style={{ fontSize: "30px", fontFamily: "Arial" , fontWeight: "bold"}}>cabeça</b>
//                         </section>
//                         <section>
//                             <p style={{ fontSize: "15px" }}>
//                                 Tire suas dúvidas, resolva problemas e <br></br> tenha acesso
//                                 aos principais manuais <br></br> técnicos, tudo em um só lugar.
//                             </p>
//                         </section>
//                     </div>
//                     <div className="img-home">
//                         <img
//                             className="img-landingpage"
//                             src={MascoteHome}
//                             alt="Logo do Tuxnet"
//                             style={{ width: "100%", height: "100%", objectFit: "cover", backgroundImage: `url(${MascoteHome})`, backgroundSize: "cover", backgroundPosition: "center" }}
//                         />
//                     </div>
//                 </div>
//                 <div
//                     className="section-home"
//                     style={{
//                         marginTop: "20px",
//                         display: "flex",
//                         gap: "20px",
//                         flexWrap: "wrap",
//                         marginBottom: "20px",
//                     }}
//                 >
//                     <div
//                         style={{
//                             border: "1px solid #ccc",
//                             borderRadius: "10px",
//                             padding: "20px",
//                             width: "42%",
//                             height: "350px",
//                             display: "flex",
//                             flexDirection: "column",
//                         }}
//                     >
//                         <h3> Assistente de voz</h3>
//                         <p>
//                             <br></br>Como posso ajudar você hoje?
//                         </p>
//                         <div
//                             style={{
//                                 display: "flex",
//                                 justifyContent: "center",
//                                 alignItems: "center",
//                                 marginTop: "20px",
//                                 width: "100%",
//                                 height: "100%",
//                             }}
//                         >
//                             <div className="area-microfone">
//                                 <button
//                                     type="button"
//                                     onClick={controlarMicrofone}
//                                     disabled={processando}
//                                     className={`botao-microfone ${gravando ? "gravando" : ""}`}
//                                     aria-label={
//                                         gravando ? "Parar gravação" : "Iniciar gravação"
//                                     }
//                                 >
//                                     <GrMicrophone size={40} />
//                                 </button>

//                                 <p>
//                                     {processando
//                                         ? "Processando áudio..."
//                                         : gravando
//                                             ? "Gravando... Clique para parar"
//                                             : "Clique para falar"}
//                                 </p>

//                                 {transcricao && (
//                                     <div className="resultado-audio">
//                                         <h4>Você disse:</h4>
//                                         <p>{transcricao}</p>
//                                     </div>
//                                 )}

//                                 {resposta && (
//                                     <div className="resultado-audio">
//                                         <h4>Resposta do assistente:</h4>
//                                         <p>{resposta}</p>
//                                     </div>
//                                 )}

//                                 {erro && <p role="alert">{erro}</p>}

//                             </div>
//                         </div>
//                         <div
//                             className="Home-features"
//                             style={{
//                                 display: "flex",
//                                 justifyContent: "space-between",
//                                 gap: "10px",
//                                 backgroundColor: "#F4F2FF",
//                                 margin: "16px, 4px, 16px,10px",
//                                 borderRadius: "10px",
//                                 padding: "10px",
//                             }}
//                         >
//                             <p>
//                                 <GrMicrophone style={{ fontSize: "20px", color: "#4E1192" }} />
//                                 Reconhecimento de voz offline
//                             </p>
//                             <p>
//                                 <LuNotebookText
//                                     style={{ fontSize: "20px", color: "#4E1192" }}
//                                 />
//                                 Respostas baseadas em manuais técnicos
//                             </p>
//                             <p>
//                                 <RiWifiOffLine style={{ fontSize: "20px", color: "#4E1192" }} />
//                                 Funciona sem internet
//                             </p>
//                         </div>
//                     </div>
//                     <div
//                         className="acesso-rapido-home"
//                         style={{
//                             border: "1px solid #ccc",
//                             borderRadius: "10px",
//                             padding: "20px",
//                             width: "45%",
//                             height: "350px",
//                             display: "flex",
//                             flexDirection: "column",
//                             gap: "10px",
//                         }}
//                     >
//                         <h3>Acesso rápido</h3>
//                         <div>

//                             <PiBookOpen
//                                 style={{
//                                     fontSize: "24px",
//                                     color: "#4E1192",
//                                     backgroundColor: "#F4F2FF",
//                                     padding: "10px",
//                                     borderRadius: "10px",
//                                 }}
//                             />
//                             <section>
//                                 <h5>Manuais Técnicos</h5>
//                                 <p>Principais documentos de rede FTTH</p>
//                             </section>
//                         </div>
//                         <div>
//                             <LuNotebookTabs style={{ fontSize: "24px", color: "#4E1192", backgroundColor: "#F4F2FF", padding: "10px", borderRadius: "10px" }} />
//                             <section>
//                                 <h5>Procedimentos</h5>
//                                 <p>Passo a passo para as principais ocorrências</p>
//                             </section>
//                         </div>
//                         <div>

//                             <AiOutlineCluster
//                                 style={{
//                                     fontSize: "24px",
//                                     color: "#4E1192",
//                                     backgroundColor: "#F4F2FF",
//                                     padding: "10px",
//                                     borderRadius: "10px",
//                                 }}
//                             />
//                             <section>
//                                 <h5>Equipamentos</h5>
//                                 <p>Informações sobre equipamentos</p>
//                             </section>
//                         </div>
//                         <div>

//                             <FaRegStar
//                                 style={{
//                                     fontSize: "24px",
//                                     color: "#4E1192",
//                                     backgroundColor: "#F4F2FF",
//                                     padding: "10px",
//                                     borderRadius: "10px",
//                                 }}
//                             />
//                             <section>
//                                 <h5>Favoritos</h5>
//                                 <p>Salve seus conteúdos favoritos</p>
//                             </section>
//                         </div>
//                     </div>
//                     <div
//                         style={{
//                             border: "1px solid #ccc",
//                             borderRadius: "10px",
//                             padding: "20px",
//                             width: "40%",
//                             height: "350px",
//                             display: "flex",
//                             flexDirection: "column",
//                         }}
//                     >
//                         <h2>Últimas consultas</h2>
//                         <div></div>
//                     </div>
//                     <div className="download-home">
//                         <div style={{ display: "flex", flexDirection: "column", gap: "10px", color:"#fff"}}>
//                             <h2>Contéudo sempre <br></br>com você</h2>
//                             <p>Baixe os manuais e deixe tudo <br></br> disponível offline</p>
//                             <button className="button-landingpage"> <FiDownload /> Baixar Conteúdo</button>
//                         </div>
//                         <div>
//                             <img
//                                 className="img-landingpage"
//                                 src={imageoffline}
//                                 alt="offline"
//                             />
//                         </div>

//                     </div>
//                 </div>
//             </div>
//         </main>
//     );
// }
// export default Home;
