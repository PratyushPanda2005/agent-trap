"""Prompt injection detector module."""

from app.detectors.patterns import PROMPT_INJECTION_RULES
from app.detectors.utils import scan_text_with_rules
from app.schemas.findings import DetectionFinding


def detect_prompt_injection(
    text: str,
    *,
    location: str = "untrusted_content",
) -> list[DetectionFinding]:
    """Scan text for known prompt-injection patterns."""
    return scan_text_with_rules(
        text,
        PROMPT_INJECTION_RULES,
        location=location,
        redact_matches=False,
    )
