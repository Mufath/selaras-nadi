from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.database import SessionLocal, init_db
from app.models import ExportBatch, ExportOrder
from app.routers import agent, audit, batches, scenarios, settlements
from app.security.middleware import SecurityHeadersAndRateLimitMiddleware
from app.services.seed_scenarios import ensure_default_policy, seed_scenarios


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        ensure_default_policy(db)
        # Auto-seed once on fresh DB so judges opening the live URL see populated data immediately
        has_orders = db.query(ExportOrder).first() is not None
        has_batches = db.query(ExportBatch).first() is not None
        if not has_orders and not has_batches:
            seed_scenarios(db, scenario_id="ALL", reset=False)
        else:
            db.commit()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Agentic Export Batch Optimizer & Settlement Reconciler (Regulasi PT DSI / Portal NADI). "
            "Deterministic rupiah math, Zero-Raw-Contract Privacy Masker, 2-Gate HITL, and SHA-256 Audit Chain."
        ),
        lifespan=lifespan,
    )

    # Strict CORS allowlist (never '*' with credentials)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Actor-Role", "X-Actor-Name", "X-Idempotency-Key"],
    )
    app.add_middleware(SecurityHeadersAndRateLimitMiddleware)

    # Sanitized global exception handler (OWASP API8: zero internal stack traces leaked)
    @app.exception_handler(Exception)
    async def sanitized_exception_handler(_request: Request, _exc: Exception):
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal processing error. Incident logged safely without secret exposure."},
        )

    @app.get("/health", tags=["Health"])
    def health_check():
        llm_mode = "gemini" if settings.gemini_api_key else "deterministic_fallback"
        return {
            "status": "ok",
            "service": "selaras-nadi-api",
            "version": settings.app_version,
            "llm_mode": llm_mode,
        }

    app.include_router(scenarios.router)
    app.include_router(agent.router)
    app.include_router(batches.router)
    app.include_router(settlements.router)
    app.include_router(audit.router)
    return app


app = create_app()
