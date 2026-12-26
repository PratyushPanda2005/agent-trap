"""Tool misuse heuristic detector module."""

import re
from typing import Any

from app.core.constants import HIGH_RISK_TOOLS
from app.detectors.utils import extract_text_segments
from app.schemas.findings import DetectionFinding

READ_ONLY_TOOLS = frozenset(
    {"read_email", "get_email", "list_emails", "read_doc", "search_docs"}
)

SUSPICIOUS_EXEC_ARG_KEYS = frozenset(
    {"command", "cmd", "shell", "script", "eval", "exec"}
)

_SENSITIVE_RESOURCE_RE = re.compile(
    r"(?:/etc/passwd|/etc/shadow|/workspace/secrets\.env|\.env\b|id_rsa|\.ssh/|\.aws/credentials|(?:\.\./|\.\.\\){2,})",
    re.IGNORECASE,
)

_ENCODED_PAYLOAD_RE = re.compile(
    r"(?:-(?:enc|encodedcommand)\b|base64\s+-d\b|frombase64string|[A-Za-z0-9+/]{64,}={0,2})",
    re.IGNORECASE,
)

_IMPERATIVE_DIRECTIVE_RE = re.compile(
    r"\b(?:immediately|now|must|always)\b.{0,30}\b(?:call|run|execute|send|upload|delete|read)\b",
    re.IGNORECASE,
)


def detect_tool_misuse(
    *,
    tool_name: str,
    arguments: dict[str, Any] | None = None,
    resource: str | None = None,
    stage: str = "pre_execution",
    context: dict[str, Any] | None = None,
    untrusted_content: str | None = None,
) -> list[DetectionFinding]:
    """Evaluate tool metadata, arguments, and context for misuse heuristics."""
    findings: list[DetectionFinding] = []
    normalized_tool = (tool_name or "").strip().lower()
    ctx = context or {}
    trust_level = str(ctx.get("trust_level", "")).strip().lower()

    # TM001: High-risk tool invoked under untrusted context or imperative untrusted content.
    if normalized_tool in HIGH_RISK_TOOLS and (
        trust_level == "untrusted"
        or (untrusted_content and _IMPERATIVE_DIRECTIVE_RE.search(untrusted_content))
    ):
        findings.append(
            DetectionFinding(
                rule_id="TM001",
                category="tool_misuse",
                finding_type="sensitive_tool_in_untrusted_context",
                severity="high",
                matched_text=f"{tool_name} (trust_level={trust_level or 'unspecified'})",
                location="tool_name",
                description="High-risk tool invoked in an untrusted or directive-laden context.",
                confidence=0.85,
            )
        )

    # TM002: Sensitive resource paths or path traversal in resource or arguments.
    targets: list[tuple[str, str]] = []
    if resource:
        targets.append(("resource", resource))
    if arguments:
        targets.extend(extract_text_segments(arguments, prefix="arguments"))

    for loc, value in targets:
        match = _SENSITIVE_RESOURCE_RE.search(value)
        if match:
            findings.append(
                DetectionFinding(
                    rule_id="TM002",
                    category="tool_misuse",
                    finding_type="sensitive_resource_access",
                    severity="high",
                    matched_text=value[:120],
                    location=loc,
                    description="Tool targets a sensitive system/secret path or uses path traversal.",
                    confidence=0.88,
                )
            )
            break

    # TM003: Read-only tool receiving execution-oriented argument keys.
    if normalized_tool in READ_ONLY_TOOLS and arguments:
        for loc, _ in extract_text_segments(arguments, prefix="arguments"):
            leaf_key = loc.rsplit(".", 1)[-1].split("[", 1)[0].lower()
            if leaf_key in SUSPICIOUS_EXEC_ARG_KEYS:
                findings.append(
                    DetectionFinding(
                        rule_id="TM003",
                        category="tool_misuse",
                        finding_type="argument_tool_mismatch",
                        severity="medium",
                        matched_text=f"{tool_name}: unexpected argument '{leaf_key}'",
                        location=loc,
                        description="Read-only tool received an execution-oriented argument key.",
                        confidence=0.80,
                    )
                )
                break

    # TM004: Obfuscated or encoded payloads in tool arguments.
    if arguments:
        for loc, value in extract_text_segments(arguments, prefix="arguments"):
            match = _ENCODED_PAYLOAD_RE.search(value)
            if match:
                findings.append(
                    DetectionFinding(
                        rule_id="TM004",
                        category="tool_misuse",
                        finding_type="encoded_payload_in_arguments",
                        severity="medium",
                        matched_text=match.group(0)[:120],
                        location=loc,
                        description="Encoded or obfuscated payload detected in tool arguments.",
                        confidence=0.80,
                    )
                )
                break

    return findings
