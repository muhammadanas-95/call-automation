"use client";

/**
 * Rings a customer on WhatsApp through GREEN-API Calls (beta) and bridges the call's audio:
 * what the customer says comes out as `remote`, and whatever plays into `outgoing` is what they hear.
 *
 * Same protocol as GREEN-API's own @green-api/whatsapp-api-calls-client-js (v2): a `callsRtc` WebSocket
 * for call state and WebRTC signalling, REST for dial and hang-up. That library always sends the
 * microphone; here the agent's voice goes into the call instead.
 */

export type WaCallState = "idle" | "inc-call" | "out-call" | "on-call";

export interface WaBridgeEvents {
  /** The customer's phone is ringing. */
  onRinging?: () => void;
  /** The customer picked up; their audio is `stream`. */
  onAnswered?: (stream: MediaStream) => void;
  /** The call is over on WhatsApp's side (`reason` is GREEN-API's word, e.g. hangup, timeout, rejected:…). */
  onEnded?: (reason: string | undefined) => void;
  onError?: (message: string) => void;
}

interface GreenApi {
  apiUrl: string;
  idInstance: string;
  apiTokenInstance: string;
}

const LIVE = new Set<WaCallState>(["inc-call", "out-call", "on-call"]);

// After pick-up WhatsApp needs a moment before audio actually flows both ways; anything the agent says earlier
// is lost. Wait until the customer's audio is arriving, then a little longer so our side is through too.
const MEDIA_SETTLE_MS = 700;
// If no packets show up (stats unavailable, silent line), start anyway after this long.
const MEDIA_WAIT_MAX_MS = 5000;
// The callsRtc socket can drop mid-call (idle timeout, network blip) while the audio itself, which is
// peer-to-peer WebRTC, keeps flowing. Reconnect it this many times before giving up on the call.
const MAX_SIGNALLING_RECONNECTS = 8;
// WebRTC "disconnected" often recovers by itself; only end the call if it lasts this long.
const MEDIA_LOST_MS = 10_000;

export class WhatsAppCallBridge {
  #api: GreenApi;
  #events: WaBridgeEvents;
  #ws: WebSocket | null = null;
  #pc: RTCPeerConnection | null = null;
  #pending: RTCIceCandidateInit[] = [];
  #answered = false;
  #remote: MediaStream | null = null;
  #state: WaCallState | null = null;
  #onCall = false;
  #mediaReady = false;
  #mediaWatch: ReturnType<typeof setInterval> | null = null;
  #mediaLost: ReturnType<typeof setTimeout> | null = null;
  #reconnects = 0;
  #closed = false;

  constructor(api: GreenApi, events: WaBridgeEvents) {
    this.#api = api;
    this.#events = events;
  }

