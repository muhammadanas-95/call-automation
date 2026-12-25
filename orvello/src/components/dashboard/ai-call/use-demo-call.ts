"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { finishDemoCall, startDemoCall } from "@/app/dashboard/actions";
import { REPLIES, SAY, type Lang, type LineKey, type Reply } from "@/lib/demo/script";
import type { Analysis, CallPhase, Outcome, TranscriptLine, useVoiceCall } from "./use-voice-call";

type Call = ReturnType<typeof useVoiceCall>;

/** Speaks with the browser's own voice; without one for the language, waits about as long as reading takes. */
function speak(text: string, lang: Lang, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis as SpeechSynthesis | undefined;
    const voice = synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    const readingTime = Math.min(9000, 1200 + text.length * 45);
    let timer = 0;
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      resolve();
    };
    const stop = () => {
      synth?.cancel();
      done();
    };
    signal.addEventListener("abort", stop);
    if (synth && voice) {
      const line = new SpeechSynthesisUtterance(text);
      line.voice = voice;
      line.lang = voice.lang;
      line.onend = done;
      line.onerror = done;
      synth.speak(line);
      timer = window.setTimeout(stop, readingTime * 3); // some browsers never fire onend
    } else {
      timer = window.setTimeout(done, readingTime);
    }
  });
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Demo stand-in for useVoiceCall: the visitor picks the customer's replies, no microphone or AI service. */
export function useDemoCall(orderId: number): Call & { replies: { key: string; text: string }[]; reply: (key: string) => void } {
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [outcome, setOutcome] = useState<{ outcome: Outcome; saved: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>("en");
  const [options, setOptions] = useState<Reply[]>([]);

  const abort = useRef<AbortController | null>(null);
  const startedAt = useRef(0);
  const said = useRef<LineKey[]>([]);
  const lineId = useRef(0);

  useEffect(() => {
    window.speechSynthesis?.getVoices(); // starts loading the voice list
    return () => abort.current?.abort();
  }, []);

  const add = (role: TranscriptLine["role"], text: string) =>
    setTranscript((t) => [...t, { id: ++lineId.current, role, text }]);

  const save = useCallback(
    (language: Lang) => finishDemoCall(orderId, language, said.current, (Date.now() - startedAt.current) / 1000),
    [orderId],
  );

  const fail = (err: unknown) => {
    abort.current?.abort();
    setOptions([]);
    setPhase("error");
    setError(err instanceof Error ? err.message : "Could not start the call.");
  };

  const start = async (language: Lang = "en") => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const { signal } = controller;
    said.current = [];
    setLang(language);
    setTranscript([]);
    setAnalysis(null);
    setOutcome(null);
    setError(null);
    setOptions([]);
    setPhase("connecting");
    try {
      const { greeting } = await startDemoCall(orderId, language);
      if (signal.aborted) return;
      startedAt.current = Date.now();
      add("agent", greeting);
      setPhase("speaking");
      setOptions(REPLIES.greeting ?? []);
      await speak(greeting, language, signal);
      if (!signal.aborted) setPhase("listening");
    } catch (err) {
      if (!signal.aborted) fail(err);
    }
  };

  const reply = async (key: string) => {
    const choice = options.find((o) => o.key === key);
    if (!choice) return;
    // Answering while the agent talks interrupts it, as on a real call.
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const { signal } = controller;
    setOptions([]);
    said.current = [...said.current, choice.key];
    add("customer", SAY[lang][choice.key]);
    setPhase("thinking");
    try {
      await pause(700);
      if (signal.aborted) return;
      setAnalysis({ intent: choice.intent, stage: choice.stage, language: lang });
      if (choice.outcome) {
        await save(lang);
        setOutcome({ outcome: choice.outcome, saved: true });
        if (signal.aborted) return;
      }
      const answer = SAY[lang][choice.answer];
      add("agent", answer);
      setPhase("speaking");
      setOptions(REPLIES[choice.answer] ?? []);
      await speak(answer, lang, signal);
      if (!signal.aborted) setPhase(choice.outcome ? "ended" : "listening");
    } catch (err) {
      if (!signal.aborted) fail(err);
    }
  };

  const hangup = async () => {
    const connected = phase !== "connecting";
    abort.current?.abort();
    setOptions([]);
    try {
      if (connected && !outcome) await save(lang);
      setPhase("ended");
    } catch (err) {
      fail(err);
    }
  };

  return {
    phase, transcript, analysis, outcome, error, hangup, start, reply,
    replies: phase === "listening" || phase === "speaking" ? options.map(({ key }) => ({ key, text: SAY[lang][key] })) : [],
    metrics: null, modes: null, level: 0, customerSpeaking: false,
  };
}
