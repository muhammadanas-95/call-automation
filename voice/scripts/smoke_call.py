"""Smoke test against the real Laravel + voice service (no microphone).

Opens a call WebSocket for an existing order, prints what the agent says, then hangs up.
Hanging up without a decision does not change the order's status (it only logs call events).

    python scripts/smoke_call.py <order_id>
"""

import asyncio
import json
import sys
from pathlib import Path

import httpx
import websockets

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings  # noqa: E402
from app.security import sign_call_token  # noqa: E402


async def main(order_id: int) -> None:
    s = get_settings()
    url = f"ws://127.0.0.1:8001/ws/call?token={sign_call_token(order_id, s.call_token_secret)}"
    async with websockets.connect(url, origin="http://localhost:3000") as ws:
        for _ in range(10):
            msg = await asyncio.wait_for(ws.recv(), timeout=20)
            if isinstance(msg, bytes):
                continue
            data = json.loads(msg)
            print("←", json.dumps(data, ensure_ascii=False))
            if data["type"] in ("error",) or data["type"] == "state" and data["state"] == "listening":
                break
        await ws.send(json.dumps({"type": "hangup"}))
        try:
            while True:
                msg = await asyncio.wait_for(ws.recv(), timeout=5)
                if not isinstance(msg, bytes):
                    print("←", msg)
        except (websockets.ConnectionClosed, TimeoutError):
            pass

    headers = {"Accept": "application/json", "Authorization": f"Bearer {s.orvello_dashboard_token}"}
    async with httpx.AsyncClient(base_url=s.orvello_api_url, headers=headers) as api:
        order = (await api.get(f"/dashboard/orders/{order_id}")).json()["data"]
        print("status:", order["status"])
        for e in order["events"][-3:]:
            print("event:", e["type"], "-", e["message"])


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python scripts/smoke_call.py <order_id>")
    asyncio.run(main(int(sys.argv[1])))
