"""Text to speech with ElevenLabs, streamed as raw PCM (16 kHz, 16-bit, mono)."""

from collections.abc import AsyncIterator

import httpx

from .config import Settings


class TTSError(Exception):
    pass


class ElevenLabsTTS:
    OUTPUT_FORMAT = "pcm_16000"
    SAMPLE_RATE = 16_000

    def __init__(self, settings: Settings, client: httpx.AsyncClient | None = None):
        self.settings = settings
        self._client = client or httpx.AsyncClient(base_url="https://api.elevenlabs.io", timeout=30)

    async def stream(self, text: str) -> AsyncIterator[bytes]:
        """Yields PCM16 chunks with an even number of bytes (whole samples)."""
        url = f"/v1/text-to-speech/{self.settings.elevenlabs_voice_id}/stream"
        body = {
            "text": text,
            "model_id": self.settings.elevenlabs_model,
            "voice_settings": {"stability": 0.5, "similarity_boost": 0.8},
        }
        headers = {"xi-api-key": self.settings.elevenlabs_api_key, "Accept": "audio/pcm"}

        async with self._client.stream(
            "POST", url, params={"output_format": self.OUTPUT_FORMAT}, json=body, headers=headers
        ) as r:
            if r.status_code >= 400:
                detail = (await r.aread()).decode(errors="ignore")[:300]
                raise TTSError(f"ElevenLabs {r.status_code}: {detail}")

            carry = b""
            async for chunk in r.aiter_bytes():
                data = carry + chunk
                cut = len(data) - (len(data) % 2)
                carry = data[cut:]
                if cut:
                    yield data[:cut]

    async def aclose(self) -> None:
        await self._client.aclose()
