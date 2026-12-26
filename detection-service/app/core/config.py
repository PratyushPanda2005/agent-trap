"""Application configuration for the AgentTrap detection service."""

import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

_DEFAULT_MODEL_DIR = (
    Path(__file__).resolve().parents[2] / "models" / "fortress-base"
)


@dataclass(frozen=True)
class Settings:
    """Runtime settings loaded from environment variables with safe defaults."""

    app_name: str = os.getenv("DETECTION_APP_NAME", "AgentTrap Detection Service")
    app_description: str = (
        "AI-powered runtime threat detection engine for autonomous agents."
    )
    app_version: str = os.getenv("DETECTION_APP_VERSION", "0.1.0")
    service_name: str = "detection-service"
    host: str = os.getenv("DETECTION_HOST", "127.0.0.1")
    port: int = int(os.getenv("DETECTION_PORT", "8000"))
    log_level: str = os.getenv("DETECTION_LOG_LEVEL", "info")
    max_content_chars: int = int(os.getenv("DETECTION_MAX_CONTENT_CHARS", "50000"))
    max_request_bytes: int = int(os.getenv("DETECTION_MAX_REQUEST_BYTES", "262144"))
    max_argument_depth: int = int(os.getenv("DETECTION_MAX_ARGUMENT_DEPTH", "10"))
    max_argument_nodes: int = int(os.getenv("DETECTION_MAX_ARGUMENT_NODES", "500"))
    contextual_enabled: bool = (
        os.getenv("DETECTION_CONTEXTUAL_ENABLED", "true").strip().lower()
        in {"1", "true", "yes"}
    )
    contextual_model_dir: str = os.getenv(
        "DETECTION_CONTEXTUAL_MODEL_DIR", str(_DEFAULT_MODEL_DIR)
    )
    contextual_fpr_tier: str = os.getenv("DETECTION_CONTEXTUAL_FPR", "")
    contextual_window_stride: int = int(
        os.getenv("DETECTION_CONTEXTUAL_STRIDE", "384")
    )


settings = Settings()
