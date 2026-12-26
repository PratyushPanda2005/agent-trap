"""API router package for the detection service."""

from app.api.analyze import router as analyze_router
from app.api.health import router as health_router

__all__ = ["analyze_router", "health_router"]
