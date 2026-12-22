"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { browserVoice, speakable, speechTag, voicesReady, voiceStatus } from "@/lib/voice";
import Icon from "@/components/Icon";

type Source = "browser" | "server" | null;

/** "Read aloud" button. Browser voice if the computer has one for this language, else the server's. */
export function ReadAloud({ text }: { text: string | (() => string) }) {
  const { t, lang } = useI18n();
  const [source, setSource] = useState<Source>(null);
  const [playing, setPlaying] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let alive = true;
    setSource(null);
    voicesReady().then(async () => {
      if (!alive) return;
      if (browserVoice(lang)) return setSource("browser");
      const s = await voiceStatus();
      if (alive) setSource(s.tts_langs.includes(lang) ? "server" : null);
    });
    return () => {
      alive = false;
    };
  }, [lang]);

  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  function stop() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    audioRef.current?.pause();
    setPlaying(false);
  }

  if (!source) return null;

  const play = async () => {
    setNote(null);
    if (playing) return stop();
    const words = speakable(typeof text === "function" ? text() : text);
    if (!words) return;
    if (source === "browser") {
      const u = new SpeechSynthesisUtterance(words);
      u.lang = speechTag(lang);
      const v = browserVoice(lang);
      if (v) u.voice = v;
      u.rate = 0.95;
      u.onend = () => setPlaying(false);
      u.onerror = () => setPlaying(false);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      setPlaying(true);
      return;
    }
    setPlaying(true);
    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: words, lang }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setPlaying(false);
      };
      await audio.play();
    } catch (e) {
      setNote(String(e).includes("429") ? t("voice.limit") : t("voice.failed"));
      setPlaying(false);
    }
  };

  return (
    <span className="read-aloud no-print">
      <button type="button" className="btn secondary small" onClick={play} aria-pressed={playing}>
        <Icon name={playing ? "halt" : "speaker"} /> {playing ? t("voice.stopReading") : t("voice.read")}
      </button>
      {note && <span className="small-note" role="alert">{note}</span>}
    </span>
  );
}
