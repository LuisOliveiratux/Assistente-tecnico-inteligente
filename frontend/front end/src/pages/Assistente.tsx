import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import {
  BookOpenText,
  Copy,
  History,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Star,
  Volume2,
  X,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import type { Consulta, Fonte } from "../hooks/types";
import { api } from "../lib/api";
import Aside from "../componentes/Aside";
import Header from "../componentes/Header";
import "./Home.css";
import "./Assistente.css";

type Answer = { resposta: string; transcricao?: string; fontes?: Fonte[]; conversation_id?: string };
type ConversationMessage = {
  id?: string;
  role: "user" | "assistant" | string;
  content: string;
  sources?: Fonte[] | null;
  created_at: string;
};
type ConversationDetail = {
  id: string;
  title: string;
  messages: ConversationMessage[];
};
type ConversationSummary = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};
type Turn = {
  id: string;
  question: string;
  answer: string;
  sources: Fonte[];
  at: string;
  origin: "voice" | "text";
};
const suggestions = [
  "ONU com LED LOS vermelho",
  "Passo a passo de uma fusão",
];
const getDetail = (error: unknown) =>
  axios.isAxiosError(error) && typeof error.response?.data?.detail === "string"
    ? error.response.data.detail
    : "Não foi possível consultar o assistente. Verifique a API e tente novamente.";

function messagesToTurns(messages: ConversationMessage[]): Turn[] {
  const result: Turn[] = [];
  for (const msg of messages) {
    if (msg.role === "user") {
      result.push({
        id: msg.id ?? crypto.randomUUID(),
        question: msg.content,
        answer: "",
        sources: [],
        at: msg.created_at,
        origin: "text",
      });
    } else if (msg.role === "assistant") {
      const sources = Array.isArray(msg.sources) ? msg.sources : [];
      const last = result[result.length - 1];
      if (last && !last.answer) {
        last.answer = msg.content;
        last.sources = sources;
      } else {
        result.push({
          id: msg.id ?? crypto.randomUUID(),
          question: "",
          answer: msg.content,
          sources,
          at: msg.created_at,
          origin: "text",
        });
      }
    }
  }
  return result;
}

