"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { browserRecognition, canRecord, speechTag, voiceStatus } from "@/lib/voice";
import Icon from "@/components/Icon";

type Mode = "browser" | "server" | null;
const MAX_SECONDS = 30;

/** Speak instead of typing. Uses the browser's speech recognition, else records and sends to the server. */
export function MicButton({ onText, label }: { onText: (text: string) => void; label?: string }) {
  const { t, lang } = useI18n();
  const [mode, setMode] = useState<Mode>(null);
  const [state, setState] = useState<"idle" | "listening" | "working">("idle");
  const [note, setNote] = useState<string | null>(null);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    let alive = true;
    if (browserRecognition()) setMode("browser");
    else if (canRecord()) voiceStatus().then((s) => alive && s.stt && setMode("server"));
    return () => {
      alive = false;
      stopRef.current();
    };
  }, []);

  if (!mode) return null;

  const startBrowser = () => {
    const Rec = browserRecognition();
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = speechTag(lang);
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    rec.onresult = (e) => {
      const said = Array.from(e.results).map((r) => r[0]?.transcript ?? "").join(" ").trim();
      if (said) onText(said);
    };
    rec.onerror = (e) => {
      setNote(e.error === "not-allowed" || e.error === "service-not-allowed" ? t("voice.denied") : e.error === "no-speech" ? t("voice.noSpeech") : t("voice.failed"));
    };
    rec.onend = () => setState("idle");
    stopRef.current = () => rec.abort();
    setState("listening");
    rec.start();
  };

  const startServer = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setNote(t("voice.denied"));
      return;
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    const timer = setTimeout(() => rec.state === "recording" && rec.stop(), MAX_SECONDS * 1000);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      clearTimeout(timer);
      stream.getTracks().forEach((tr) => tr.stop());
      if (!chunks.length) return setState("idle");
      setState("working");
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      const body = new FormData();
      body.append("file", blob, "speech.webm");
      body.append("lang", lang);
      try {
        const res = await fetch("/api/voice/stt", { method: "POST", body });
        if (res.status === 429) setNote(t("voice.limit"));
        else if (!res.ok) setNote(t("voice.failed"));
        else {
          const { text } = (await res.json()) as { text: string };
          if (text?.trim()) onText(text.trim());
          else setNote(t("voice.noSpeech"));
        }
      } catch {
        setNote(t("voice.failed"));
      } finally {
        setState("idle");
      }
    };
    stopRef.current = () => rec.state === "recording" && rec.stop();
    setState("listening");
    rec.start();
  };

  const click = () => {
    setNote(null);
    if (state === "listening") return stopRef.current();
    if (state !== "idle") return;
    if (mode === "browser") startBrowser();
    else startServer();
  };

  const text = state === "listening" ? t("voice.stop") : state === "working" ? t("voice.working") : label ?? t("voice.speak");
  return (
    <span className="mic-wrap">
      <button
        type="button"
        className={`btn secondary mic-btn${state === "listening" ? " live" : ""}`}
        onClick={click}
        disabled={state === "working"}
        aria-pressed={state === "listening"}
        title={t("voice.hint")}
      >
        <Icon name={state === "listening" ? "halt" : "mic"} /> {text}
      </button>
      {state === "listening" && <span className="small-note mic-live" role="status">{t("voice.listening")}</span>}
      {note && <span className="small-note" role="alert">{note}</span>}
    </span>
  );
}
