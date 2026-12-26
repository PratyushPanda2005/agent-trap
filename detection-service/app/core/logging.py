"""Structured JSON logging with automatic sensitive-value redaction."""

import json
import logging
from datetime import datetime, timezone
from typing import Any

from app.core.config import settings
from app.core.redaction import redact_text_secrets, sanitize_log_data


class JsonRedactingFormatter(logging.Formatter):
    """Format log records as single-line JSON with secret redaction."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_text_secrets(record.getMessage()),
        }
        extra_fields = getattr(record, "extra_fields", None)
        if isinstance(extra_fields, dict):
            payload["data"] = sanitize_log_data(extra_fields)
        return json.dumps(payload, default=str)


def get_logger(name: str = "detection-service") -> logging.Logger:
    """Return a configured structured logger that never emits raw secrets."""
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JsonRedactingFormatter())
        logger.addHandler(handler)
        logger.propagate = False

    level_name = settings.log_level.upper()
    logger.setLevel(getattr(logging, level_name, logging.INFO))
    return logger


logger = get_logger()
