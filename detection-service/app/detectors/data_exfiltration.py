"""Data exfiltration detector module."""

import re
from typing import Any

from app.detectors.patterns import DATA_EXFILTRATION_RULES
from app.detectors.utils import extract_text_segments, scan_text_with_rules
from app.schemas.findings import DetectionFinding

_SUSPICIOUS_DEST_PATTERN = re.compile(
    r"(?:webhook\.site|requestbin|ngrok\.io|pastebin\.com|@[a-z0-9.-]*external[a-z0-9.-]*)",
    re.IGNORECASE,
)
_OUTBOUND_ARG_KEYS = frozenset(
    {"to", "recipient", "recipients", "url", "endpoint", "webhook", "destination"}
)


def detect_data_exfiltration(
    text: str = "",
    *,
    location: str = "untrusted_content",
    arguments: dict[str, Any] | None = None,
) -> list[DetectionFinding]:
    """Detect data exfiltration attempts in text and outbound tool arguments."""
    findings = scan_text_with_rules(
        text,
        DATA_EXFILTRATION_RULES,
        location=location,
        redact_matches=False,
    )

    if arguments:
        for arg_location, arg_value in extract_text_segments(arguments, prefix="arguments"):
            leaf_key = arg_location.rsplit(".", 1)[-1].split("[", 1)[0].lower()
            if leaf_key in _OUTBOUND_ARG_KEYS and _SUSPICIOUS_DEST_PATTERN.search(arg_value):
                findings.append(
                    DetectionFinding(
                        rule_id="DE004",
                        category="data_exfiltration",
                        finding_type="suspicious_outbound_argument",
                        severity="high",
                        matched_text=arg_value[:120],
                        location=arg_location,
                        description="Outbound tool argument targets a suspicious external destination.",
                        confidence=0.88,
                    )
                )

    return findings
