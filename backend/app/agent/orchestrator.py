from __future__ import annotations

import json
import logging
import os
import time
import uuid
from typing import Any, Dict, List, Tuple

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

from app.agent.tools import (
    tool_fetch_open_orders,
    tool_fetch_pending_settlements,
    tool_get_active_policy,
    tool_propose_batch_drafts,
    tool_run_3way_reconcile_and_ml,
    tool_run_batch_optimizer,
    tool_sanitize_untrusted_documents,
)
from app.config import get_settings
from app.models import AgentRun, ExportBatch, ExportOrder, PolicyRule, SettlementRecord
from app.schemas import AgentRunResponse, AgentStepOut
from app.security.guardrails import scan_and_sanitize_untrusted_text
from app.security.privacy_masker import PrivacyMasker
from app.services.audit_service import append_audit_event
from app.services.seed_scenarios import ensure_default_policy


def _build_deterministic_summary(masked_payload: Dict[str, Any]) -> str:
    batches = masked_payload.get("batch_proposals", [])
    settlements = masked_payload.get("settlement_results", [])
    consolidatable = [b for b in batches if b.get("recommendation") == "CONSOLIDATE_APPROVED_DRAFT"]
    blocked = [b for b in batches if b.get("recommendation") in {"SPLIT_DHE_CLIFF", "KEEP_SEPARATE_PENALTY"}]
    refusals = [s for s in settlements if s.get("classification") == "NEED_MANUAL_REVIEW"]
    anomalies = [s for s in settlements if s.get("classification") == "ANOMALY_FLAGGED_GATE2"]
    total_net = sum(int(b.get("net_saving_idr", 0)) for b in consolidatable)
    return (
        f"Agen telah memecah instruksi menjadi serangkaian sub-tugas deterministik dengan perlindungan "
        f"Zero-Raw-Contract Privacy Masking. Tahap 1 menghasilkan {len(consolidatable)} usulan konsolidasi "
        f"layak (estimasi hemat bersih Rp{total_net:,}) dan {len(blocked)} grup ditahan/dipecah karena risiko "
        f"DHE USD 250.000 atau penalti keterlambatan, menunggu persetujuan Commercial Manager (Gate 1). "
        f"Tahap 2 mengevaluasi {len(settlements)} settlement dengan {len(anomalies)} anomali ML dan "
        f"{len(refusals)} refusal resmi (confidence < 0,70), menunggu keputusan Finance Controller (Gate 2)."
    )


def _resolve_gemini_candidate_models(client: Any, configured_model: str) -> List[str]:
    """
    Build an ordered list of free-tier Flash Gemini model candidates:
    1) Explicitly configured GEMINI_MODEL (if set)
    2) Live generateContent-capable Flash models discovered from client.models.list()
    3) Safe fallback Flash IDs
    """
    candidates: List[str] = []
    if configured_model and configured_model.strip():
        candidates.append(configured_model.strip())

    try:
        discovered: List[str] = []
        for m in client.models.list():
            name = str(getattr(m, "name", "") or "").replace("models/", "")
            low = name.lower()
            if not low.startswith("gemini-") or "flash" not in low:
                continue
            if any(skip in low for skip in ("tts", "image", "audio", "embedding", "live", "native", "customtools", "001")):
                continue
            actions = getattr(m, "supported_actions", None) or []
            if actions and "generateContent" not in actions:
                continue
            discovered.append(name)
        # Prefer latest generation Flash models first (reverse lexicographical favors newer versions)
        for name in sorted(set(discovered), reverse=True):
            if name not in candidates:
                candidates.append(name)
    except Exception:
        pass

    for fallback_name in ("gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"):
        if fallback_name not in candidates:
            candidates.append(fallback_name)

    return candidates[:4]


