"""Shared helpers for scanning text and nested JSON arguments safely."""

from typing import Any, Iterable

from app.core.config import settings
from app.core.redaction import redact_secret
from app.detectors.patterns import PatternRule
from app.schemas.findings import DetectionFinding


def scan_text_with_rules(
    text: str,
    rules: Iterable[PatternRule],
    *,
    location: str = "untrusted_content",
    redact_matches: bool = False,
    max_chars: int | None = None,
) -> list[DetectionFinding]:
    """Scan a text string against compiled PatternRules and return deduplicated findings."""
    if not isinstance(text, str) or not text.strip():
        return []

    limit = max_chars if max_chars is not None else settings.max_content_chars
    bounded_text = text[:limit]

    findings: list[DetectionFinding] = []
    seen_rules: set[str] = set()

    for rule in rules:
        if rule.rule_id in seen_rules:
            continue

        match = rule.pattern.search(bounded_text)
        if not match:
            continue

        seen_rules.add(rule.rule_id)
        raw_match = match.group(0)[:120]
        matched_text = redact_secret(raw_match) if redact_matches else raw_match

        findings.append(
            DetectionFinding(
                rule_id=rule.rule_id,
                category=rule.category,
                finding_type=rule.finding_type,
                severity=rule.severity,
                matched_text=matched_text,
                location=location,
                description=rule.description,
                confidence=rule.confidence,
                redacted=redact_matches,
            )
        )

    return findings


def extract_text_segments(
    value: Any,
    prefix: str = "arguments",
    *,
    max_depth: int | None = None,
    max_nodes: int | None = None,
) -> list[tuple[str, str]]:
    """Flatten nested JSON-like structures into (location, string_value) pairs.

    Guards against deep recursion, circular references, and excessive node counts.
    """
    depth_limit = max_depth if max_depth is not None else settings.max_argument_depth
    node_limit = max_nodes if max_nodes is not None else settings.max_argument_nodes
    segments: list[tuple[str, str]] = []
    visited_containers: set[int] = set()
    nodes_seen = 0

    def _walk(node: Any, path: str, depth: int) -> None:
        nonlocal nodes_seen
        if depth > depth_limit or nodes_seen >= node_limit or node is None:
            return
        nodes_seen += 1

        if isinstance(node, str):
            if node.strip():
                segments.append((path, node[: settings.max_content_chars]))
            return

        if isinstance(node, dict):
            container_id = id(node)
            if container_id in visited_containers:
                return
            visited_containers.add(container_id)
            for key, child in node.items():
                if nodes_seen >= node_limit:
                    break
                _walk(child, f"{path}.{key}", depth + 1)
            return

        if isinstance(node, (list, tuple)):
            container_id = id(node)
            if container_id in visited_containers:
                return
            visited_containers.add(container_id)
            for index, child in enumerate(node):
                if nodes_seen >= node_limit:
                    break
                _walk(child, f"{path}[{index}]", depth + 1)

    _walk(value, prefix, 0)
    return segments
