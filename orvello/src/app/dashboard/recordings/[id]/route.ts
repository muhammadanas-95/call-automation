import { fetchRecording } from "@/lib/api";
import { getSession } from "@/lib/session";

// Streams a call recording from Laravel to the dashboard's audio player. The dashboard token stays on the
// server; Range requests are forwarded so the player can seek.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Recordings are customer audio: check the session here too, not only in proxy.ts.
  if (!(await getSession())) return new Response("Sign in to listen to recordings", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) return new Response("Not found", { status: 404 });

  let upstream: Response;
  try {
    upstream = await fetchRecording(id, request.headers.get("range"), request.signal);
  } catch {
    return new Response("Recording service unavailable", { status: 503 });
  }
  if (!upstream.ok && upstream.status !== 206) {
    return new Response(upstream.status === 404 ? "This call has no recording" : "Could not load the recording", {
      status: upstream.status === 404 ? 404 : 502,
    });
  }

  const headers = new Headers({ "Content-Type": "audio/wav", "Cache-Control": "private, max-age=3600" });
  for (const name of ["content-length", "content-range", "accept-ranges"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
