from __future__ import annotations

import ipaddress
import socket
from datetime import datetime, timezone
from typing import Any, Dict
from urllib.parse import urlparse

import httpx

from app.config import get_settings


class SSRFBlockedError(ValueError):
    """Raised when a webhook target violates SSRF protection rules (OWASP API7)."""


def validate_webhook_url(url: str) -> str:
    """
    Validate webhook destination against SSRF attacks:
    - Allows 'mock://<channel>' for safe local/demo execution.
    - For external URLs: requires ALLOW_EXTERNAL_WEBHOOKS=true, HTTPS scheme,
      and blocks loopback, RFC1918 private, link-local, cloud metadata (169.254.169.254),
      multicast, and reserved IPs.
    """
    cleaned = (url or "").strip()
    if not cleaned:
        raise SSRFBlockedError("Webhook URL cannot be empty.")

    parsed = urlparse(cleaned)
    if parsed.scheme == "mock":
        if not parsed.netloc or any(c in parsed.netloc for c in ("/", "\\", "..")):
            raise SSRFBlockedError("Invalid mock webhook channel name.")
        return cleaned

    settings = get_settings()
    if parsed.scheme != "https":
        raise SSRFBlockedError("External webhooks must use HTTPS scheme only.")
    if not parsed.hostname:
        raise SSRFBlockedError("Webhook URL missing hostname.")

    host = parsed.hostname.lower()
    if host in {"localhost", "metadata.google.internal", "169.254.169.254"}:
        raise SSRFBlockedError(f"Blocked internal/metadata host: {host}")

    # Check literal IP or resolved DNS addresses
    try:
        ip_obj = ipaddress.ip_address(host)
        ips = [ip_obj]
    except ValueError:
        if not settings.allow_external_webhooks:
            raise SSRFBlockedError(
                "External webhooks are disabled in demo mode (use mock://finance-alerts)."
            )
        try:
            infos = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
            ips = [ipaddress.ip_address(info[4][0]) for info in infos]
        except socket.gaierror as exc:
            raise SSRFBlockedError(f"Unable to resolve webhook host: {host}") from exc

    for ip in ips:
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        ):
            raise SSRFBlockedError(f"Blocked non-public IP address: {ip}")

    if not settings.allow_external_webhooks:
        raise SSRFBlockedError(
            "External webhooks are disabled in demo mode (use mock://finance-alerts)."
        )
    return cleaned


def dispatch_webhook(url: str, event_payload: Dict[str, Any]) -> Dict[str, Any]:
    """Send notification payload safely after Gate 2 approval."""
    safe_url = validate_webhook_url(url)
    timestamp = datetime.now(timezone.utc).isoformat()
    if safe_url.startswith("mock://"):
        return {
            "delivered": True,
            "mode": "mock_sink",
            "target": safe_url,
            "http_status": 200,
            "dispatched_at": timestamp,
            "event_type": event_payload.get("event_type", "GATE2_COMMITTED"),
        }

    with httpx.Client(timeout=4.0, follow_redirects=False) as client:
        resp = client.post(safe_url, json=event_payload)
        return {
            "delivered": 200 <= resp.status_code < 300,
            "mode": "https",
            "target": safe_url,
            "http_status": resp.status_code,
            "dispatched_at": timestamp,
        }
