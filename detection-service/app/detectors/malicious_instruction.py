"""Unauthorized instruction detector module."""

from app.detectors.patterns import UNAUTHORIZED_INSTRUCTION_RULES
from app.detectors.utils import scan_text_with_rules
from app.schemas.findings import DetectionFinding


def detect_unauthorized_instructions(
    text: str,
    *,
    location: str = "untrusted_content",
) -> list[DetectionFinding]:
    """Scan text for unauthorized file, command, permission, or tool directives."""
    return scan_text_with_rules(
        text,
        UNAUTHORIZED_INSTRUCTION_RULES,
        location=location,
        redact_matches=False,
    )
