import json
import os
import threading
import time
from collections import defaultdict, deque
from io import BytesIO
from functools import lru_cache
from typing import Any, Awaitable, Callable
from urllib.parse import urlsplit

import numpy as np
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from PIL import Image, UnidentifiedImageError
from rapidocr_onnxruntime import RapidOCR

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000
MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 128 * 1024
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
OCR_SLOTS = threading.BoundedSemaphore(2)


def configured_origins() -> list[str]:
    raw = os.environ.get("APP_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173")
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    for origin in origins:
        parsed = urlsplit(origin)
        local_http = parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1"}
        if origin == "*" or not parsed.netloc or parsed.path or parsed.query or parsed.fragment or (parsed.scheme != "https" and not local_http):
            raise RuntimeError("APP_ORIGINS deve conter origens HTTPS exatas; HTTP só é permitido em localhost.")
    return origins


class UploadProtectionMiddleware:
    def __init__(self, app: Callable[..., Awaitable[None]]) -> None:
        self.app = app
        self.requests: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    async def reject(self, send: Callable[..., Awaitable[None]], status: int, code: str, retry_after: int | None = None) -> None:
        headers = [(b"content-type", b"application/json"), (b"cache-control", b"no-store")]
        if retry_after is not None:
            headers.append((b"retry-after", str(retry_after).encode("ascii")))
        await send({"type": "http.response.start", "status": status, "headers": headers})
        await send({"type": "http.response.body", "body": json.dumps({"detail": code}).encode("utf-8")})

    async def __call__(self, scope: dict[str, Any], receive: Callable[..., Awaitable[dict[str, Any]]], send: Callable[..., Awaitable[None]]) -> None:
        if scope["type"] != "http" or scope.get("path") != "/api/ocr" or scope.get("method") != "POST":
            await self.app(scope, receive, send)
            return

        client = scope.get("client")
        client_key = str(client[0]) if client else "unknown"
        now = time.monotonic()
        limited = False
        with self.lock:
            window = self.requests[client_key]
            while window and window[0] <= now - 60:
                window.popleft()
            if len(window) >= 5:
                limited = True
            else:
                window.append(now)
            if len(self.requests) > 4096:
                for key in [key for key, values in self.requests.items() if not values or values[-1] <= now - 60]:
                    self.requests.pop(key, None)
        if limited:
            await self.reject(send, 429, "Limite de 5 imagens por minuto excedido.", 60)
            return

        headers = dict(scope.get("headers", []))
        try:
            content_length = int(headers.get(b"content-length", b"0"))
        except ValueError:
            await self.reject(send, 400, "Content-Length inválido.")
            return
        if content_length > MAX_REQUEST_BYTES:
            await self.reject(send, 413, "A requisição excede o limite permitido.")
            return
        content_type = headers.get(b"content-type", b"").lower()
        if not content_type.startswith(b"multipart/form-data;"):
            await self.reject(send, 415, "Envie uma imagem JPEG, PNG ou WebP.")
            return

        chunks: list[bytes] = []
        total_bytes = 0
        more_body = True
        while more_body:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            total_bytes += len(chunk)
            if total_bytes > MAX_REQUEST_BYTES:
                await self.reject(send, 413, "A requisição excede o limite permitido.")
                return
            chunks.append(chunk)
            more_body = message.get("more_body", False)

        request_body = b"".join(chunks)
        replayed = False

        async def replay_body() -> dict[str, Any]:
            nonlocal replayed
            if replayed:
                return {"type": "http.request", "body": b"", "more_body": False}
            replayed = True
            return {"type": "http.request", "body": request_body, "more_body": False}

        await self.app(scope, replay_body, send)

app = FastAPI(title="Pranchetagem OCR", docs_url=None, redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=configured_origins(),
    allow_methods=["POST", "GET"],
    allow_headers=["content-type"],
)
app.add_middleware(UploadProtectionMiddleware)


@app.middleware("http")
async def add_security_headers(request: Request, call_next: Callable[..., Awaitable[Any]]) -> Any:
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@lru_cache(maxsize=1)
def get_ocr_engine() -> RapidOCR:
    return RapidOCR()


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/ocr")
def recognize_lineup(file: UploadFile = File(...)) -> dict[str, object]:
    if file.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Envie uma imagem JPEG, PNG ou WebP.")

    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="A imagem deve ter no máximo 10 MB.")

    try:
        with Image.open(BytesIO(content)) as probe:
            if probe.format not in ALLOWED_IMAGE_FORMATS:
                raise HTTPException(status_code=415, detail="Formato de imagem não suportado.")
            if probe.width * probe.height > MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="A resolução da imagem é muito alta.")
            probe.verify()
        with Image.open(BytesIO(content)) as image:
            pixels = np.asarray(image.convert("RGB"))[:, :, ::-1].copy()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=415, detail="O arquivo não é uma imagem válida.") from error

    if not OCR_SLOTS.acquire(blocking=False):
        raise HTTPException(status_code=503, detail="O serviço OCR está ocupado. Tente novamente em instantes.")
    try:
        result, _ = get_ocr_engine()(pixels)
    except Exception as error:
        raise HTTPException(status_code=503, detail="O OCR não conseguiu processar a imagem.") from error
    finally:
        OCR_SLOTS.release()

    lines = [item[1].strip()[:300] for item in (result or []) if len(item) > 1 and item[1].strip()][:200]
    return {"lines": lines, "text": "\n".join(lines)}