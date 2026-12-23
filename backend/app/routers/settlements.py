from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.engines.reconciler import reconcile_settlement_3way
from app.models import ExportBatch, HITLApproval, SettlementRecord
from app.schemas import Gate2DecisionRequest
from app.security.auth import ActorContext, enforce_idempotency_key, enforce_role, get_actor_context
from app.security.policy_guard import check_gate2_transition
from app.security.webhook import SSRFBlockedError, dispatch_webhook
from app.services.audit_service import append_audit_event
from app.services.seed_scenarios import ensure_default_policy

router = APIRouter(prefix="/api/v1/settlements", tags=["Stage 2: Settlement Reconciler & Gate 2"])


def _serialize_settlement(s: SettlementRecord) -> dict:
    return {
        "settlement_id": s.settlement_id,
        "batch_id": s.batch_id,
        "scenario_id": s.scenario_id,
        "peb_fob_idr": s.peb_fob_idr,
        "final_invoice_idr": s.final_invoice_idr,
        "coa_present": s.coa_present,
        "cow_present": s.cow_present,
        "final_invoice_present": s.final_invoice_present,
        "cow_weight_adj_idr": s.cow_weight_adj_idr,
        "dsi_total_fee_idr": s.dsi_total_fee_idr,
        "bank_fee_idr": s.bank_fee_idr,
        "fx_variance_idr": s.fx_variance_idr,
        "expected_net_idr": s.expected_net_idr,
        "received_net_idr": s.received_net_idr,
        "variance_idr": s.variance_idr,
        "unexplained_variance_idr": s.unexplained_variance_idr,
        "fx_rate_used": s.fx_rate_used,
        "ml_anomaly_score": s.ml_anomaly_score,
        "ml_is_anomaly": s.ml_is_anomaly,
        "match_confidence": s.match_confidence,
        "classification": s.classification,
        "status": s.status,
        "webhook_delivery": json.loads(s.webhook_delivery_json) if s.webhook_delivery_json else None,
        "classified_bank_acct_encrypted": bool(s.encrypted_bank_acct_ref),
    }


@router.get("")
def list_settlements(db: Session = Depends(get_db)):
    rows = db.query(SettlementRecord).order_by(SettlementRecord.settlement_id.asc()).all()
    return [_serialize_settlement(s) for s in rows]


@router.post("/{settlement_id}/reconcile")
def reconcile_single(
    settlement_id: str,
    db: Session = Depends(get_db),
    actor: ActorContext = Depends(get_actor_context),
):
    s = db.query(SettlementRecord).filter(SettlementRecord.settlement_id == settlement_id).first()
    if not s:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Settlement not found.")
    if s.status in {"RECONCILED", "DISPUTE_OPENED", "MANUAL_HOLD"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Settlement {s.settlement_id} is already finalized with status '{s.status}' and cannot be re-opened.",
        )
    rule = ensure_default_policy(db)
    outcome = reconcile_settlement_3way(s, rule)
    s.expected_net_idr = outcome.expected_net_idr
    s.variance_idr = outcome.variance_idr
    s.unexplained_variance_idr = outcome.unexplained_variance_idr
    s.ml_anomaly_score = outcome.ml_anomaly_score
    s.ml_is_anomaly = outcome.ml_is_anomaly
    s.match_confidence = outcome.match_confidence
    s.classification = outcome.classification
    s.status = outcome.next_status

    append_audit_event(
        db,
        event_type="SETTLEMENT_RECONCILED_MANUAL_TRIGGER",
        actor_role=actor.role,
        batch_id=s.batch_id,
        summary=f"Re-ran 3-way match on {s.settlement_id}: {outcome.classification} (conf={outcome.match_confidence:.2f}).",
        payload={
            "settlement_id": s.settlement_id,
            "variance_idr": outcome.variance_idr,
            "classification": outcome.classification,
        },
    )
    db.commit()
    return {
        "settlement": _serialize_settlement(s),
        "explanation": outcome.explanation,
        "missing_evidence": outcome.missing_evidence,
    }


@router.post("/{settlement_id}/gate2")
def decide_gate2(
    settlement_id: str,
    req: Gate2DecisionRequest,
    db: Session = Depends(get_db),
    actor: ActorContext = Depends(get_actor_context),
):
    # OWASP API5 BFLA check: strictly FINANCE_CONTROLLER
    enforce_role(actor, "FINANCE_CONTROLLER", "Gate 2 (Finance Reconciliation Commit)")
    idem_key = enforce_idempotency_key(actor)

    s = db.query(SettlementRecord).filter(SettlementRecord.settlement_id == settlement_id).first()
    if not s:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Settlement not found.")
    batch = db.query(ExportBatch).filter(ExportBatch.batch_id == s.batch_id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent batch not found.")

    check = check_gate2_transition(db, s, batch, idem_key)
    if check.idempotent_replay:
        return {
            "idempotent_replay": True,
            "approval_id": check.existing_approval_id,
            "settlement": _serialize_settlement(s),
        }

    status_map = {
        "APPROVED": "RECONCILED",
        "DISPUTE_CLAIM": "DISPUTE_OPENED",
        "HOLD_MANUAL": "MANUAL_HOLD",
    }
    target_status = status_map[req.decision]

    webhook_result = None
    if req.webhook_url:
        try:
            webhook_result = dispatch_webhook(
                req.webhook_url,
                {
                    "event_type": f"GATE2_{req.decision}",
                    "batch_id": batch.batch_id,
                    "settlement_id": s.settlement_id,
                    "status": target_status,
                    "variance_idr": s.variance_idr,
                    "actor_role": actor.role,
                },
            )
        except SSRFBlockedError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Webhook blocked by SSRF security guard: {exc}",
            ) from exc

    s.status = target_status
    s.gate2_idempotency_key = idem_key
    s.webhook_delivery_json = json.dumps(webhook_result) if webhook_result else None
    batch.status = target_status

    approval_id = f"APPR-G2-{uuid.uuid4().hex[:8].upper()}"
    db.add(
        HITLApproval(
            approval_id=approval_id,
            batch_id=batch.batch_id,
            settlement_id=s.settlement_id,
            gate_type="GATE2",
            actor_role=actor.role,
            actor_name=actor.name,
            decision=req.decision,
            note=req.note,
            idempotency_key=idem_key,
        )
    )

    append_audit_event(
        db,
        event_type=f"GATE2_{req.decision}",
        actor_role=actor.role,
        batch_id=batch.batch_id,
        summary=f"Gate 2 {req.decision} by {actor.name} for {s.settlement_id} -> {target_status}.",
        payload={
            "approval_id": approval_id,
            "settlement_id": s.settlement_id,
            "decision": req.decision,
            "variance_idr": s.variance_idr,
            "webhook_target": req.webhook_url,
            "idempotency_key": idem_key,
        },
    )
    db.commit()
    return {
        "idempotent_replay": False,
        "approval_id": approval_id,
        "settlement": _serialize_settlement(s),
    }
