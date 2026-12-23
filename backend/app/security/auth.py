from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from fastapi import Header, HTTPException, status

ALLOWED_ROLES = {"COMMERCIAL_MANAGER", "FINANCE_CONTROLLER", "AUDITOR"}


@dataclass(frozen=True)
class ActorContext:
    role: str
    name: str
    idempotency_key: Optional[str] = None


def get_actor_context(
    x_actor_role: str = Header(default="COMMERCIAL_MANAGER", alias="X-Actor-Role"),
    x_actor_name: str = Header(default="Demo Operator", alias="X-Actor-Name"),
    x_idempotency_key: Optional[str] = Header(default=None, alias="X-Idempotency-Key"),
) -> ActorContext:
    role_norm = x_actor_role.strip().upper()
    if role_norm not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid actor role. Allowed: COMMERCIAL_MANAGER, FINANCE_CONTROLLER, AUDITOR.",
        )
    clean_name = x_actor_name.strip()[:80] or "Demo Operator"
    clean_idem = x_idempotency_key.strip()[:120] if x_idempotency_key else None
    return ActorContext(role=role_norm, name=clean_name, idempotency_key=clean_idem)


def enforce_role(actor: ActorContext, required_role: str, gate_label: str) -> None:
    """Strict server-side BFLA protection (OWASP API5): Commercial cannot approve Gate 2 & vice versa."""
    if actor.role != required_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Access denied (BFLA guard): {gate_label} requires role '{required_role}', "
                f"but received '{actor.role}'."
            ),
        )


def enforce_idempotency_key(actor: ActorContext) -> str:
    if not actor.idempotency_key or len(actor.idempotency_key) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Header 'X-Idempotency-Key' (min. 6 chars) is required for state-mutating HITL commits.",
        )
    return actor.idempotency_key
