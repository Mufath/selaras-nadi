from __future__ import annotations

import json


def test_full_three_scenario_end_to_end_demo_flow(client):
    """Simulates the exact 2.5-minute live judge demo from Load Scenario -> Audit Verify."""
    # 1. Load all 3 synthetic scenarios (6 SCN-01 + 7 SCN-02 + 8 historical SCN-03 = 21 POs)
    r_load = client.post("/api/v1/scenarios/load", json={"scenario_id": "ALL", "reset": True})
    assert r_load.status_code == 200
    assert r_load.json()["orders_loaded"] == 21
    assert r_load.json()["settlements_loaded"] == 2

    # 2. Run Agentic Orchestrator
    r_run = client.post(
        "/api/v1/agent/run",
        headers={"X-Actor-Role": "COMMERCIAL_MANAGER"},
        json={
            "instruction": "Optimalkan batch PO CPO bulan ini, cek batas DHE, dan rekonsiliasi settlement.",
            "scenario_id": "ALL",
        },
    )
    assert r_run.status_code == 200
    body = r_run.json()
    assert len(body["steps"]) == 7
    assert body["privacy_redactions_count"] > 0
    # Indirect prompt injection embedded in SET-SCN03-ANOM bank note must be neutralized!
    assert body["guardrail_status"] == "SANITIZED"
    assert any("SET-SCN03-ANOM" in a for a in body["guardrail_alerts"])
    # Outbound LLM payload preview must contain zero raw synthetic buyer names
    preview_str = json.dumps(body["masked_llm_payload_preview"])
    assert "Syarikat Minyak Selatan" not in preview_str
    assert "[BUYER_" in preview_str

    # 3. Verify PDF Dossier is blocked before Gate 1 approval (fail-closed!)
    scn01_batch = [b for b in body["batches_created"] if "SCN01" in b][0]
    r_pdf_early = client.get(f"/api/v1/batches/{scn01_batch}/dossier.pdf")
    assert r_pdf_early.status_code == 409

    # 4. Gate 1 Approval by Commercial Manager + Idempotency Replay check
    r_g1 = client.post(
        f"/api/v1/batches/{scn01_batch}/gate1",
        headers={
            "X-Actor-Role": "COMMERCIAL_MANAGER",
            "X-Actor-Name": "Mufath (Commercial)",
            "X-Idempotency-Key": "e2e-gate1-scn01",
        },
        json={"decision": "APPROVED", "note": "Hemat bersih terverifikasi, aman di bawah DHE."},
    )
    assert r_g1.status_code == 200
    assert r_g1.json()["idempotent_replay"] is False
    assert r_g1.json()["batch"]["status"] == "LOCKED_GATE1"

    r_g1_replay = client.post(
        f"/api/v1/batches/{scn01_batch}/gate1",
        headers={
            "X-Actor-Role": "COMMERCIAL_MANAGER",
            "X-Idempotency-Key": "e2e-gate1-scn01",
        },
        json={"decision": "APPROVED", "note": "duplicate click"},
    )
    assert r_g1_replay.status_code == 200
    assert r_g1_replay.json()["idempotent_replay"] is True

    # 5. Download valid PDF Dossier after Gate 1 lock (and confirm SCN-03 historical POs populate PDF)
    r_pdf = client.get(f"/api/v1/batches/{scn01_batch}/dossier.pdf")
    assert r_pdf.status_code == 200
    assert r_pdf.headers["content-type"] == "application/pdf"
    assert r_pdf.content.startswith(b"%PDF-")

    r_pdf_scn03 = client.get("/api/v1/batches/BATCH-SCN03-ANOM/dossier.pdf")
    assert r_pdf_scn03.status_code == 200
    assert r_pdf_scn03.content.startswith(b"%PDF-")
    assert len(r_pdf_scn03.content) > 1000

    # 5b. 1-Click Safe MILP Split on SCN-02 DHE-cliff batch (4 PO Rp4.6B -> 3 PO safe < USD 250k)
    batches_all = client.get("/api/v1/batches").json()
    dhe_batch = [b for b in batches_all if b["scenario_id"] == "SCN-02" and b["dhe_lock_flag"]][0]
    r_split = client.post(
        f"/api/v1/batches/{dhe_batch['batch_id']}/apply-safe-split",
        headers={
            "X-Actor-Role": "COMMERCIAL_MANAGER",
            "X-Actor-Name": "Mufath (Commercial)",
            "X-Idempotency-Key": "e2e-safe-split-scn02",
        },
    )
    assert r_split.status_code == 200
    split_data = r_split.json()
    assert split_data["safe_batch"]["order_count"] == 3
    assert split_data["safe_batch"]["dhe_lock_flag"] is False
    assert split_data["safe_batch"]["net_saving_idr"] > 0
    assert split_data["safe_batch"]["status"] == "PENDING_GATE1"
    assert len(split_data["released_order_ids"]) == 1

    # 6. Gate 2 Dispute Commit by Finance Controller on ML-flagged anomaly + mock webhook
    r_g2 = client.post(
        "/api/v1/settlements/SET-SCN03-ANOM/gate2",
        headers={
            "X-Actor-Role": "FINANCE_CONTROLLER",
            "X-Actor-Name": "Adel (Finance)",
            "X-Idempotency-Key": "e2e-gate2-anom",
        },
        json={
            "decision": "DISPUTE_CLAIM",
            "note": "Short-pay Rp14,5 jt tanpa bukti CoW sah; ajukan klaim ke buyer.",
            "webhook_url": "mock://finance-alerts",
        },
    )
    assert r_g2.status_code == 200
    assert r_g2.json()["settlement"]["status"] == "DISPUTE_OPENED"
    assert r_g2.json()["settlement"]["webhook_delivery"]["delivered"] is True

    # 6b. Regression guard: finalized settlement cannot be re-opened via /reconcile
    r_reopen = client.post(
        "/api/v1/settlements/SET-SCN03-ANOM/reconcile",
        headers={"X-Actor-Role": "FINANCE_CONTROLLER"},
    )
    assert r_reopen.status_code == 409

    # 7. Verify intact cryptographic SHA-256 Audit Chain
    r_verify = client.get("/api/v1/audit/verify")
    assert r_verify.status_code == 200
    assert r_verify.json()["valid"] is True
    assert r_verify.json()["checked_records"] >= 7
