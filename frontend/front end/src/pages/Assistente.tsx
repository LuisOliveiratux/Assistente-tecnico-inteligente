import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import {
  BookOpenText,
  ChevronRight,
  Copy,
  Keyboard,
  Mic,
  MicOff,
  Send,
  Volume2,
  WifiOff,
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
  "Como testar o sinal na CTO?",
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
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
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

  return (
    <div className="home">
      <Aside />
      <main className="content-home tux-home tux-voice-page">
        <Header />
        <div className="tux-page-heading">
          <span className="tux-breadcrumb">Início / Assistente de Voz</span>
          <h1>Assistente de Voz</h1>
          <p>Fale com o Tuxnet ou digite sua dúvida técnica.</p>
        </div>
        <div className="tux-offline-banner">
          <WifiOff />
          <span>
            As respostas usam a base de manuais local. O assistente precisa da
            API e do Ollama acessíveis.
          </span>
        </div>
        <div className="tux-voice-layout">
          <div className="tux-voice-column">
            <section className="tux-card tux-voice-card">
              <h2>Pode falar, técnico!</h2>
              <p>
                Descreva o problema e informe o equipamento que está
                verificando.
              </p>
              <button
                className={`tux-voice-orb ${recording ? "is-recording" : ""}`}
                onClick={() =>
                  recording ? stopVoice(true) : void startVoice()
                }
                disabled={busy}
                aria-label={
                  recording ? "Parar gravação e enviar" : "Iniciar gravação"
                }
              >
                {recording ? <MicOff /> : <Mic />}
              </button>
              <strong>
                {busy
                  ? "Consultando os manuais…"
                  : recording
                    ? "Estou ouvindo…"
                    : "Pronto para ouvir"}
              </strong>
              <small>
                Clique no microfone para começar. A transcrição é exibida na
                conversa.
              </small>
              <div className="tux-voice-capabilities">
                <span>
                  <Mic />
                  Reconhecimento de voz
                </span>
                <span>
                  <BookOpenText />
                  Respostas com fontes
                </span>
                <span>
                  <WifiOff />
                  Documentos offline
                </span>
              </div>
            </section>
            <section className="tux-card tux-voice-suggestions">
              <h2>Experimente perguntar</h2>
              {suggestions.map((question) => (
                <button key={question} onClick={() => setText(question)}>
                  {question}
                  <ChevronRight />
                </button>
              ))}
            </section>
          </div>
          <section className="tux-card tux-chat-panel">
            <div className="tux-row">
              <div>
                <h2>Sua conversa</h2>
                <p>Consulte manuais técnicos e procedimentos da equipe.</p>
              </div>
              <button className="tux-link" onClick={() => {setTurns([]); setConversationId(null);if (conversaParam) setSearchParams({});}}>
                Nova conversa +
              </button>
            </div>
            <div className="tux-chat-messages">
              {!turns.length ? (
                <div className="tux-chat-empty">
                  <BookOpenText />
                  <strong>Suas respostas aparecem aqui</strong>
                  <span>
                    Comece pelo microfone ou envie uma pergunta por texto.
                  </span>
                </div>
              ) : (
                turns.map((turn) => (
                  <article key={turn.id} className="tux-chat-turn">
                    <div className="tux-chat-question">
                      <strong>
                        Você ·{" "}
                        {new Date(turn.at).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </strong>
                      <p>{turn.question}</p>
                    </div>
                    <div className="tux-chat-answer">
                      <div className="tux-row">
                        <strong>
                          <BookOpenText /> Tuxnet
                        </strong>
                        <span>
                          {turn.sources.length
                            ? "Base de manuais"
                            : "Assistente técnico"}
                        </span>
                      </div>
                      <p>{turn.answer}</p>
                      {turn.sources.length > 0 && (
                        <div className="tux-chat-sources">
                          <strong>Fonte da resposta</strong>
                          {turn.sources.map((source, index) => (
                            <small key={index}>
                              {source.metadados.source?.split(/[\\/]/).pop() ||
                                `Documento ${index + 1}`}
                              {source.metadados.page != null
                                ? ` · p. ${source.metadados.page + 1}`
                                : ""}
                            </small>
                          ))}
                        </div>
                      )}
                      <div className="tux-chat-actions">
                        <button onClick={() => speak(turn.answer)}>
                          <Volume2 /> Ouvir resposta
                        </button>
                        <button
                          onClick={() => saveFavorite(turn)}
                          aria-label="Salvar nos favoritos"
                        >
                          ☆
                        </button>
                        <button
                          onClick={() => void copy(turn.answer)}
                          aria-label="Copiar resposta"
                        >
                          <Copy />
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
            <form className="tux-chat-input" onSubmit={submit}>
              <Keyboard />
              <input
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Prefere digitar? Escreva sua dúvida técnica…"
                maxLength={4000}
              />
              <button
                disabled={!text.trim() || busy}
                aria-label="Enviar pergunta"
              >
                <Send />
              </button>
            </form>
          </section>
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
        <p className="tux-voice-footnote">
          Confira as orientações no manual do fabricante. Nunca olhe diretamente
          para a fibra óptica.
        </p>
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
