"""Client for the Orvello Laravel API (server-to-server, dashboard token)."""

import json
from dataclasses import dataclass, field
from typing import Any

import httpx

from .config import Settings


@dataclass
class OrderItem:
    name: str
    quantity: int
    price: int


@dataclass
class OrderInfo:
    id: int
    order_number: str
    customer_name: str
    phone: str
    city: str
    address: str
    total: int
    status: str
    items: list[OrderItem] = field(default_factory=list)
    held: bool = False                 # fraud hold: the merchant must release it before calling
    previous_confirmed: int = 0        # this customer's earlier confirmed orders (returning customer)

    @property
    def first_name(self) -> str:
        return self.customer_name.split(" ")[0]

    @classmethod
    def from_api(cls, data: dict[str, Any], customer: dict[str, Any] | None = None) -> "OrderInfo":
        return cls(
            id=int(data["id"]),
            order_number=data["orderNumber"],
            customer_name=data["customerName"],
            phone=data["phone"],
            city=data["city"],
            address=data["address"],
            total=int(data["total"]),
            status=data["status"],
            items=[OrderItem(i["name"], int(i["quantity"]), int(i["price"])) for i in data.get("items") or []],
            held=bool(data.get("held")),
            previous_confirmed=int((customer or {}).get("confirmed") or 0),
        )


class OrvelloClient:
    def __init__(self, settings: Settings, client: httpx.AsyncClient | None = None):
        self._client = client or httpx.AsyncClient(
            base_url=settings.orvello_api_url.rstrip("/"),
            headers={
                "Accept": "application/json",
                "Authorization": f"Bearer {settings.orvello_dashboard_token}",
            },
            timeout=10,
        )

    async def get_order(self, order_id: int) -> OrderInfo | None:
        r = await self._client.get(f"/dashboard/orders/{order_id}")
        if r.status_code == 404:
            return None
        r.raise_for_status()
        body = r.json()
        return OrderInfo.from_api(body["data"], body.get("customer"))

    async def set_status(
        self, order_id: int, status: str, reason: str, address: str | None = None, phone: str | None = None
    ) -> None:
        body: dict[str, Any] = {"status": status, "reason": reason}
        if address:
            body["address"] = address
        if phone:
            body["phone"] = phone
        r = await self._client.patch(f"/dashboard/orders/{order_id}/status", json=body)
        r.raise_for_status()

    async def log_event(self, order_id: int, type_: str, message: str, meta: dict[str, Any] | None = None) -> None:
        r = await self._client.post(
            f"/dashboard/orders/{order_id}/events",
            json={"type": type_, "message": message, "meta": meta or {}},
        )
        r.raise_for_status()

    async def save_call(
        self,
        order_id: int,
        *,
        started_at: str,
        ended_at: str,
        outcome: str | None,
        language: str | None,
        transcript: list[dict[str, str]],
        recording: bytes | None,
    ) -> None:
        """Stores the finished call in Laravel (which logs it, keeps the recording and schedules any retry)."""
        data = {
            "started_at": started_at,
            "ended_at": ended_at,
            "transcript": json.dumps(transcript, ensure_ascii=False),
        }
        if outcome:
            data["outcome"] = outcome
        if language:
            data["language"] = language
        files = {"recording": ("call.wav", recording, "audio/wav")} if recording else None
        r = await self._client.post(f"/dashboard/orders/{order_id}/calls", data=data, files=files, timeout=60)
        r.raise_for_status()

    async def aclose(self) -> None:
        await self._client.aclose()
