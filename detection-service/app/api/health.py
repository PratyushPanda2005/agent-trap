"""Health check endpoint for the AgentTrap detection service."""

from fastapi import APIRouter

from app.core.config import settings

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check() -> dict[str, str]:
    """Return service liveness and version metadata."""
    return {
        "status": "healthy",
        "service": settings.service_name,
        "version": settings.app_version,
    }
