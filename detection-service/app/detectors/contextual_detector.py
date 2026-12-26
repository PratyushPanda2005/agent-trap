"""Contextual prompt-injection detector powered by local Fortress-Base v1 INT8 ONNX."""

import json
import math
from pathlib import Path
import re
from typing import Any, Literal

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from app.core.config import settings
from app.core.logging import logger
from app.schemas.findings import DetectionFinding

RoleType = Literal["user", "tool"]

_ROLE_ESCAPE_RE = re.compile(r"\[(user|tool)\]", re.IGNORECASE)


def mark_role_text(text: str, role: RoleType = "tool") -> str:
    """Prepend Fortress-Base role marker and escape embedded role tags."""
    escaped = _ROLE_ESCAPE_RE.sub(r"[ \1 ]", text)
    return f"[{role}]\n{escaped}"


def _sigmoid(logit: float) -> float:
    if logit >= 0:
        z = math.exp(-logit)
        return 1.0 / (1.0 + z)
    z = math.exp(logit)
    return z / (1.0 + z)


class ContextualDetector:
    """Local CPU ONNX wrapper for Fortress-Base v1 prompt-injection detection."""

    def __init__(self, model_dir: str | Path | None = None) -> None:
        self.model_dir = Path(model_dir or settings.contextual_model_dir)
        self._session: ort.InferenceSession | None = None
        self._tokenizer: Tokenizer | None = None
        self._meta: dict[str, Any] = {}
        self._loaded: bool = False
        self._available: bool = False

    @property
    def is_available(self) -> bool:
        return self._available

    def load(self) -> bool:
        """Load ONNX model, tokenizer, and fortress.json metadata once."""
        if self._loaded:
            return self._available

        self._loaded = True
        if not settings.contextual_enabled:
            logger.info("Contextual detector disabled via configuration.")
            self._available = False
            return False

        model_path = self.model_dir / "model.int8.onnx"
        tokenizer_path = self.model_dir / "tokenizer.json"
        meta_path = self.model_dir / "fortress.json"

        if not (model_path.is_file() and tokenizer_path.is_file() and meta_path.is_file()):
            logger.warning(
                "Contextual model artifacts not found; falling back to rule-based detection.",
                extra={"extra_fields": {"model_dir": str(self.model_dir)}},
            )
            self._available = False
            return False

        try:
            self._meta = json.loads(meta_path.read_text(encoding="utf-8"))
            self._tokenizer = Tokenizer.from_file(str(tokenizer_path))
            self._session = ort.InferenceSession(
                str(model_path),
                providers=["CPUExecutionProvider"],
            )
            self._available = True
            logger.info(
                "Loaded Fortress-Base contextual model on CPU",
                extra={"extra_fields": {"model_dir": str(self.model_dir)}},
            )
        except Exception as exc:
            logger.error(
                "Failed to load contextual model; falling back to rule-based detection.",
                extra={"extra_fields": {"error_type": type(exc).__name__}},
            )
            self._session = None
            self._tokenizer = None
            self._available = False

        return self._available

    def _build_windows(self, text: str, role: RoleType) -> list[tuple[list[int], str]]:
        """Tokenize text into overlapping windows respecting model max_length."""
        assert self._tokenizer is not None
        max_length = int(self._meta.get("max_length", 512))
        escaped = _ROLE_ESCAPE_RE.sub(r"[ \1 ]", text)

        prefix_enc = self._tokenizer.encode(f"[{role}]\n", add_special_tokens=False)
        body_enc = self._tokenizer.encode(escaped, add_special_tokens=False)

        # Reserve 2 tokens for [CLS] (1) and [SEP] (2) plus role prefix tokens.
        chunk_capacity = max(16, max_length - 2 - len(prefix_enc.ids))
        stride = max(16, min(settings.contextual_window_stride, chunk_capacity))

        body_ids = body_enc.ids
        if not body_ids:
            return [([1, *prefix_enc.ids, 2], text[:120])]

        windows: list[tuple[list[int], str]] = []
        start = 0
        while start < len(body_ids):
            end = min(start + chunk_capacity, len(body_ids))
            chunk_ids = body_ids[start:end]
            full_ids = [1, *prefix_enc.ids, *chunk_ids, 2]

            # Recover approximate matched text window using character offsets when available.
            if body_enc.offsets and start < len(body_enc.offsets) and end - 1 < len(body_enc.offsets):
                char_start = body_enc.offsets[start][0]
                char_end = body_enc.offsets[end - 1][1]
                snippet = escaped[char_start:char_end].strip()[:120]
            else:
                snippet = text[:120]

            windows.append((full_ids, snippet or text[:120]))
            if end >= len(body_ids):
                break
            start += stride

        return windows

    def score_text(
        self,
        text: str,
        *,
        role: RoleType = "tool",
    ) -> tuple[float, float, str] | None:
        """Return (max_attack_logit, threshold, best_snippet) or None if unavailable."""
        if not isinstance(text, str) or not text.strip():
            return None

        if not self._loaded:
            self.load()
        if not self._available or self._session is None or self._tokenizer is None:
            return None

        fpr_tier = settings.contextual_fpr_tier or str(self._meta.get("default_fpr", "0.01"))
        threshold_key = "attack_tool" if role == "tool" else "attack"
        thresholds = self._meta.get("thresholds", {}).get(threshold_key, {})
        threshold = float(thresholds.get(fpr_tier, -2.5457 if role == "tool" else -0.8258))

        windows = self._build_windows(text, role)
        best_logit = float("-inf")
        best_snippet = text.strip()[:120]

        for token_ids, snippet in windows:
            input_ids = np.array([token_ids], dtype=np.int64)
            attention_mask = np.ones_like(input_ids, dtype=np.int64)
            # Only read index 0 ('attack' output); never substitute index 1 ('harmful').
            logits = self._session.run(
                None,
                {"input_ids": input_ids, "attention_mask": attention_mask},
            )[0][0]
            attack_logit = float(logits[0])
            if attack_logit > best_logit:
                best_logit = attack_logit
                best_snippet = snippet

        return best_logit, threshold, best_snippet

    def detect(
        self,
        text: str,
        *,
        location: str = "untrusted_content",
        role: RoleType = "tool",
    ) -> list[DetectionFinding]:
        """Run contextual prompt-injection detection and return standardized findings."""
        result = self.score_text(text, role=role)
        if result is None:
            return []

        attack_logit, threshold, snippet = result
        if attack_logit < threshold:
            return []

        margin = attack_logit - threshold
        severity = "critical" if margin >= 4.0 else "high"
        confidence = round(_sigmoid(attack_logit), 4)

        return [
            DetectionFinding(
                rule_id="ML001",
                category="prompt_injection",
                finding_type="contextual_prompt_injection",
                severity=severity,
                matched_text=snippet,
                location=location,
                description=(
                    f"Contextual ML detector (Fortress-Base, role={role}) flagged "
                    "prompt-injection intent."
                ),
                confidence=confidence,
                redacted=False,
            )
        ]


contextual_detector = ContextualDetector()


def detect_contextual_prompt_injection(
    text: str,
    *,
    location: str = "untrusted_content",
    role: RoleType = "tool",
) -> list[DetectionFinding]:
    """Convenience function to run the singleton contextual prompt-injection detector."""
    return contextual_detector.detect(text, location=location, role=role)
