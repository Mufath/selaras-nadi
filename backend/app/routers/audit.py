from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog
from app.schemas import AuditVerifyResponse
from app.services.audit_service import verify_audit_chain

router = APIRouter(prefix="/api/v1/audit", tags=["Immutable Audit Chain"])


@router.get("")
def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    rows = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "log_id": r.log_id,
            "batch_id": r.batch_id,
            "run_id": r.run_id,
            "event_type": r.event_type,
            "actor_role": r.actor_role,
            "tool_name": r.tool_name,
            "summary": r.summary,
            "payload_hash": r.payload_hash,
            "prev_hash": r.prev_hash,
            "entry_hash": r.entry_hash,
            "created_at_iso": r.created_at_iso,
        }
        for r in rows
    ]


@router.get("/verify", response_model=AuditVerifyResponse)
def verify_chain(db: Session = Depends(get_db)):
    return verify_audit_chain(db)
