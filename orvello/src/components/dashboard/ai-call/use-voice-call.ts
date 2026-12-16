"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startAiCall, startWhatsAppCall } from "@/app/dashboard/actions";
import { WhatsAppCallBridge } from "./whatsapp-bridge";

export type CallPhase = "idle" | "connecting" | "ringing" | "listening" | "thinking" | "speaking" | "ended" | "error";
/** Browser test call (your mic) or a real WhatsApp audio call to the customer. */
export type CallChannel = "browser" | "whatsapp";
export type Outcome = "confirmed" | "cancelled" | "callback" | "wrong_number" | "unreachable";

export interface TranscriptLine {
  id: number;
  role: "agent" | "customer";
  text: string;
}

export interface Metrics {
  stt_ms?: number | null;
  llm_ms?: number | null;
  tts_first_audio_ms?: number | null;
}

/** What the agent understood from the customer's last reply, and the step the call moved to. */
export interface Analysis {
  intent: string | null;
  stage: string | null;
  language: "en" | "ur" | null;
}

export interface Modes {
  llm: string;
  tts: boolean;
  stt: string;
  stt_ready: boolean;
}

// Client-side voice activity detection (tuned for a laptop mic with echo cancellation).
// A turn ends after 1 s of silence, so natural pauses ("my address is… House 12") don't cut the
// customer off. If they carry on anyway, `speech_start` tells the server to drop its half-made reply.
const MIN_THRESHOLD = 0.012;
const MAX_THRESHOLD = 0.06;
const SPEECH_START_MS = 120;
const SPEECH_END_SILENCE_MS = 1000;
// The customer must talk this long over the agent before it stops. Shorter sounds are "hmm" / "ji" while
// listening (or the agent's own voice echoing back on a WhatsApp call), not an interruption.
const BARGE_IN_MS = 750;
// While the agent talks, speech must be this much louder than the noise floor to count (echo guard).
const AGENT_TALKING_FACTOR = 3.5;

