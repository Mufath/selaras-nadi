from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables (zero hardcoded secrets)."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "SelarasNADI API"
    app_version: str = "1.0.0"
    app_env: str = "development"
    app_debug: bool = False

    database_url: str = "sqlite:///./selaras_nadi.db"
    allowed_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:3000,http://127.0.0.1:3000,"
        "https://selaras-nadi.pages.dev"
    )

    # Fernet key (base64 32-byte); if empty in dev/test, an ephemeral process key is generated
    data_encryption_key: str = ""

    # LLM Provider Abstraction (ready for Gemini / Vertex ZDR / Local On-Prem vLLM)
    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_ms: int = 12_000

    # Security Controls
    rate_limit_requests_per_minute: int = 120
    max_request_body_bytes: int = 1_048_576  # 1 MiB
    allow_external_webhooks: bool = False

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        # Never allow wildcard '*' alongside credentials
        return [o for o in origins if o != "*"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