  #url(method: string): string {
    return `${this.#api.apiUrl}/waInstance${this.#api.idInstance}/${method}/${this.#api.apiTokenInstance}`;
  }

  async #rest<T>(method: string, body?: unknown): Promise<T | undefined> {
    const res = await fetch(this.#url(method), {
      method: body === undefined && method === "callsGetIceServers" ? "GET" : "POST",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text().catch(() => "");
    if (!res.ok) {
      let message = text;
      try {
        message = JSON.parse(text).message ?? text;
      } catch {
        /* plain text */
      }
      throw new Error(`WhatsApp ${method} failed (${res.status}): ${message || res.statusText}`);
    }
    return text ? (JSON.parse(text) as T) : undefined;
  }

  /**
   * Opens signalling, dials `chatId` and starts the audio bridge. `outgoing` is the track the customer hears.
   * Resolves once the call is ringing; `onAnswered` fires when they pick up.
   */
  async call(chatId: string, outgoing: MediaStreamTrack): Promise<void> {
    await this.#connect();
    if (this.#state && LIVE.has(this.#state)) {
      throw new Error("The WhatsApp number is already on another call. Try again when it's free.");
    }
    await this.#rest("callsDial", { chatId });
    this.#events.onRinging?.();
    // The offer goes only after callsDial has returned, or the server answers "no active call".
    await this.#bridge(outgoing);
  }

  #connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.#url("callsRtc").replace(/^http/, "ws"));
      this.#ws = ws;
      let opened = false;
      // The server sends the current state straight after connecting; wait for it so we know the line is free.
      const timer = setTimeout(() => (opened ? resolve() : reject(new Error("WhatsApp calls didn't connect."))), 5000);
      ws.onopen = () => {
        opened = true;
      };
      ws.onmessage = (e) => {
        let msg: { type: string; [k: string]: unknown };
        try {
          msg = JSON.parse(e.data as string);
        } catch {
          return;
        }
        if (msg.type === "state" && opened && this.#state === null) {
          clearTimeout(timer);
          this.#handle(msg).finally(resolve);
          return;
        }
        void this.#handle(msg);
      };
      ws.onclose = (e) => {
        clearTimeout(timer);
        if (this.#closed) return;
        const refused = e.code >= 4000 && e.code <= 4999;
        const why = refused
          ? `WhatsApp calls were refused: ${e.reason || "calls are not enabled on this GREEN-API instance"}.`
          : "Lost the connection to WhatsApp calls.";
        if (!opened) reject(new Error(why));
        else if (!refused && this.#audioAlive()) this.#reconnect();
        else {
          this.#events.onError?.(why);
          this.#finish("connection-lost", true);
        }
      };
    });
  }

  /** True while the call's audio connection is up (or still coming up), whatever the signalling socket does. */
  #audioAlive(): boolean {
    const s = this.#pc?.connectionState;
    return !!this.#pc && this.#onCall && s !== "failed" && s !== "closed";
  }

  /** Signalling dropped mid-call: open it again quietly, so the call (and the agent) carry on. */
  #reconnect() {
    if (this.#closed) return;
    if (++this.#reconnects > MAX_SIGNALLING_RECONNECTS) {
      this.#events.onError?.("Lost the connection to WhatsApp calls.");
      this.#finish("connection-lost", true);
      return;
    }
    const delay = Math.min(500 * this.#reconnects, 4000);
    setTimeout(() => {
      if (this.#closed) return;
      this.#connect()
        .then(() => (this.#reconnects = 0))
        .catch(() => this.#reconnect());
    }, delay);
  }

  async #bridge(outgoing: MediaStreamTrack) {
    const iceServers = (await this.#rest<RTCIceServer[]>("callsGetIceServers")) ?? [];
    const pc = new RTCPeerConnection({ iceServers });
    this.#pc = pc;
    pc.addTrack(outgoing, new MediaStream([outgoing]));
    pc.onicecandidate = (e) => {
      if (e.candidate) this.#send({ type: "ice-candidate", candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      this.#remote = e.streams[0] ?? new MediaStream([e.track]);
      this.#maybeAnswered();
    };
    // The real end of the audio: "failed" at once, "disconnected" only if it doesn't recover.
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === "connected" && this.#mediaLost) {
        clearTimeout(this.#mediaLost);
        this.#mediaLost = null;
      } else if (s === "failed") {
        this.#finish("connection-lost", true);
      } else if (s === "disconnected" && !this.#mediaLost) {
        this.#mediaLost = setTimeout(() => this.#finish("connection-lost", true), MEDIA_LOST_MS);
      }
    };
    this.#watchMedia(pc);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.#send({ type: "offer", offer });
  }

  #send(msg: unknown) {
    if (this.#ws?.readyState === WebSocket.OPEN) this.#ws.send(JSON.stringify(msg));
  }

  async #handle(msg: { type: string; [k: string]: unknown }) {
    switch (msg.type) {
      case "state": {
        const s = msg.state as { state: WaCallState; reason?: string };
        const before = this.#state;
        this.#state = s.state;
        if (s.state === "on-call") {
          this.#onCall = true;
          this.#maybeAnswered();
        } else if (before && LIVE.has(before) && !LIVE.has(s.state)) {
          this.#finish(s.reason);
        }
        return;
      }
      case "answer":
        if (!this.#pc) return;
        await this.#pc.setRemoteDescription(msg.answer as RTCSessionDescriptionInit);
        this.#answered = true;
        for (const c of this.#pending) await this.#pc.addIceCandidate(c);
        this.#pending = [];
        return;
      case "ice-candidate": {
        const c = msg.candidate as RTCIceCandidateInit;
        if (this.#answered) await this.#pc?.addIceCandidate(c);
        else this.#pending.push(c);
        return;
      }
      case "error":
        this.#events.onError?.(String(msg.message ?? "WhatsApp call error"));
        return;
    }
  }

  /** Marks the media ready once the customer's audio packets have been arriving for MEDIA_SETTLE_MS. */
  #watchMedia(pc: RTCPeerConnection) {
    let firstPacketAt = 0;
    let onCallAt = 0;
    this.#mediaWatch = setInterval(async () => {
      if (this.#closed || pc.signalingState === "closed") return this.#stopWatch();
      if (!this.#onCall) return;
      const now = performance.now();
      onCallAt ||= now;
      if (!firstPacketAt) {
        try {
          const stats = await pc.getStats();
          stats.forEach((r) => {
            if (r.type === "inbound-rtp" && r.kind === "audio" && (r.packetsReceived ?? 0) > 0) firstPacketAt ||= now;
          });
        } catch {
          /* no stats: fall back to the timeout */
        }
      }
      const ready = (firstPacketAt && now - firstPacketAt >= MEDIA_SETTLE_MS) || now - onCallAt >= MEDIA_WAIT_MAX_MS;
      if (ready) {
        this.#stopWatch();
        this.#mediaReady = true;
        this.#maybeAnswered();
      }
    }, 100);
  }

  #stopWatch() {
    if (this.#mediaWatch) clearInterval(this.#mediaWatch);
    this.#mediaWatch = null;
  }

  // The customer is "on" only once WhatsApp says on-call, their track has arrived and audio is flowing.
  #maybeAnswered() {
    if (this.#onCall && this.#remote && this.#mediaReady) {
      const stream = this.#remote;
      this.#remote = null;
      this.#events.onAnswered?.(stream);
    }
  }

  /** `hangUpRemote`: we are ending it on our side (lost connection), so end it on WhatsApp too, or the
   * customer is left on a silent call. */
  #finish(reason: string | undefined, hangUpRemote = false) {
    if (this.#closed) return;
    const live = this.#state && LIVE.has(this.#state);
    console.warn(`[WhatsApp call] ended: ${reason ?? "no reason"} (state ${this.#state}, audio ${this.#pc?.connectionState})`);
    this.close();
    if (hangUpRemote && live) void this.#rest("callsHangUp").catch(() => {});
    this.#events.onEnded?.(reason);
  }

  /** Ends the call for both sides. */
  async hangUp() {
    if (this.#closed) return;
    const live = this.#state && LIVE.has(this.#state);
    this.close();
    if (live) await this.#rest("callsHangUp").catch(() => {});
  }

  close() {
    this.#closed = true;
    this.#stopWatch();
    if (this.#mediaLost) clearTimeout(this.#mediaLost);
    this.#mediaLost = null;
    this.#send({ type: "stop" });
    this.#pc?.close();
    this.#pc = null;
    this.#ws?.close();
    this.#ws = null;
  }
}
