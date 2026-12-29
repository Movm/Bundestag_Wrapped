"""Client for an OpenAI-compatible chat API, by default Hetzner's Inference API."""

import asyncio
import json
import re

import httpx

BASE_URL = "https://inference.hetzner.com/v1"
MODEL = "Aleph-Alpha/Bienenelfe-1"
RETRYABLE = {429, 500, 502, 503, 504}


class InferenceClient:
    def __init__(
        self,
        token: str,
        model: str = MODEL,
        base_url: str = BASE_URL,
        concurrency: int = 4,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self.model = model
        self.usage = {"prompt_tokens": 0, "completion_tokens": 0}
        self._slots = asyncio.Semaphore(concurrency)
        self._http = httpx.AsyncClient(
            base_url=base_url,
            headers={"Authorization": f"Bearer {token}"},
            timeout=300,
            transport=transport,
        )

    async def __aenter__(self) -> "InferenceClient":
        return self

    async def __aexit__(self, *_exc) -> None:
        await self._http.aclose()

    async def _chat(self, messages: list[dict]) -> str:
        # Bienenelfe can reason until the token limit and then return no answer at all.
        body = {
            "model": self.model,
            "messages": messages,
            "temperature": 0.1,
            "max_tokens": 8000,
            "reasoning_effort": "none",
            "response_format": {"type": "json_object"},
        }
        async with self._slots:
            # A spent monthly budget also answers 429, so the retries stay few.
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
            raise RuntimeError(f"Inference API: HTTP {response.status_code}: {response.text[:500]}")
        data = response.json()
        for key in self.usage:
            self.usage[key] += (data.get("usage") or {}).get(key, 0)
        return data["choices"][0]["message"].get("content") or ""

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
    """Read the JSON object from an answer that may carry reasoning or a code fence."""
    answer = re.sub(r"<think>.*?</think>", "", answer, flags=re.DOTALL)
    start, end = answer.find("{"), answer.rfind("}")
    if start < 0 or end < start:
        raise ValueError("kein JSON-Objekt gefunden")
    return json.loads(answer[start : end + 1])
