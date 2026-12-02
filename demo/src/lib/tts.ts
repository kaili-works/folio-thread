// 浏览器内置语音（Web Speech API）。体验版不接 edge-tts / Azure。

export interface Speaker {
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

export function ttsSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function pickVoice(lang: "zh" | "en"): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang === "zh" ? "zh" : "en";
  return (
    voices.find((voice) => voice.lang.toLowerCase().startsWith(prefix) && voice.localService) ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith(prefix))
  );
}

// 长段落会被部分浏览器提前截断，按句子切成不超过 ~180 字的片段
function chunkText(text: string): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[。！？!?；;])/g)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences.length > 0 ? sentences : [text]) {
    if (current && current.length + sentence.length > 180) {
      chunks.push(current);
      current = "";
    }
    current += sentence;
  }
  if (current.trim()) chunks.push(current);
  return chunks;
}

export function createSpeaker(
  texts: string[],
  lang: "zh" | "en",
  handlers: { onEnd?: () => void; onError?: () => void } = {},
): Speaker {
  const synth = window.speechSynthesis;
  const queue = texts.flatMap((text) => chunkText(text));
  const voice = pickVoice(lang);
  let index = 0;
  let cancelled = false;

  const speakNext = () => {
    if (cancelled) return;
    if (index >= queue.length) {
      handlers.onEnd?.();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(queue[index]);
    index += 1;
    utterance.lang = lang === "zh" ? "zh-CN" : "en-US";
    if (voice) utterance.voice = voice;
    utterance.rate = 1;
    utterance.onend = speakNext;
    utterance.onerror = () => {
      if (cancelled) return;
      cancelled = true;
      handlers.onError?.();
    };
    synth.speak(utterance);
  };

  return {
    start: () => {
      cancelled = false;
      synth.cancel();
      index = 0;
      speakNext();
    },
    pause: () => synth.pause(),
    resume: () => synth.resume(),
    stop: () => {
      cancelled = true;
      synth.cancel();
    },
  };
}
