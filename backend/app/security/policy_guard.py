from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import ExportBatch, HITLApproval, SettlementRecord


@dataclass(frozen=True)
class GateCheckOutcome:
    allowed: bool
    idempotent_replay: bool
    existing_approval_id: Optional[str] = None
    reason: str = "OK"


def check_gate1_transition(
    db: Session,
    batch: ExportBatch,
    idempotency_key: str,
) -> GateCheckOutcome:
    """Fail-closed Gate 1 state machine & idempotency guard."""
    existing = (
        db.query(HITLApproval)
        .filter(HITLApproval.idempotency_key == idempotency_key)
        .first()
    )
    if existing:
        if existing.batch_id != batch.batch_id or existing.gate_type != "GATE1":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Idempotency key already used for a different Gate 1 resource.",
            )
        return GateCheckOutcome(
            allowed=True,
            idempotent_replay=True,
            existing_approval_id=existing.approval_id,
            reason="Idempotent replay - state unchanged.",
        )

    if batch.status not in {"PENDING_GATE1", "DRAFT", "SPLIT_RECOMMENDED"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Batch {batch.batch_id} cannot process Gate 1 from status '{batch.status}'.",
        )
    return GateCheckOutcome(allowed=True, idempotent_replay=False)


def check_gate2_transition(
    db: Session,
    settlement: SettlementRecord,
    batch: ExportBatch,
    idempotency_key: str,
) -> GateCheckOutcome:
    """Fail-closed Gate 2 state machine & idempotency guard."""
    existing = (
        db.query(HITLApproval)
        .filter(HITLApproval.idempotency_key == idempotency_key)
        .first()
    )
    if existing:
        if existing.settlement_id != settlement.settlement_id or existing.gate_type != "GATE2":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Idempotency key already used for a different Gate 2 resource.",
            )
        return GateCheckOutcome(
            allowed=True,
            idempotent_replay=True,
            existing_approval_id=existing.approval_id,
            reason="Idempotent replay - webhook and journal lock not duplicated.",
        )

    if batch.status not in {"LOCKED_GATE1", "RECONCILED", "DISPUTE_OPENED", "MANUAL_HOLD"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Gate 2 blocked: Batch {batch.batch_id} must pass Gate 1 first (current: '{batch.status}').",
        )

    if settlement.status not in {
        "PENDING_GATE2",
        "NEED_MANUAL_REVIEW",
        "ANOMALY_FLAGGED_GATE2",
        "VARIANCE_EXPLAINED_GATE2",
        "AUTO_MATCH_READY_GATE2",
    }:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Settlement {settlement.settlement_id} cannot process Gate 2 from status '{settlement.status}'.",
        )
    return GateCheckOutcome(allowed=True, idempotent_replay=False)