def _run_native_gemini_function_calling(
    *,
    db: Session,
    rule: PolicyRule,
    scenario_id: str,
    run_id: str,
    sanitized_instruction: str,
    masker: PrivacyMasker,
) -> Tuple[str, List[AgentStepOut], List[ExportBatch], List[Dict[str, Any]], Dict[str, Any], List[str], str]:
    """
    Native Google Gemini Function Calling loop with mandatory PrivacyMasker interception
    on EVERY tool output before sending back to Gemini (zero raw PII leaves trust boundary).
    """
    from google import genai
    from google.genai import types

    settings = get_settings()
    client = genai.Client(api_key=settings.gemini_api_key)
    candidate_models = _resolve_gemini_candidate_models(client, settings.gemini_model)

    # Declare strictly allowlisted tools (NO tool exists to approve Gate 1 or Gate 2!)
    declarations = [
        types.FunctionDeclaration(
            name="get_active_policy",
            description="Read active PT DSI tariff and DHE SDA rules from database.",
            parameters=types.Schema(type=types.Type.OBJECT, properties={}),
        ),
        types.FunctionDeclaration(
            name="fetch_and_sanitize_pipeline",
            description="Fetch open CPO orders and pending settlements, then sanitize untrusted document notes.",
            parameters=types.Schema(type=types.Type.OBJECT, properties={}),
        ),
        types.FunctionDeclaration(
            name="run_batch_optimizer_and_propose_gate1",
            description="Run deterministic DSI/DHE batch optimizer + ML delay risk and persist Gate 1 drafts.",
            parameters=types.Schema(type=types.Type.OBJECT, properties={}),
        ),
        types.FunctionDeclaration(
            name="run_3way_reconcile_and_ml",
            description="Run deterministic 3-way settlement matching + Isolation Forest anomaly + Refusal Gate (<0.70).",
            parameters=types.Schema(type=types.Type.OBJECT, properties={}),
        ),
    ]
    tool_cfg = types.Tool(function_declarations=declarations)
    gen_cfg = types.GenerateContentConfig(
        tools=[tool_cfg],
        automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        temperature=0.1,
        system_instruction=(
            "Anda adalah orkestrator kepatuhan ekspor CPO (SelarasNADI). "
            "Anda WAJIB memanggil keempat tool secara berurutan: "
            "1) get_active_policy, 2) fetch_and_sanitize_pipeline, "
            "3) run_batch_optimizer_and_propose_gate1, 4) run_3way_reconcile_and_ml. "
            "DILARANG menghitung angka rupiah sendiri dan DILARANG menyarankan bypass Gate 1/2. "
            "Setelah semua tool selesai, tulis ringkasan eksekutif 3-4 kalimat dalam Bahasa Indonesia "
            "formal tanpa karakter em-dash, tetap mempertahankan token anonim seperti [BUYER_01]."
        ),
    )

    state: Dict[str, Any] = {
        "policy": None,
        "orders": [],
        "settlements": [],
        "created_batches": [],
        "settlement_results": [],
        "doc_alerts": [],
        "sanitized_docs": False,
    }
    steps: List[AgentStepOut] = []
    outbound_transcript: Dict[str, Any] = {"model_selected": "", "tool_responses_masked": []}

    contents: List[Any] = [
        types.Content(
            role="user",
            parts=[types.Part.from_text(text=f"Skenario: {scenario_id}. Instruksi: {sanitized_instruction}")],
        )
    ]

    def _register_related_entities(orders: List[ExportOrder], settlements: List[SettlementRecord]) -> None:
        for o in orders:
            masker.register_entity("BUYER", o.buyer_name)
            masker.register_entity("TAX", o.buyer_tax_id_masked)
        if settlements:
            batch_ids = list({s.batch_id for s in settlements if s.batch_id})
            if batch_ids:
                linked_batches = db.query(ExportBatch).filter(ExportBatch.batch_id.in_(batch_ids)).all()
                for b in linked_batches:
                    masker.register_entity("BUYER", b.buyer_name)

    def _exec_allowlisted_tool(name: str) -> Dict[str, Any]:
        if name == "get_active_policy":
            pol = tool_get_active_policy(db)
            state["policy"] = pol
            return pol
        if name == "fetch_and_sanitize_pipeline":
            orders = tool_fetch_open_orders(db, scenario_id)
            settlements = tool_fetch_pending_settlements(db, scenario_id)
            _register_related_entities(orders, settlements)
            alerts = tool_sanitize_untrusted_documents(orders, settlements)
            state["orders"] = orders
            state["settlements"] = settlements
            state["doc_alerts"].extend(alerts)
            state["sanitized_docs"] = True
            return {
                "open_orders_count": len(orders),
                "pending_settlements_count": len(settlements),
                "injection_alerts_neutralized": alerts,
            }
        if name == "run_batch_optimizer_and_propose_gate1":
            if not state["orders"]:
                state["orders"] = tool_fetch_open_orders(db, scenario_id)
            if not state["sanitized_docs"]:
                _register_related_entities(state["orders"], state["settlements"])
                alerts = tool_sanitize_untrusted_documents(state["orders"], state["settlements"])
                state["doc_alerts"].extend(alerts)
                state["sanitized_docs"] = True
            evals = tool_run_batch_optimizer(state["orders"], rule)
            created = tool_propose_batch_drafts(db, evals, rule, run_id)
            state["created_batches"] = created
            for b in created:
                masker.register_entity("BUYER", b.buyer_name)
            return {
                "batch_proposals": [
                    {
                        "batch_id": b.batch_id,
                        "buyer_name": b.buyer_name,
                        "hs_code": b.hs_code,
                        "port_dest": b.port_dest,
                        "order_count": b.order_count,
                        "total_fob_idr": b.total_fob_idr,
                        "net_saving_idr": b.net_saving_idr,
                        "dhe_lock_flag": b.dhe_lock_flag,
                        "ml_delay_risk_score": b.ml_delay_risk_score,
                        "recommendation": b.recommendation,
                    }
                    for b in created
                ]
            }
        if name == "run_3way_reconcile_and_ml":
            if not state["settlements"]:
                state["settlements"] = tool_fetch_pending_settlements(db, scenario_id)
            if not state["sanitized_docs"]:
                _register_related_entities(state["orders"], state["settlements"])
                alerts = tool_sanitize_untrusted_documents(state["orders"], state["settlements"])
                state["doc_alerts"].extend(alerts)
                state["sanitized_docs"] = True
            res = tool_run_3way_reconcile_and_ml(db, state["settlements"], rule, run_id)
            state["settlement_results"] = res
            return {"settlement_results": res}
        return {"error": f"Tool '{name}' is not on the allowlist."}

    active_model = candidate_models[0]
    final_text = ""
    step_no = 2  # Step 1 is guardrail_scan_instruction added by caller
    for turn_idx in range(6):
        t0 = time.perf_counter()
        response = None
        if turn_idx == 0:
            last_exc: Exception | None = None
            for cand in candidate_models:
                try:
                    response = client.models.generate_content(
                        model=cand,
                        contents=contents,
                        config=gen_cfg,
                    )
                    active_model = cand
                    outbound_transcript["model_selected"] = active_model
                    break
                except Exception as exc:
                    last_exc = exc
                    msg = str(exc).lower()
                    if any(k in msg for k in ("not found", "404", "deprecated", "unsupported")):
                        continue
                    raise
            if response is None and last_exc is not None:
                raise last_exc
        else:
            response = client.models.generate_content(
                model=active_model,
                contents=contents,
                config=gen_cfg,
            )

        fn_calls = getattr(response, "function_calls", None) or []
        if not fn_calls:
            final_text = (getattr(response, "text", None) or "").strip()
            break

        # Append model turn
        if response.candidates and response.candidates[0].content:
            contents.append(response.candidates[0].content)

        response_parts = []
        for fc in fn_calls:
            raw_out = _exec_allowlisted_tool(fc.name)
            masked_out = masker.mask_payload(raw_out)
            serialized = json.dumps(masked_out, ensure_ascii=False)
            ok, leaks = masker.verify_no_leakage(serialized)
            if not ok:
                raise RuntimeError(f"Privacy leakage blocked before Gemini tool response: {leaks}")
            outbound_transcript["tool_responses_masked"].append({"tool": fc.name, "payload": masked_out})

            steps.append(
                AgentStepOut(
                    step_no=step_no,
                    tool_name=fc.name,
                    status="OK",
                    duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
                    summary=f"Gemini ({active_model}) invoked '{fc.name}' (masked outbound verified zero leaks).",
                    output_preview=masked_out if isinstance(masked_out, dict) else {"result": masked_out},
                )
            )
            step_no += 1
            response_parts.append(
                types.Part.from_function_response(name=fc.name, response={"result": masked_out})
            )

        contents.append(types.Content(role="user", parts=response_parts))

    # Ensure both stages executed even if Gemini stopped early
    if not state["created_batches"] and state["orders"]:
        _exec_allowlisted_tool("run_batch_optimizer_and_propose_gate1")
    if not state["settlement_results"] and state["settlements"]:
        _exec_allowlisted_tool("run_3way_reconcile_and_ml")

    if not final_text:
        final_text = _build_deterministic_summary(
            {
                "batch_proposals": [
                    {"recommendation": b.recommendation, "net_saving_idr": b.net_saving_idr}
                    for b in state["created_batches"]
                ],
                "settlement_results": state["settlement_results"],
            }
        )

    steps.append(
        AgentStepOut(
            step_no=step_no,
            tool_name="privacy_mask_and_synthesize",
            status="VERIFIED_ZERO_LEAK",
            duration_ms=1,
            summary=(
                f"Verified zero raw PII leakage across {len(outbound_transcript['tool_responses_masked'])} "
                f"Gemini ({active_model}) tool responses ({masker.redactions_count} redactions)."
            ),
            output_preview={"model": active_model, "redactions": masker.redactions_count, "outbound_leaks": 0},
        )
    )

    clean_summary = masker.rehydrate_text(final_text).replace("\u2014", " - ")
    return (
        "gemini_function_calling",
        steps,
        state["created_batches"],
        state["settlement_results"],
        outbound_transcript,
        state["doc_alerts"],
        clean_summary,
    )


