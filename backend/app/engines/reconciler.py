from __future__ import annotations

from dataclasses import dataclass
from typing import List

from app.engines.ml_risk import score_settlement_anomaly
from app.models import PolicyRule, SettlementRecord


@dataclass(frozen=True)
class ReconciliationOutcome:
    expected_net_idr: int
    variance_idr: int
    unexplained_variance_idr: int
    ml_anomaly_score: float
    ml_is_anomaly: bool
    match_confidence: float
    classification: str
    next_status: str
    explanation: str
    missing_evidence: List[str]


def reconcile_settlement_3way(
    record: SettlementRecord,
    rule: PolicyRule,
) -> ReconciliationOutcome:
    """
    Deterministic 3-Way Match (Contract/PEB vs CoA/CoW + Final Invoice vs Bank Settlement)
    + Local IsolationForest anomaly scoring
    + Hard Refusal Gate when match_confidence < rule.confidence_threshold (default 0.70).
    """
    missing: List[str] = []
    confidence = 1.0

    if not record.coa_present:
        missing.append("Certificate of Analysis (CoA)")
        confidence -= 0.22
    if not record.cow_present:
        missing.append("Certificate of Weight (CoW)")
        confidence -= 0.22
    if not record.final_invoice_present or record.final_invoice_idr is None:
        missing.append("Final Commercial Invoice")
        confidence -= 0.30

    # Base invoice amount reconciled against PEB + CoW weight adjustment
    invoice_base = (
        int(record.final_invoice_idr)
        if record.final_invoice_idr is not None
        else int(record.peb_fob_idr) + int(record.cow_weight_adj_idr)
    )
    expected_net = (
        invoice_base
        - int(record.dsi_total_fee_idr)
        - int(record.bank_fee_idr)
        + int(record.fx_variance_idr)
    )
    variance = int(record.received_net_idr) - expected_net
    unexplained = variance

    # Further reduce confidence if large discrepancy has no documentary support
    rel_unexplained = abs(unexplained) / max(float(record.peb_fob_idr), 1.0)
    if rel_unexplained > 0.03 and missing:
        confidence -= 0.15
    confidence = round(max(0.05, min(1.0, confidence)), 2)

    ml_pred = score_settlement_anomaly(
        peb_fob_idr=int(record.peb_fob_idr),
        unexplained_variance_idr=unexplained,
        fx_variance_idr=int(record.fx_variance_idr),
        bank_fee_idr=int(record.bank_fee_idr),
        cow_weight_adj_idr=int(record.cow_weight_adj_idr),
    )

    if confidence < float(rule.confidence_threshold):
        classification = "NEED_MANUAL_REVIEW"
        next_status = "NEED_MANUAL_REVIEW"
        explanation = (
            f"REFUSAL RESMI: Skor confidence bukti {confidence:.2f} < ambang {rule.confidence_threshold:.2f}. "
            f"Dokumen kurang: {', '.join(missing)}. Agen menolak menebak perlakuan selisih; wajib verifikasi Finance Controller."
        )
    elif ml_pred.is_anomaly or abs(unexplained) > int(0.005 * record.peb_fob_idr):
        classification = "ANOMALY_FLAGGED_GATE2"
        next_status = "ANOMALY_FLAGGED_GATE2"
        explanation = (
            f"ANOMALI TERDETEKSI (Isolation Forest={ml_pred.anomaly_score:.2f}): "
            f"Selisih tak terjelaskan Rp{unexplained:,} ({rel_unexplained * 100:.2f}% FOB). "
            f"Alasan: {ml_pred.reason}. Menunggu keputusan Gate 2 (Approve/Dispute Claim)."
        )
    elif abs(variance) == 0:
        classification = "AUTO_MATCH_READY_GATE2"
        next_status = "AUTO_MATCH_READY_GATE2"
        explanation = (
            "3-Way Match cocok 100% setelah memperhitungkan tarif DSI, biaya bank, dan kurs. "
            "Siap disetujui Finance Controller pada Gate 2."
        )
    else:
        classification = "VARIANCE_EXPLAINED_GATE2"
        next_status = "VARIANCE_EXPLAINED_GATE2"
        explanation = (
            f"Selisih minor Rp{variance:,} masih dalam toleransi wajar kurs/pembulatan bank "
            f"(skor anomali ML {ml_pred.anomaly_score:.2f}). Menunggu persetujuan Gate 2."
        )

    return ReconciliationOutcome(
        expected_net_idr=expected_net,
        variance_idr=variance,
        unexplained_variance_idr=unexplained,
        ml_anomaly_score=ml_pred.anomaly_score,
        ml_is_anomaly=ml_pred.is_anomaly,
        match_confidence=confidence,
        classification=classification,
        next_status=next_status,
        explanation=explanation,
        missing_evidence=missing,
    )
