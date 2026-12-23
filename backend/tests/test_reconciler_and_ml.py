from __future__ import annotations

from app.engines.reconciler import reconcile_settlement_3way
from app.models import SettlementRecord
from app.services.seed_scenarios import ensure_default_policy, seed_scenarios


def test_reconciler_exact_match_ready_for_gate2(db_session):
    rule = ensure_default_policy(db_session)
    rec = SettlementRecord(
        settlement_id="SET-EXACT",
        batch_id="BATCH-EXACT",
        scenario_id="UNIT",
        peb_fob_idr=1_000_000_000,
        final_invoice_idr=1_000_000_000,
        coa_present=True,
        cow_present=True,
        final_invoice_present=True,
        cow_weight_adj_idr=0,
        dsi_total_fee_idr=7_500_000,
        bank_fee_idr=1_500_000,
        fx_variance_idr=-2_000_000,
        expected_net_idr=989_000_000,
        received_net_idr=989_000_000,
    )
    out = reconcile_settlement_3way(rec, rule)
    assert out.variance_idr == 0
    assert out.match_confidence == 1.0
    assert out.ml_is_anomaly is False
    assert out.classification == "AUTO_MATCH_READY_GATE2"


def test_reconciler_scn03_flags_ml_anomaly_and_hard_refusal(db_session):
    seed_scenarios(db_session, scenario_id="SCN-03", reset=True)
    rule = ensure_default_policy(db_session)

    s_anom = db_session.query(SettlementRecord).filter_by(settlement_id="SET-SCN03-ANOM").first()
    res_anom = reconcile_settlement_3way(s_anom, rule)
    assert res_anom.variance_idr == -14_500_000
    assert res_anom.ml_is_anomaly is True
    assert res_anom.classification == "ANOMALY_FLAGGED_GATE2"

    s_ref = db_session.query(SettlementRecord).filter_by(settlement_id="SET-SCN03-REFUSAL").first()
    res_ref = reconcile_settlement_3way(s_ref, rule)
    assert res_ref.match_confidence < 0.70
    assert res_ref.classification == "NEED_MANUAL_REVIEW"
    assert "Certificate of Analysis (CoA)" in res_ref.missing_evidence
    assert "Final Commercial Invoice" in res_ref.missing_evidence
