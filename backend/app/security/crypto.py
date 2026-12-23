from __future__ import annotations

import hashlib
import json
from functools import lru_cache
from typing import Any

from cryptography.fernet import Fernet, InvalidToken

from app.config import get_settings

GENESIS_HASH = "0" * 64


@lru_cache
def _get_fernet() -> Fernet:
    settings = get_settings()
    if settings.data_encryption_key:
        return Fernet(settings.data_encryption_key.encode("utf-8"))
    # Ephemeral process-scoped key for zero-config local dev / testing (never hardcoded)
    return Fernet(Fernet.generate_key())


def encrypt_secret(plaintext: str) -> str:
    """Encrypt L3 classified contract/bank reference at rest using Fernet (AES-128-CBC + HMAC-SHA256)."""
    if not plaintext:
        return ""
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    """Decrypt L3 classified value only inside trusted local boundary."""
    if not ciphertext:
        return ""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt classified reference with active key") from exc


def hash_payload(payload: Any) -> str:
    """Deterministic SHA-256 digest of structured payload without storing raw secrets."""
    canonical = json.dumps(payload, sort_keys=True, ensure_ascii=True, default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def compute_chain_hash(
    *,
    prev_hash: str,
    log_id: str,
    batch_id: str | None,
    event_type: str,
    actor_role: str,
    payload_hash: str,
    created_at_iso: str,
) -> str:
    """Compute tamper-evident chained SHA-256 hash linking each audit record to its predecessor."""
    material = "|".join(
        [
            prev_hash,
            log_id,
            batch_id or "",
            event_type,
            actor_role,
            payload_hash,
            created_at_iso,
        ]
    )
    return hashlib.sha256(material.encode("utf-8")).hexdigest()
