from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.engines.batch_optimizer import evaluate_order_group, solve_dhe_safe_subset_milp
from app.models import AuditLog, ExportBatch, ExportOrder, HITLApproval, SettlementRecord
from app.schemas import Gate1DecisionRequest
from app.security.auth import ActorContext, enforce_idempotency_key, enforce_role, get_actor_context
from app.security.policy_guard import check_gate1_transition
from app.services.audit_service import append_audit_event
from app.services.pdf_dossier import generate_batch_dossier_pdf
from app.services.seed_scenarios import ensure_default_policy

router = APIRouter(prefix="/api/v1/batches", tags=["Stage 1: Batch Optimizer & Gate 1"])


def _serialize_batch(b: ExportBatch) -> dict:
    return {
        "batch_id": b.batch_id,
        "scenario_id": b.scenario_id,
        "rule_id": b.rule_id,
        "status": b.status,
        "commodity_group": b.commodity_group,
        "buyer_code": b.buyer_code,
        "buyer_name": b.buyer_name,
        "hs_code": b.hs_code,
        "port_dest": b.port_dest,
        "order_count": b.order_count,
        "total_qty_mt": b.total_qty_mt,
        "total_fob_idr": b.total_fob_idr,
        "separate_dsi_fee_idr": b.separate_dsi_fee_idr,
        "batched_dsi_fee_idr": b.batched_dsi_fee_idr,
        "gross_saving_idr": b.gross_saving_idr,
        "delay_penalty_idr": b.delay_penalty_idr,
        "storage_cost_idr": b.storage_cost_idr,
        "dhe_lock_flag": b.dhe_lock_flag,
        "dhe_liquidity_cost_idr": b.dhe_liquidity_cost_idr,
        "net_saving_idr": b.net_saving_idr,
        "ml_delay_risk_score": b.ml_delay_risk_score,
        "recommendation": b.recommendation,
        "compliance_flags": json.loads(b.compliance_flags_json or "[]"),
        "rationale": b.rationale,
        "dossier_available": b.status in {"LOCKED_GATE1", "RECONCILED", "DISPUTE_OPENED", "MANUAL_HOLD"},
    }


@router.get("")
def list_batches(db: Session = Depends(get_db)):
    rows = db.query(ExportBatch).order_by(ExportBatch.created_at.desc()).all()
    return [_serialize_batch(b) for b in rows]


