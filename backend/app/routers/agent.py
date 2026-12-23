from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.agent.orchestrator import execute_agent_workflow
from app.database import get_db
from app.models import AgentRun
from app.schemas import AgentRunRequest, AgentRunResponse
from app.security.auth import ActorContext, get_actor_context

router = APIRouter(prefix="/api/v1/agent", tags=["Agentic Orchestrator"])


@router.post("/run", response_model=AgentRunResponse)
def run_agent(
    req: AgentRunRequest,
    db: Session = Depends(get_db),
    actor: ActorContext = Depends(get_actor_context),
):
    return execute_agent_workflow(
        db,
        instruction=req.instruction,
        scenario_id=req.scenario_id,
        actor_role=actor.role,
    )


@router.get("/runs")
def list_agent_runs(db: Session = Depends(get_db)):
    runs = db.query(AgentRun).order_by(AgentRun.created_at.desc()).limit(20).all()
    return [
        {
            "run_id": r.run_id,
            "scenario_id": r.scenario_id,
            "mode": r.mode,
            "guardrail_status": r.guardrail_status,
            "privacy_redactions_count": r.privacy_redactions_count,
            "created_at": r.created_at.isoformat(),
        }
        for r in runs
    ]


@router.get("/runs/{run_id}")
def get_agent_run(run_id: str, db: Session = Depends(get_db)):
    r = db.query(AgentRun).filter(AgentRun.run_id == run_id).first()
    if not r:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent run not found.")
    return {
        "run_id": r.run_id,
        "scenario_id": r.scenario_id,
        "mode": r.mode,
        "instruction_sanitized": r.instruction_sanitized,
        "guardrail_status": r.guardrail_status,
        "guardrail_alerts": json.loads(r.guardrail_alerts_json or "[]"),
        "privacy_redactions_count": r.privacy_redactions_count,
        "masked_llm_payload_preview": json.loads(r.masked_llm_payload_json or "{}"),
        "steps": json.loads(r.steps_json or "[]"),
        "executive_summary": r.executive_summary,
        "created_at": r.created_at.isoformat(),
    }