export default function Assistente() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const conversaParam = searchParams.get("conversa");
  const historyKey = `tuxnet-consultas-v1:${user?.id ?? "local"}`;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [recentConversations, setRecentConversations] = useState<ConversationSummary[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [railOpen, setRailOpen] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const sendAfterStop = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      recorder.current?.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
      window.speechSynthesis?.cancel();
    },
    [],
  );
  
  useEffect(() => {
    if (!conversaParam) return;
    let active = true;
    api
      .get<ConversationDetail>(`/conversations/${conversaParam}`)
      .then(({ data }) => {
        if (!active) return;
        setConversationId(data.id);
        setTurns(messagesToTurns(data.messages ?? []));
        setError("");
      })
      .catch((err) => {
        if (active) setError(getDetail(err));
      });
    return () => {
      active = false;
    };
  }, [conversaParam]);

  useEffect(() => {
    let active = true;
    api
      .get<{ items: ConversationSummary[] }>("/conversations")
      .then(({ data }) => {
        if (active) setRecentConversations(data.items ?? []);
      })
      .catch(() => {
        if (active) setRecentConversations([]);
      });
    return () => {
      active = false;
    };
  }, [conversationId]);

  async function ask(question: string, origin: "voice" | "text", audio?: Blob) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      if (audio)
        form.append(
          "audio",
          audio,
          `pergunta.${audio.type.includes("mp4") ? "mp4" : "webm"}`,
        );
      if (origin === "voice" && conversationId)
        form.append("conversation_id", conversationId);
      const { data } = await api.post<Answer>(
        origin === "voice" ? "/assistente/audio" : "/assistente/perguntar",
        origin === "voice" ? form : {
          pergunta: question,
          ...(conversationId ? { conversation_id: conversationId } : {}),
        },
      );
      if (data.conversation_id) setConversationId(data.conversation_id);
      const finalQuestion =
        origin === "voice" ? (data.transcricao ?? question) : question;
      const turn: Turn = {
        id: crypto.randomUUID(),
        question: finalQuestion,
        answer: data.resposta,
        sources: data.fontes ?? [],
        at: new Date().toISOString(),
        origin,
      };
      setTurns((current) => [...current, turn]);
      
    } catch (err) {
      setError(getDetail(err));
    } finally {
      setBusy(false);
    }
  }

  async function startVoice() {
    setError("");
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "Seu navegador não oferece gravação de áudio. Use o campo de texto.",
      );
      return;
    }
    try {
      const currentStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      stream.current = currentStream;
      const mediaRecorder = new MediaRecorder(currentStream);
      recorder.current = mediaRecorder;
      chunks.current = [];
      sendAfterStop.current = true;
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks.current, {
          type: mediaRecorder.mimeType || "audio/webm",
        });
        window.clearTimeout(timer.current);
        currentStream.getTracks().forEach((track) => track.stop());
        stream.current = null;
        recorder.current = null;
        setRecording(false);
        if (sendAfterStop.current && blob.size) void ask("", "voice", blob);
      };
      mediaRecorder.start();
      setRecording(true);
      timer.current = window.setTimeout(() => stopVoice(true), 60_000);
    } catch (err) {
      setError(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Permita o uso do microfone no navegador ou envie uma pergunta por texto."
          : "Não foi possível iniciar a gravação.",
      );
    }
  }
  function stopVoice(send: boolean) {
    if (!recorder.current) return;
    sendAfterStop.current = send;
    if (recorder.current.state !== "inactive") recorder.current.stop();
    else {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      setRecording(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = text.trim();
    if (!question || busy) return;
    setText("");
    void ask(question, "text");
  }
  function saveFavorite(turn: Turn) {
    try {
      const current: unknown = JSON.parse(
        localStorage.getItem(historyKey) ?? "[]",
      );
      const list = Array.isArray(current) ? (current as Consulta[]) : [];
      const match = list.find(
        (item) => item.pergunta === turn.question && item.data === turn.at,
      );
      if (match) {
        match.favorita = true;
        localStorage.setItem(historyKey, JSON.stringify(list));
        setNotice("Orientação salva nos favoritos.");
      } else
        setNotice(
          "Consulta registrada no histórico; abra o histórico para salvá-la nos favoritos.",
        );
    } catch {
      setNotice("Não foi possível salvar neste dispositivo.");
    }
  }
  function speak(answer: string) {
    if (!("speechSynthesis" in window)) {
      setError("Este navegador não oferece leitura de resposta.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(answer);
    utterance.lang = "pt-BR";
    window.speechSynthesis.speak(utterance);
  }
  async function copy(textToCopy: string) {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setNotice("Resposta copiada.");
    } catch {
      setError("Não foi possível copiar a resposta.");
    }
  }

  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  const startYesterday = new Date(startToday);
  startYesterday.setDate(startYesterday.getDate() - 1);
  const todayConversations = recentConversations.filter(
    (conv) => new Date(conv.updated_at || conv.created_at).getTime() >= startToday.getTime(),
  );
  const yesterdayConversations = recentConversations.filter((conv) => {
    const t = new Date(conv.updated_at || conv.created_at).getTime();
    return t >= startYesterday.getTime() && t < startToday.getTime();
  });
  const olderConversations = recentConversations.filter(
    (conv) => new Date(conv.updated_at || conv.created_at).getTime() < startYesterday.getTime(),
  );

  function startNewConversation() {
    setTurns([]);
    setConversationId(null);
    setRailOpen(false);
    if (conversaParam) setSearchParams({});
  }

  function renderRailItem(conv: ConversationSummary) {
    const ativa = (conversationId ?? conversaParam) === conv.id;
    return (
      <li key={conv.id}>
        <button
          type="button"
          className={`tux-voice-rail-item ${ativa ? "is-active" : ""}`}
          onClick={() => {
            setSearchParams({ conversa: conv.id });
            setRailOpen(false);
          }}
        >
          <MessageSquare size={16} aria-hidden="true" />
          <span>
            <strong>{conv.title}</strong>
            <small>
              {new Date(conv.updated_at || conv.created_at).toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
              })}
            </small>
          </span>
        </button>
      </li>
    );
  }


  return (
    <div className="home">
      <Aside />
      <main className="content-home tux-home tux-voice-page tux-voice-shell">
        <Header
          mobileTitle="Assistente de Voz"
          mobileAction={
            <div className="tux-voice-mobile-actions">
              <button
                type="button"
                className="tux-voice-history-btn"
                aria-label="Histórico de conversas"
                onClick={() => setRailOpen(true)}
              >
                <History size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="tux-voice-mobile-new"
                onClick={startNewConversation}
              >
                + Nova
              </button>
            </div>
            }
        />
        <div className="tux-voice-layout-v2">
          {railOpen && (
            <div
              className="tux-voice-backdrop"
              aria-hidden="true"
              onClick={() => setRailOpen(false)}
            />
          )}
          <aside className={`tux-voice-rail${railOpen ? " is-open" : ""}`} aria-label="Conversas recentes">
            <div className="tux-voice-rail-mobile-head">
              <strong>Tuxnet</strong>
              <button
                type="button"
                className="tux-voice-rail-close"
                aria-label="Fechar histórico"
                onClick={() => setRailOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              className="tux-voice-new"
              onClick={startNewConversation}
            >
              + Nova conversa
            </button>
            {recentConversations.length === 0 ? (
              <p className="tux-voice-rail-empty">Nenhuma conversa salva ainda.</p>
            ) : (
              <div className="tux-voice-rail-groups">
                {todayConversations.length > 0 && (
                  <section>
                    <span className="tux-voice-rail-title">HOJE</span>
                    <ul className="tux-voice-rail-list">{todayConversations.map(renderRailItem)}</ul>
                  </section>
                )}
                {yesterdayConversations.length > 0 && (
                  <section>
                    <span className="tux-voice-rail-title">ONTEM</span>
                    <ul className="tux-voice-rail-list">{yesterdayConversations.map(renderRailItem)}</ul>
                  </section>
                )}
                {olderConversations.length > 0 && (
                  <section>
                    <span className="tux-voice-rail-title">ANTERIORES</span>
                    <ul className="tux-voice-rail-list">{olderConversations.map(renderRailItem)}</ul>
                  </section>
                )}
              </div>
            )}
          </aside>

          <section className="tux-voice-main">
            <div className="tux-chat-messages-v2">
              {!turns.length ? (
                <div className="tux-chat-empty">
                  <BookOpenText />
                  <strong>Suas respostas aparecem aqui</strong>
                  <span>
                    Comece pelo botão Ouvir ou envie uma pergunta por texto.
                  </span>
                </div>
              ) : (
                turns.map((turn) => (
                  <article key={turn.id} className="tux-chat-turn">
                    <div className="tux-chat-question-v2">
                      {turn.origin === "voice" && <Mic size={16} aria-hidden="true" />}
                      <p>{turn.question}</p>
                    </div>
                    <div className="tux-chat-answer-v2">
                      <div className="tux-chat-answer-head">
                        <strong>
                          <span className="tux-sparkle-icon">
                            <Sparkles size={15} aria-hidden="true" />
                          </span>
                          Orientação do Tuxnet
                        </strong>
                        <div className="tux-chat-head-actions">
                          <button
                            type="button"
                            onClick={() => speak(turn.answer)}
                            aria-label="Ouvir resposta"
                            title="Ouvir resposta"
                          >
                            <Volume2 size={17} />
                          </button>
                          <button
                            type="button"
                            onClick={() => saveFavorite(turn)}
                            aria-label="Salvar nos favoritos"
                            title="Salvar nos favoritos"
                          >
                            <Star size={17} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void copy(turn.answer)}
                            aria-label="Copiar resposta"
                            title="Copiar resposta"
                          >
                            <Copy size={16} />
                          </button>
                        </div>
                      </div>
                      <p className="tux-chat-answer-text">{turn.answer}</p>
                      {turn.sources.length > 0 && (
                        <div className="tux-chat-sources-v2">
                          <span className="tux-sources-label">Fontes:</span>
                          {turn.sources.map((source, index) => (
                            <span key={index} className="tux-source-pill">
                              {source.metadados.source?.split(/[\/]/).pop() ||
                                `Documento ${index + 1}`}
                              {source.metadados.page != null
                                ? ` · p. ${source.metadados.page + 1}`
                                : ""}
                            </span>
                          ))}
                        </div>
                      )}
                      
                    </div>
                  </article>
                ))
              )}
            </div>
              {error && (
              <p className="tux-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="tux-success" role="status">
                {notice}
              </p>
            )}

            <div className="tux-voice-footer">
              <div className="tux-voice-chips">
                {suggestions.map((question) => (
                  <button key={question} type="button" onClick={() => setText(question)}>
                    {question}
                  </button>
                ))}
              </div>
              <form className="tux-chat-composer-v2" onSubmit={submit}>
                <input
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="Fale ou digite sua dúvida..."
                  maxLength={4000}
                />
                <button
                  type="button"
                  className={`tux-listen-btn ${recording ? "is-recording" : ""}`}
                  onClick={() => (recording ? stopVoice(true) : void startVoice())}
                  disabled={busy}
                  aria-label={recording ? "Parar gravação e enviar" : "Ouvir"}
                >
                  {recording ? <MicOff size={16} /> : <Mic size={16} />}
                  <span className="tux-listen-label">{recording ? "Parar" : "Ouvir"}</span>
                </button>
                <button
                  type="submit"
                  className="tux-send-round"
                  disabled={!text.trim() || busy}
                  aria-label="Enviar pergunta"
                >
                  <Send size={17} />
                </button>
              </form>
              <p className="tux-voice-footnote">
                Confira as orientações no manual do fabricante. Nunca olhe diretamente
                para a fibra óptica.
              </p>
            </div>
          </section>
        </div>
        {recording && (
          <div
            className="tux-listening-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Gravação em andamento"
          >
            <span className="tux-listening-brand">Tuxnet</span>
            <strong>Ouvindo…</strong>
            <p>
              Fale com naturalidade, como se estivesse conversando com um
              colega.
            </p>
            <div className="tux-listening-rings">
              <span>
                <Mic />
              </span>
            </div>
            <button className="tux-secondary" onClick={() => stopVoice(false)}>
              Cancelar
            </button>
            <small>
              O áudio será enviado à API local após parar a gravação.
            </small>
          </div>
        )}
      </main>
    </div>
  );
}