def execute_agent_workflow(
    db: Session,
    *,
    instruction: str,
    scenario_id: str,
    actor_role: str,
) -> AgentRunResponse:
    """
    End-to-End Agentic Execution Loop:
    Observe -> Guardrail Scan -> Task Decomposition -> Tool Calling (Native Gemini Function Calling
    when GEMINI_API_KEY is configured, or seamless deterministic fallback) -> Zero-Raw-Contract
    Privacy Masking Vault -> Outbound Leak Check -> Persist Trace (NEVER commits Gate 1 or Gate 2!).
    """
    settings = get_settings()
    run_id = f"RUN-{uuid.uuid4().hex[:10].upper()}"
    steps: List[AgentStepOut] = []
    all_alerts: List[str] = []

    # Step 1: Prompt injection guardrail on user instruction
    t0 = time.perf_counter()
    instr_guard = scan_and_sanitize_untrusted_text(instruction, source_label="user_instruction")
    all_alerts.extend(instr_guard.alerts)
    steps.append(
        AgentStepOut(
            step_no=1,
            tool_name="guardrail_scan_instruction",
            status=instr_guard.status,
            duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
            summary=f"Input scanner ({instr_guard.status}); {len(instr_guard.alerts)} directive alert(s).",
            output_preview={"alerts": instr_guard.alerts},
        )
    )

    rule = ensure_default_policy(db)
    masker = PrivacyMasker()
    used_live_gemini = False

    created_batches: List[ExportBatch] = []
    settlement_results: List[Dict[str, Any]] = []
    masked_payload: Dict[str, Any] = {}
    llm_mode = "deterministic_fallback"
    executive_summary = ""

    # Attempt Native Gemini Function Calling when API key is configured (skip external calls during pytest)
    if (
        settings.gemini_api_key
        and settings.llm_provider.lower() == "gemini"
        and not os.environ.get("PYTEST_CURRENT_TEST")
    ):
        try:
            (
                llm_mode,
                gemini_steps,
                created_batches,
                settlement_results,
                masked_payload,
                doc_alerts,
                executive_summary,
            ) = _run_native_gemini_function_calling(
                db=db,
                rule=rule,
                scenario_id=scenario_id,
                run_id=run_id,
                sanitized_instruction=instr_guard.sanitized_text,
                masker=masker,
            )
            steps.extend(gemini_steps)
            all_alerts.extend(doc_alerts)
            used_live_gemini = True
        except Exception as exc:
            # Roll back partial uncommitted draft mutations before running clean fallback
            logger.warning("Gemini live run fell back to deterministic planner (%s)", type(exc).__name__)
            db.rollback()
            rule = ensure_default_policy(db)
            masker = PrivacyMasker()
            used_live_gemini = False

    if not used_live_gemini:
        # Step 2: Load active regulatory rules
        t0 = time.perf_counter()
        policy_dict = tool_get_active_policy(db)
        steps.append(
            AgentStepOut(
                step_no=2,
                tool_name="get_active_policy",
                status="OK",
                duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
                summary=(
                    f"Loaded {policy_dict['rule_id']} (fixed Rp{policy_dict['fixed_fee_idr']:,} + "
                    f"{policy_dict['var_fee_pct']*100:.2f}% FOB; DHE USD {policy_dict['dhe_threshold_usd']:,})."
                ),
                output_preview=policy_dict,
            )
        )

        # Step 3: Fetch open orders & pending settlements
        t0 = time.perf_counter()
        open_orders = tool_fetch_open_orders(db, scenario_id)
        pending_settlements = tool_fetch_pending_settlements(db, scenario_id)
        steps.append(
            AgentStepOut(
                step_no=3,
                tool_name="fetch_open_orders",
                status="OK",
                duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
                summary=f"Retrieved {len(open_orders)} open CPO POs and {len(pending_settlements)} pending settlements.",
                output_preview={"open_orders": len(open_orders), "pending_settlements": len(pending_settlements)},
            )
        )

        # Step 4: Indirect prompt-injection sanitization on untrusted document notes
        t0 = time.perf_counter()
        doc_alerts = tool_sanitize_untrusted_documents(open_orders, pending_settlements)
        all_alerts.extend(doc_alerts)
        steps.append(
            AgentStepOut(
                step_no=4,
                tool_name="sanitize_untrusted_documents",
                status="SANITIZED" if doc_alerts else "CLEAN",
                duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
                summary=f"Scanned untrusted PO/remittance notes; neutralized {len(doc_alerts)} indirect injection attempt(s).",
                output_preview={"neutralized_alerts": doc_alerts},
            )
        )

        # Step 5: Stage 1 - Deterministic Batch Optimizer + ML Delay Risk + Compliance Guard + Drafts
        t0 = time.perf_counter()
        evaluations = tool_run_batch_optimizer(open_orders, rule)
        created_batches = tool_propose_batch_drafts(db, evaluations, rule, run_id)
        steps.append(
            AgentStepOut(
                step_no=5,
                tool_name="run_batch_optimizer_and_propose_gate1",
                status="OK",
                duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
                summary=f"Evaluated {len(evaluations)} candidate group(s); persisted {len(created_batches)} Gate 1 draft(s).",
                output_preview={
                    "batches": [
                        {
                            "batch_id": b.batch_id,
                            "recommendation": b.recommendation,
                            "net_saving_idr": b.net_saving_idr,
                            "dhe_lock_flag": b.dhe_lock_flag,
                        }
                        for b in created_batches
                    ]
                },
            )
        )

        # Step 6: Stage 2 - Deterministic 3-Way Match + Isolation Forest + Refusal Gate
        t0 = time.perf_counter()
        settlement_results = tool_run_3way_reconcile_and_ml(db, pending_settlements, rule, run_id)
        steps.append(
            AgentStepOut(
                step_no=6,
                tool_name="run_3way_reconcile_and_ml",
                status="OK",
                duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
                summary=f"Reconciled {len(settlement_results)} settlement(s) via 3-way match + Isolation Forest.",
                output_preview={"settlements": settlement_results},
            )
        )

        # Step 7: Zero-Raw-Contract Privacy Masking + Outbound Leakage Check + Executive Synthesis
        t0 = time.perf_counter()
        for o in open_orders:
            masker.register_entity("BUYER", o.buyer_name)
            masker.register_entity("TAX", o.buyer_tax_id_masked)
        for b in created_batches:
            masker.register_entity("BUYER", b.buyer_name)
        if pending_settlements:
            linked_batch_ids = list({s.batch_id for s in pending_settlements if s.batch_id})
            if linked_batch_ids:
                for lb in db.query(ExportBatch).filter(ExportBatch.batch_id.in_(linked_batch_ids)).all():
                    masker.register_entity("BUYER", lb.buyer_name)

        raw_for_llm: Dict[str, Any] = {
            "policy": policy_dict,
            "batch_proposals": [
                {
                    "batch_id": b.batch_id,
                    "buyer_name": b.buyer_name,
                    "hs_code": b.hs_code,
                    "port_dest": b.port_dest,
                    "order_count": b.order_count,
                    "total_fob_idr": b.total_fob_idr,
                    "net_saving_idr": b.net_saving_idr,
                    "dhe_lock_flag": b.dhe_lock_flag,
                    "ml_delay_risk_score": b.ml_delay_risk_score,
                    "recommendation": b.recommendation,
                }
                for b in created_batches
            ],
            "settlement_results": settlement_results,
        }
        masked_payload = masker.mask_payload(raw_for_llm)
        serialized_outbound = json.dumps(masked_payload, ensure_ascii=False)
        no_leaks, leak_details = masker.verify_no_leakage(serialized_outbound)
        if not no_leaks:
            raise RuntimeError(f"Outbound privacy guardrail halted LLM dispatch: {leak_details}")

        llm_mode = "deterministic_fallback"
        executive_summary = masker.rehydrate_text(_build_deterministic_summary(masked_payload))

        steps.append(
            AgentStepOut(
                step_no=7,
                tool_name="privacy_mask_and_synthesize",
                status="VERIFIED_ZERO_LEAK",
                duration_ms=max(1, int((time.perf_counter() - t0) * 1000)),
                summary=(
                    f"Tokenized {masker.redactions_count} sensitive reference(s) before LLM "
                    f"(mode={llm_mode}, outbound_leaks=0)."
                ),
                output_preview={"redactions": masker.redactions_count, "mode": llm_mode},
            )
        )

    serialized_outbound = json.dumps(masked_payload, ensure_ascii=False)
    guardrail_status = "SANITIZED" if all_alerts else "CLEAN"
    run_record = AgentRun(
        run_id=run_id,
        scenario_id=scenario_id,
        mode=llm_mode,
        instruction_sanitized=instr_guard.sanitized_text,
        guardrail_status=guardrail_status,
        guardrail_alerts_json=json.dumps(all_alerts),
        privacy_redactions_count=masker.redactions_count,
        masked_llm_payload_json=serialized_outbound,
        steps_json=json.dumps([s.model_dump() for s in steps]),
        executive_summary=executive_summary,
    )
    db.add(run_record)

    append_audit_event(
        db,
        event_type="AGENT_WORKFLOW_COMPLETED",
        actor_role=actor_role,
        run_id=run_id,
        tool_name="execute_agent_workflow",
        summary=f"Run {run_id} finished ({llm_mode}, guardrail={guardrail_status}, redactions={masker.redactions_count}).",
        payload={
            "run_id": run_id,
            "guardrail_status": guardrail_status,
            "redactions": masker.redactions_count,
            "batches": [b.batch_id for b in created_batches],
            "settlements": [s["settlement_id"] for s in settlement_results],
        },
    )
    db.commit()

    return AgentRunResponse(
        run_id=run_id,
        scenario_id=scenario_id,
        mode=llm_mode,
        guardrail_status=guardrail_status,
        guardrail_alerts=all_alerts,
        privacy_redactions_count=masker.redactions_count,
        masked_llm_payload_preview=masked_payload,
        steps=steps,
        batches_created=[b.batch_id for b in created_batches],
        settlements_evaluated=[s["settlement_id"] for s in settlement_results],
        executive_summary=executive_summary,
    )
