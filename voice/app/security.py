"""Short-lived call tokens.

The Next.js server signs `{"order_id": 12, "exp": 1700000000}` with CALL_TOKEN_SECRET
(HMAC-SHA256) and hands it to the browser, which presents it when opening the WebSocket.
The browser never sees the Laravel dashboard token.
"""

import base64
import hashlib
import hmac
import json
import time


class InvalidToken(Exception):
    pass


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def sign_call_token(order_id: int, secret: str, ttl_seconds: int = 600) -> str:
    payload = _b64(json.dumps({"order_id": order_id, "exp": int(time.time()) + ttl_seconds}).encode())
    sig = _b64(hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest())
    return f"{payload}.{sig}"


def verify_call_token(token: str, secret: str) -> int:
    """Returns the order id, or raises InvalidToken."""
    if not secret:
        raise InvalidToken("CALL_TOKEN_SECRET is not configured")
    try:
        payload, sig = token.split(".", 1)
    except ValueError as exc:
        raise InvalidToken("malformed token") from exc

    expected = _b64(hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(expected, sig):
        raise InvalidToken("bad signature")

    try:
        data = json.loads(_unb64(payload))
    except (ValueError, json.JSONDecodeError) as exc:
        raise InvalidToken("bad payload") from exc

    if int(data.get("exp", 0)) < time.time():
        raise InvalidToken("token expired")
    order_id = data.get("order_id")
    if not isinstance(order_id, int) or order_id < 1:
        raise InvalidToken("bad order id")
    return order_id
