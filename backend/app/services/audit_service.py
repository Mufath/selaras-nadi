from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models import AuditLog
from app.schemas import AuditVerifyResponse
from app.security.crypto import GENESIS_HASH, compute_chain_hash, hash_payload


def append_audit_event(
    db: Session,
    *,
    event_type: str,
    actor_role: str,
    summary: str,
    payload: Dict[str, Any],
    batch_id: Optional[str] = None,
    run_id: Optional[str] = None,
    tool_name: Optional[str] = None,
) -> AuditLog:
    """
    Write an append-only, hash-chained audit record.
    Stores ONLY SHA-256 payload_hash - never plaintext classified contract text.
    """
    last_row = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
    prev_hash = last_row.entry_hash if last_row else GENESIS_HASH

    log_id = f"AUD-{uuid.uuid4().hex[:10].upper()}"
    created_at_iso = datetime.now(timezone.utc).isoformat()
    p_hash = hash_payload(payload)
    e_hash = compute_chain_hash(
        prev_hash=prev_hash,
        log_id=log_id,
        batch_id=batch_id,
        event_type=event_type,
        actor_role=actor_role,
        payload_hash=p_hash,
        created_at_iso=created_at_iso,
    )

    row = AuditLog(
        log_id=log_id,
        batch_id=batch_id,
        run_id=run_id,
        event_type=event_type,
        actor_role=actor_role,
        tool_name=tool_name,
        summary=summary[:300],
        payload_hash=p_hash,
        prev_hash=prev_hash,
        entry_hash=e_hash,
        created_at_iso=created_at_iso,
    )
    db.add(row)
    db.flush()
    return row


def verify_audit_chain(db: Session) -> AuditVerifyResponse:
    """Recompute every SHA-256 chain link in chronological order to detect any DB tampering."""
    rows = db.query(AuditLog).order_by(AuditLog.id.asc()).all()
    expected_prev = GENESIS_HASH

    for row in rows:
        if row.prev_hash != expected_prev:
            return AuditVerifyResponse(
                valid=False,
                checked_records=len(rows),
                broken_at_log_id=row.log_id,
                message=f"Chain discontinuity detected at {row.log_id} (prev_hash mismatch).",
            )
        recomputed = compute_chain_hash(
            prev_hash=row.prev_hash,
            log_id=row.log_id,
            batch_id=row.batch_id,
            event_type=row.event_type,
            actor_role=row.actor_role,
            payload_hash=row.payload_hash,
            created_at_iso=row.created_at_iso,
        )
        if recomputed != row.entry_hash:
            return AuditVerifyResponse(
                valid=False,
                checked_records=len(rows),
                broken_at_log_id=row.log_id,
                message=f"Tampering detected at {row.log_id} (entry_hash mismatch).",
            )
        expected_prev = row.entry_hash

    return AuditVerifyResponse(
        valid=True,
        checked_records=len(rows),
        broken_at_log_id=None,
        message=f"All {len(rows)} immutable audit log entries verified intact.",
    )
