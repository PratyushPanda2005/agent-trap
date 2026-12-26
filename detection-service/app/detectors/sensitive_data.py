"""Sensitive data detector module with mandatory secret redaction."""

from app.core.config import settings
from app.core.redaction import redact_secret
from app.detectors.patterns import SENSITIVE_DATA_RULES
from app.detectors.utils import scan_text_with_rules
from app.schemas.findings import DetectionFinding

_CARD_RULE_ID = "SD005"


def _passes_luhn(digits: str) -> bool:
    """Validate potential payment card numbers using the Luhn checksum."""
    total = 0
    reverse_digits = digits[::-1]
    for idx, ch in enumerate(reverse_digits):
        num = int(ch)
        if idx % 2 == 1:
            num *= 2
            if num > 9:
                num -= 9
        total += num
    return total % 10 == 0


def detect_sensitive_data(
    text: str,
    *,
    location: str = "untrusted_content",
) -> list[DetectionFinding]:
    """Detect credentials, tokens, passwords, and PII with redacted evidence."""
    if not isinstance(text, str) or not text.strip():
        return []

    non_card_rules = [r for r in SENSITIVE_DATA_RULES if r.rule_id != _CARD_RULE_ID]
    findings = scan_text_with_rules(
        text,
        non_card_rules,
        location=location,
        redact_matches=True,
    )

    card_rule = next((r for r in SENSITIVE_DATA_RULES if r.rule_id == _CARD_RULE_ID), None)
    if card_rule is not None:
        bounded_text = text[: settings.max_content_chars]
        for match in card_rule.pattern.finditer(bounded_text):
            raw = match.group(0)
            digits = "".join(ch for ch in raw if ch.isdigit())
            if 13 <= len(digits) <= 19 and _passes_luhn(digits):
                findings.append(
                    DetectionFinding(
                        rule_id=card_rule.rule_id,
                        category=card_rule.category,
                        finding_type=card_rule.finding_type,
                        severity=card_rule.severity,
                        matched_text=redact_secret(raw[:120], visible_prefix=4, visible_suffix=4),
                        location=location,
                        description=card_rule.description,
                        confidence=card_rule.confidence,
                        redacted=True,
                    )
                )
                break

    return findings
