import { ImageResponse } from "next/og";

// The preview card LinkedIn, WhatsApp and Slack show when someone shares a link to the app.
export const alt = "Orvello — AI voice agent that confirms Cash on Delivery orders in English and Urdu";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #0b1411 0%, #083d2e 60%, #0d8f68 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 18,
              background: "#10b981",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 36,
              fontWeight: 700,
            }}
          >
            R
          </div>
          <div style={{ fontSize: 40, fontWeight: 700 }}>Orvello</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1, maxWidth: 980 }}>
            An AI voice agent that confirms Cash on Delivery orders
          </div>
          <div style={{ fontSize: 30, color: "rgba(255,255,255,0.75)", maxWidth: 980 }}>
            Calls the customer in English, Urdu or Roman Urdu, confirms the order and address, and updates the
            store — with recordings, retries and fraud holds.
          </div>
        </div>

        <div style={{ display: "flex", gap: 16, fontSize: 24, color: "#d4a64a" }}>
          <span>Next.js</span>·<span>Laravel</span>·<span>FastAPI</span>·<span>LangGraph</span>·<span>Whisper</span>·
          <span>ElevenLabs</span>
        </div>
      </div>
    ),
    size,
  );
}
