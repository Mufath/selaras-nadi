from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings


class SecurityHeadersAndRateLimitMiddleware(BaseHTTPMiddleware):
    """
    Enforces:
    - Hardened HTTP security headers (OWASP API8)
    - Sliding-window per-IP rate limiting (OWASP API4)
    - Maximum request body size limit
    """

    def __init__(self, app):
        super().__init__(app)
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        settings = get_settings()

        # 1. Body size guard
        content_length = request.headers.get("content-length")
        if content_length and content_length.isdigit():
            if int(content_length) > settings.max_request_body_bytes:
                return JSONResponse(
                    status_code=413,
                    content={"detail": "Request payload exceeds maximum allowed size."},
                )

        # 2. Sliding-window rate limit with stale-IP pruning to prevent unbounded memory growth
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        if len(self._hits) > 512:
            stale = [ip for ip, dq in self._hits.items() if not dq or (now - dq[-1]) > 60.0]
            for ip in stale:
                del self._hits[ip]
        window = self._hits[client_ip]
        while window and (now - window[0]) > 60.0:
            window.popleft()
        if len(window) >= settings.rate_limit_requests_per_minute:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please retry after a short pause."},
            )
        window.append(now)

        response = await call_next(request)

        # 3. Hardened response headers
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        if not request.url.path.startswith(("/docs", "/redoc", "/openapi.json")):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"

        return response