export function useVoiceCall(orderId: number) {
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [modes, setModes] = useState<Modes | null>(null);
  const [outcome, setOutcome] = useState<{ outcome: Outcome; saved: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [customerSpeaking, setCustomerSpeaking] = useState(false);

  const ws = useRef<WebSocket | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const sources = useRef(new Set<AudioBufferSourceNode>());
  // WhatsApp call: what the customer hears, their audio element, and the GREEN-API bridge.
  const outgoing = useRef<MediaStreamAudioDestinationNode | null>(null);
  const remoteEl = useRef<HTMLAudioElement | null>(null);
  const bridge = useRef<WhatsAppCallBridge | null>(null);
  const nextTime = useRef(0);
  const lineId = useRef(0);
  const vad = useRef({ noise: 0.005, voiceStart: 0, lastVoice: 0, inSpeech: false, bargedIn: false, frames: 0 });

  const stopPlayback = useCallback(() => {
    for (const s of sources.current) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    sources.current.clear();
    nextTime.current = 0;
    setPlaying(false);
  }, []);

  const cleanup = useCallback(() => {
    stopPlayback();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    bridge.current?.close();
    bridge.current = null;
    if (remoteEl.current) {
      remoteEl.current.pause();
      remoteEl.current.srcObject = null;
      remoteEl.current = null;
    }
    outgoing.current = null;
    ctx.current?.close().catch(() => {});
    ctx.current = null;
    ws.current = null;
    setLevel(0);
    setCustomerSpeaking(false);
  }, [stopPlayback]);

  useEffect(() => () => {
    ws.current?.close();
    cleanup();
  }, [cleanup]);

  const playChunk = useCallback((data: ArrayBuffer) => {
    const audio = ctx.current;
    if (!audio || data.byteLength < 2) return;
    const pcm = new Int16Array(data);
    const buffer = audio.createBuffer(1, pcm.length, 16000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 0x8000;

    const src = audio.createBufferSource();
    src.buffer = buffer;
    src.connect(audio.destination);
    if (outgoing.current) src.connect(outgoing.current); // on a WhatsApp call the customer hears it too
    const at = Math.max(audio.currentTime + 0.04, nextTime.current);
    src.start(at);
    nextTime.current = at + buffer.duration;
    sources.current.add(src);
    setPlaying(true);
    src.onended = () => {
      sources.current.delete(src);
      if (sources.current.size === 0) setPlaying(false);
    };
  }, []);

  const isPlaying = () => !!ctx.current && nextTime.current > ctx.current.currentTime;

  const onMicFrame = useCallback(
    (pcm: ArrayBuffer, rms: number) => {
      const socket = ws.current;
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      socket.send(pcm);

      const v = vad.current;
      const now = performance.now();
      const agentTalking = isPlaying();
      const threshold = Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, v.noise * 3)) * (agentTalking ? AGENT_TALKING_FACTOR : 1);
      // Learn the room's noise only from quiet frames. Updating it while the customer talks made the
      // threshold chase their voice, and speech was dropped as "silence" within a few frames.
      if (!v.inSpeech && !v.voiceStart && !agentTalking && rms < threshold) v.noise = v.noise * 0.98 + rms * 0.02;

      if (rms > threshold) {
        if (!v.voiceStart) v.voiceStart = now;
        v.lastVoice = now;
        if (!v.inSpeech && now - v.voiceStart > SPEECH_START_MS) {
          v.inSpeech = true;
          setCustomerSpeaking(true);
          if (!agentTalking) socket.send(JSON.stringify({ type: "speech_start" }));
        }
        if (agentTalking && !v.bargedIn && now - v.voiceStart > BARGE_IN_MS) {
          v.bargedIn = true;
          stopPlayback();
          socket.send(JSON.stringify({ type: "interrupt" }));
        }
      } else if (v.voiceStart && !v.inSpeech && now - v.lastVoice > 200) {
        v.voiceStart = 0; // a short blip, not speech
      }

      if (v.inSpeech && now - v.lastVoice > SPEECH_END_SILENCE_MS) {
        v.inSpeech = false;
        v.voiceStart = 0;
        setCustomerSpeaking(false);
        if (!isPlaying()) socket.send(JSON.stringify({ type: "end_of_speech" }));
        v.bargedIn = false;
      }

      if (++v.frames % 3 === 0) setLevel(Math.min(1, rms * 12));
    },
    [stopPlayback],
  );

  /** Feeds `source` (mic or the customer's WhatsApp audio) to the voice service, 20 ms at a time. */
  const capture = useCallback(
    async (audio: AudioContext, source: MediaStream) => {
      await audio.audioWorklet.addModule("/worklets/pcm-capture.js");
      const node = new AudioWorkletNode(audio, "pcm-capture", { processorOptions: { targetRate: 16000 } });
      const mute = audio.createGain();
      mute.gain.value = 0;
      audio.createMediaStreamSource(source).connect(node).connect(mute).connect(audio.destination);
      node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; rms: number }>) => onMicFrame(e.data.pcm, e.data.rms);
    },
    [onMicFrame],
  );

  const openVoice = useCallback(
    (url: string) => {
      const socket = new WebSocket(url);
      socket.binaryType = "arraybuffer";
      ws.current = socket;

      socket.onmessage = (e) => {
        if (e.data instanceof ArrayBuffer) {
          playChunk(e.data);
          return;
        }
        const msg = JSON.parse(e.data as string);
        switch (msg.type) {
          case "ready":
            setModes(msg.modes);
            break;
          case "state":
            setPhase(msg.state);
            break;
          case "transcript":
            setTranscript((t) => [...t, { id: ++lineId.current, role: msg.role, text: msg.text }]);
            break;
          case "metrics":
            setMetrics(msg);
            break;
          case "analysis":
            setAnalysis({ intent: msg.intent ?? null, stage: msg.stage ?? null, language: msg.language ?? null });
            break;
          case "outcome":
            setOutcome({ outcome: msg.outcome, saved: msg.saved });
            break;
          case "error":
            setError(msg.message);
            break;
        }
      };
      socket.onclose = (e) => {
        if (e.code === 1008) setError(e.reason || "The voice service refused the call.");
        // Let the goodbye finish playing (also down the WhatsApp line) before hanging up and tearing audio down.
        const wait = ctx.current ? Math.max(0, (nextTime.current - ctx.current.currentTime) * 1000) : 0;
        setTimeout(() => {
          void bridge.current?.hangUp();
          cleanup();
          setPhase((p) => (p === "error" ? p : "ended"));
        }, wait + 200);
      };
      socket.onerror = () => {
        setError("Can't reach the voice service. Is it running on port 8001?");
      };
    },
    [cleanup, playChunk],
  );

  const fail = useCallback(
    (err: unknown) => {
      cleanup();
      setPhase("error");
      setError(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Microphone permission was denied."
          : err instanceof Error
            ? err.message
            : "Could not start the call.",
      );
    },
    [cleanup],
  );

  const start = useCallback(
    async (lang: "en" | "ur" = "en", channel: CallChannel = "browser") => {
      setError(null);
      setTranscript([]);
      setMetrics(null);
      setAnalysis(null);
      setOutcome(null);
      setPhase("connecting");
      try {
        if (channel === "browser") {
          const { url } = await startAiCall(orderId, lang);
          const mic = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
          });
          stream.current = mic;
          const audio = new AudioContext();
          ctx.current = audio;
          await capture(audio, mic);
          openVoice(url);
          return;
        }

        // WhatsApp: ring the customer; the agent starts talking once they pick up.
        const setup = await startWhatsAppCall(orderId, lang);
        const audio = new AudioContext();
        ctx.current = audio;
        await audio.resume();
        const out = audio.createMediaStreamDestination();
        outgoing.current = out;

        const wa = new WhatsAppCallBridge(setup.greenApi, {
          onRinging: () => setPhase("ringing"),
          onAnswered: async (customer) => {
            try {
              // Chrome only feeds a WebRTC stream into Web Audio while a media element plays it. It also lets
              // the merchant listen in.
              const el = new Audio();
              el.srcObject = customer;
              remoteEl.current = el;
              await el.play().catch(() => {});
              await capture(audio, customer);
              setPhase("connecting");
              openVoice(setup.url);
            } catch (err) {
              void bridge.current?.hangUp();
              fail(err);
            }
          },
          onEnded: (reason) => {
            const socket = ws.current;
            if (socket) {
              // Customer hung up mid-call: let the voice service save what happened.
              if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "hangup" }));
              socket.close();
              return;
            }
            fail(
              new Error(
                reason === "timeout"
                  ? "The customer didn't answer on WhatsApp."
                  : reason?.startsWith("rejected")
                    ? "The customer declined the WhatsApp call."
                    : `The WhatsApp call ended before it was answered${reason ? ` (${reason})` : ""}.`,
              ),
            );
          },
          onError: (message) => setError(message),
        });
        bridge.current = wa;
        await wa.call(setup.chatId, out.stream.getAudioTracks()[0]);
      } catch (err) {
        void bridge.current?.hangUp();
        fail(err);
      }
    },
    [capture, fail, openVoice, orderId],
  );

  const hangup = useCallback(() => {
    const socket = ws.current;
    if (!socket && bridge.current) {
      // Still ringing: just cancel the WhatsApp call.
      void bridge.current.hangUp();
      cleanup();
      setPhase("ended");
      return;
    }
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "hangup" }));
    socket?.close();
  }, [cleanup]);

  // While audio is still playing locally, the agent is "speaking" even if the server moved on.
  const displayPhase: CallPhase =
    phase === "listening" && playing ? "speaking" : phase === "listening" && customerSpeaking ? "listening" : phase;

  return { phase: displayPhase, transcript, metrics, analysis, modes, outcome, error, level, customerSpeaking, start, hangup };
}
