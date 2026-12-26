"""Utilities for redacting sensitive values in findings, errors, and logs."""

import re
from typing import Any

_INLINE_SECRET_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bsk_(?:live|test)_[A-Za-z0-9]{10,}\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bghp_[A-Za-z0-9]{20,}\b"),
    re.compile(r"\bAIza[0-9A-Za-z\-_]{20,}\b"),
    re.compile(r"\bBearer\s+[A-Za-z0-9\-._~+/]{16,}=*"),
    re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
    re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"),
    re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
)

_KEY_VALUE_SECRET_PATTERN = re.compile(
    r"(?i)(\b(?:password|passwd|pwd|api_key|apikey|access_token|secret)\s*[:=]\s*['\"]?)([^\s'\"]{4,})"
)

_SENSITIVE_KEY_NAMES = frozenset(
    {"password", "passwd", "pwd", "secret", "api_key", "apikey", "access_token", "token", "authorization"}
)


def redact_secret(value: str, visible_prefix: int = 8, visible_suffix: int = 4) -> str:
    """Mask sensitive tokens/secrets while keeping minimal identifying affixes.

    Example:
        sk_live_123456789abcdef -> sk_live_****cdef
    """
    if not value:
        return ""

    length = len(value)
    if length <= 4:
        return "****"
    if length <= visible_prefix + visible_suffix:
        prefix_len = min(2, length // 3)
        suffix_len = min(2, length // 3)
        if prefix_len + suffix_len >= length:
            return "****"
        return f"{value[:prefix_len]}****{value[-suffix_len:]}"

    return f"{value[:visible_prefix]}****{value[-visible_suffix:]}"


def redact_text_secrets(text: str) -> str:
    """Redact any embedded credentials or PII patterns inside arbitrary text."""
    if not isinstance(text, str) or not text:
        return ""

    sanitized = text
    for pattern in _INLINE_SECRET_PATTERNS:
        sanitized = pattern.sub(lambda m: redact_secret(m.group(0)), sanitized)
    sanitized = _KEY_VALUE_SECRET_PATTERN.sub(
        lambda m: f"{m.group(1)}{redact_secret(m.group(2))}",
        sanitized,
    )
    return sanitized


def sanitize_log_data(value: Any, *, depth: int = 0, max_depth: int = 6) -> Any:
    """Recursively redact sensitive keys and secret patterns for safe logging."""
    if depth > max_depth or value is None:
        return None
    if isinstance(value, str):
        return redact_text_secrets(value)
    if isinstance(value, dict):
        sanitized: dict[str, Any] = {}
        for k, v in value.items():
            key_str = str(k)
            if key_str.lower() in _SENSITIVE_KEY_NAMES and isinstance(v, str):
                sanitized[key_str] = redact_secret(v)
            else:
                sanitized[key_str] = sanitize_log_data(v, depth=depth + 1, max_depth=max_depth)
        return sanitized
    if isinstance(value, (list, tuple)):
        return [sanitize_log_data(item, depth=depth + 1, max_depth=max_depth) for item in value]
    return value
