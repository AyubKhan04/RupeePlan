// Voice helpers. The browser's own speech features come first because they are free
// and nothing leaves the device for some browsers. If they are missing, and the server
// has a Sarvam key set, we fall back to /api/voice/*. With neither, the buttons hide.

import { getJSON } from "./api";

export type VoiceStatus = { stt: boolean; tts_langs: string[] };

let statusPromise: Promise<VoiceStatus> | null = null;

export function voiceStatus(): Promise<VoiceStatus> {
  if (!statusPromise) {
    statusPromise = getJSON<VoiceStatus>("/api/voice/status").catch(() => ({ stt: false, tts_langs: [] }));
  }
  return statusPromise;
}

/** BCP 47 tag the browser speech engines expect. Odia is "or" for us and "od" for Sarvam. */
export function speechTag(lang: string): string {
  return `${lang === "en" ? "en" : lang}-IN`;
}

type RecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export function browserRecognition(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function canRecord(): boolean {
  return typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** A browser voice for this language, if the computer has one installed. */
export function browserVoice(lang: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const tag = speechTag(lang).toLowerCase();
  const short = lang.toLowerCase();
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase().replace("_", "-") === tag) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(short + "-") || v.lang.toLowerCase() === short) ??
    null
  );
}

/** Voices load late in Chrome; wait for them once. */
export function voicesReady(): Promise<void> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve();
  if (window.speechSynthesis.getVoices().length) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => resolve();
    window.speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1200);
  });
}

/** Text to read aloud: strip emoji and squeeze spaces so engines don't spell them out. */
export function speakable(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1500);
}
