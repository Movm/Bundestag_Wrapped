"""Client for the Mistral chat API."""

import asyncio
import json

import httpx

BASE_URL = "https://api.mistral.ai/v1"
MODEL = "mistral-5-flash"
RETRYABLE = {429, 500, 502, 503, 504}


class InferenceClient:
    def __init__(
        self,
        token: str,
        model: str = MODEL,
        concurrency: int = 4,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self.model = model
        self.usage = {"prompt_tokens": 0, "completion_tokens": 0}
        self._slots = asyncio.Semaphore(concurrency)
        self._http = httpx.AsyncClient(
            base_url=BASE_URL,
            headers={"Authorization": f"Bearer {token}"},
            timeout=300,
            transport=transport,
        )

    async def __aenter__(self) -> "InferenceClient":
        return self

    async def __aexit__(self, *_exc) -> None:
        await self._http.aclose()

    async def _chat(self, messages: list[dict]) -> str:
        # Mistral 5 always reasons and sets the temperature itself; max_tokens covers both.
        body = {
            "model": self.model,
            "messages": messages,
            "max_tokens": 32000,
            "reasoning_effort": "low",
            "response_format": {"type": "json_object"},
        }
        async with self._slots:
            for attempt in range(4):
                if attempt:
                    await asyncio.sleep(5 * 2 ** (attempt - 1))
                try:
                    response = await self._http.post("/chat/completions", json=body)
                except httpx.TransportError:
                    if attempt == 3:
                        raise
                    continue
                if response.status_code not in RETRYABLE:
                    break
        if response.is_error:
            raise RuntimeError(f"Mistral API: HTTP {response.status_code}: {response.text[:500]}")
        data = response.json()
        for key in self.usage:
            self.usage[key] += (data.get("usage") or {}).get(key, 0)
        content = data["choices"][0]["message"].get("content") or ""
        if isinstance(content, list):  # Reasoning and answer arrive as separate parts.
            content = "".join(part["text"] for part in content if part.get("type") == "text")
        return content

    async def chat_json(self, system: str, user: str) -> dict:
        """Ask for a JSON object; show the model its mistake once if it does not parse."""
        messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
        answer = await self._chat(messages)
        try:
            return parse_json_object(answer)
        except ValueError as error:
            messages += [
                {"role": "assistant", "content": answer},
                {"role": "user", "content": f"Kein gültiges JSON ({error}). Antworte nur mit dem JSON-Objekt."},
            ]
            return parse_json_object(await self._chat(messages))


def parse_json_object(answer: str) -> dict:
    """Read the JSON object from an answer that may carry a code fence."""
    start, end = answer.find("{"), answer.rfind("}")
    if start < 0 or end < start:
        raise ValueError("kein JSON-Objekt gefunden")
    return json.loads(answer[start : end + 1])