@router.post("/{batch_id}/gate1")
def decide_gate1(
    batch_id: str,
    req: Gate1DecisionRequest,
    db: Session = Depends(get_db),
    actor: ActorContext = Depends(get_actor_context),
):
    # OWASP API5 BFLA check: strictly COMMERCIAL_MANAGER
    enforce_role(actor, "COMMERCIAL_MANAGER", "Gate 1 (Commercial Batch Lock)")
    idem_key = enforce_idempotency_key(actor)

    batch = db.query(ExportBatch).filter(ExportBatch.batch_id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found.")

    check = check_gate1_transition(db, batch, idem_key)
    if check.idempotent_replay:
        return {
            "idempotent_replay": True,
            "approval_id": check.existing_approval_id,
            "batch": _serialize_batch(batch),
        }

    new_status = "LOCKED_GATE1" if req.decision == "APPROVED" else "REJECTED_GATE1"
    batch.status = new_status
    batch.gate1_idempotency_key = idem_key

    linked_orders = db.query(ExportOrder).filter(ExportOrder.batch_id == batch.batch_id).all()
    for o in linked_orders:
        o.status = "LOCKED_IN_BATCH" if req.decision == "APPROVED" else "OPEN"
        if req.decision == "REJECTED":
            o.batch_id = None

    approval_id = f"APPR-G1-{uuid.uuid4().hex[:8].upper()}"
    db.add(
        HITLApproval(
            approval_id=approval_id,
            batch_id=batch.batch_id,
            gate_type="GATE1",
            actor_role=actor.role,
            actor_name=actor.name,
            decision=req.decision,
            note=req.note,
            idempotency_key=idem_key,
        )
    )

    append_audit_event(
        db,
        event_type=f"GATE1_{req.decision}",
        actor_role=actor.role,
        batch_id=batch.batch_id,
        summary=f"Gate 1 {req.decision} by {actor.name} for {batch.batch_id}.",
        payload={
            "approval_id": approval_id,
            "batch_id": batch.batch_id,
            "decision": req.decision,
            "net_saving_idr": batch.net_saving_idr,
            "idempotency_key": idem_key,
        },
    )
    db.commit()
    return {
        "idempotent_replay": False,
        "approval_id": approval_id,
        "batch": _serialize_batch(batch),
    }


@router.post("/{batch_id}/apply-safe-split")
def apply_safe_milp_split(
    batch_id: str,
    db: Session = Depends(get_db),
    actor: ActorContext = Depends(get_actor_context),
):
    """
    1-Click UX Action for SPLIT_DHE_CLIFF batches:
    Executes the PuLP MILP solver to create a DHE-safe sub-batch (< USD 250k) ready for Gate 1
    and releases the remaining overflow order(s) back to OPEN for the next shipping window.
    """
    enforce_role(actor, "COMMERCIAL_MANAGER", "Gate 1 (Apply Safe MILP Split)")
    idem_key = enforce_idempotency_key(actor)

    batch = db.query(ExportBatch).filter(ExportBatch.batch_id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found.")
    if batch.status != "SPLIT_RECOMMENDED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Safe MILP split only applies to SPLIT_RECOMMENDED batches (current: '{batch.status}').",
        )

    linked_orders = db.query(ExportOrder).filter(ExportOrder.batch_id == batch.batch_id).all()
    if len(linked_orders) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Batch requires at least 2 linked orders to perform a split.",
        )

    rule = ensure_default_policy(db)
    safe_ids = solve_dhe_safe_subset_milp(linked_orders, rule)
    if not safe_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No safe sub-batch exists below the DHE threshold; keep orders separate.",
        )

    safe_orders = [o for o in linked_orders if o.order_id in safe_ids]
    overflow_orders = [o for o in linked_orders if o.order_id not in safe_ids]
    ev = evaluate_order_group(safe_orders, rule)

    # Mark original oversized draft as superseded and release overflow orders
    batch.status = "SPLIT_EXECUTED"
    for o in overflow_orders:
        o.batch_id = None
        o.status = "OPEN"

    new_batch_id = f"{batch.batch_id}-SAFE"
    safe_batch = ExportBatch(
        batch_id=new_batch_id,
        scenario_id=ev.scenario_id,
        rule_id=rule.rule_id,
        status="PENDING_GATE1",
        commodity_group=rule.commodity_code,
        buyer_code=ev.buyer_code,
        buyer_name=ev.buyer_name,
        hs_code=ev.hs_code,
        port_dest=ev.port_dest,
        order_count=ev.order_count,
        total_qty_mt=ev.total_qty_mt,
        total_fob_idr=ev.total_fob_idr,
        separate_dsi_fee_idr=ev.separate_dsi_fee_idr,
        batched_dsi_fee_idr=ev.batched_dsi_fee_idr,
        gross_saving_idr=ev.gross_saving_idr,
        delay_penalty_idr=ev.delay_penalty_idr,
        storage_cost_idr=ev.storage_cost_idr,
        dhe_lock_flag=ev.dhe_lock_flag,
        dhe_liquidity_cost_idr=ev.dhe_liquidity_cost_idr,
        net_saving_idr=ev.net_saving_idr,
        ml_delay_risk_score=ev.ml_delay_risk_score,
        recommendation=ev.recommendation,
        compliance_flags_json=json.dumps(ev.compliance_flags),
        rationale=ev.rationale,
    )
    db.add(safe_batch)
    db.flush()

    for o in safe_orders:
        o.batch_id = new_batch_id
        o.status = "PROPOSED_BATCH"

    append_audit_event(
        db,
        event_type="SAFE_MILP_SPLIT_APPLIED",
        actor_role=actor.role,
        batch_id=new_batch_id,
        summary=f"Split {batch.batch_id} into DHE-safe {new_batch_id} ({len(safe_orders)} POs) + {len(overflow_orders)} open.",
        payload={
            "parent_batch_id": batch.batch_id,
            "new_batch_id": new_batch_id,
            "safe_order_ids": safe_ids,
            "released_order_ids": [o.order_id for o in overflow_orders],
            "idempotency_key": idem_key,
        },
    )
    db.commit()
    return {
        "parent_batch_id": batch.batch_id,
        "safe_batch": _serialize_batch(safe_batch),
        "released_order_ids": [o.order_id for o in overflow_orders],
    }


@router.get("/{batch_id}/dossier.pdf")
def download_batch_dossier(batch_id: str, db: Session = Depends(get_db)):
    batch = db.query(ExportBatch).filter(ExportBatch.batch_id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found.")
    if batch.status not in {"LOCKED_GATE1", "RECONCILED", "DISPUTE_OPENED", "MANUAL_HOLD"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="PDF Dossier is locked until Commercial Manager approves Gate 1.",
        )

    orders = db.query(ExportOrder).filter(ExportOrder.batch_id == batch.batch_id).all()
    settlement = db.query(SettlementRecord).filter(SettlementRecord.batch_id == batch.batch_id).first()
    audits = db.query(AuditLog).filter(AuditLog.batch_id == batch.batch_id).order_by(AuditLog.id.asc()).all()

    pdf_bytes = generate_batch_dossier_pdf(batch, orders, settlement, audits)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="Dossier_{batch.batch_id}.pdf"'},
    )
